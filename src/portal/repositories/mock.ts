import { randomUUID } from "node:crypto";
import { sha256 } from "@/portal/auth/password";
import type { Order } from "@/core/domain/orders";
import type { DeliveryZone, Store } from "@/core/domain/fulfilment";
import { mockDeliveryZones, mockStores, mockTiming } from "@/mocks/data/fulfilment";
import { mockProducts } from "@/mocks/data/products";
import { extraProducts } from "@/mocks/data/products-extra";
import { mockAvailabilityRecords } from "@/mocks/data/availability";
import { mockOrders } from "@/mocks/data/orders";
import { portalDemoOrders } from "@/portal/data/demo-orders";
import { mutateDb, readDb } from "@/portal/data/store";
import type { ConsentPurpose, ConsentRecord, FavouriteOwner, FavouriteRecord, PortalDb } from "@/portal/data/store";
import type {
  AtelierMessageCreate,
  ButcheryPreferenceWrite,
  NotificationOutboxWrite,
  NotificationPreferenceWrite,
  OrderOverridePatch,
  PortalRepositories,
} from "./contracts";

/* Les imports `@/mocks` sont confinés à cet adaptateur : pages et services
 * métier dépendent des contrats, jamais de ces fixtures. */
const fixtureOrders: Order[] = [...mockOrders, ...portalDemoOrders];
const fixtureProducts = [...mockProducts, ...extraProducts];
const normalized = (value: string) => value.trim().toLowerCase();
const clone = <T>(value: T): T => structuredClone(value);

function marketingDeliveryEligible(
  db: PortalDb,
  notification: Pick<NotificationOutboxWrite, "customerId" | "channel">,
): boolean {
  const customerId = notification.customerId;
  if (!customerId) return false;
  const customer = db.customers.find((entry) => entry.id === customerId);
  if (!customer || customer.status === "anonymised" || customer.pausedAt) return false;
  const purpose: ConsentPurpose = notification.channel === "sms" ? "marketing_sms" : "marketing_email";
  const preference = db.notificationPreferences.find(
    (entry) =>
      entry.customerId === customerId &&
      entry.category === "marketing" &&
      entry.channel === notification.channel,
  );
  const consent = db.consents.find(
    (entry) =>
      entry.customerId === customerId &&
      entry.purpose === purpose &&
      entry.grantedAt !== null &&
      entry.withdrawnAt === null,
  );
  return Boolean(preference?.enabled && consent);
}

function sameFavouriteOwner(left: FavouriteOwner, right: FavouriteOwner): boolean {
  return left.kind === right.kind && left.id === right.id;
}

function favouriteBelongsTo(record: FavouriteRecord, owner: FavouriteOwner): boolean {
  const currentOwner = (record as FavouriteRecord & { owner?: FavouriteOwner }).owner;
  if (currentOwner) return sameFavouriteOwner(currentOwner, owner);
  const legacyCustomerId = (record as FavouriteRecord & { customerId?: string }).customerId;
  return owner.kind === "customer" && legacyCustomerId === owner.id;
}

function favouriteRowsFor(db: ReturnType<typeof readDb>, owner: FavouriteOwner): FavouriteRecord[] {
  return db.favourites
    .filter((record) => favouriteBelongsTo(record, owner))
    .sort((left, right) => new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime())
    .map(clone);
}

function applyOrderOverride(order: Order, override?: OrderOverridePatch): Order {
  if (!override) return order;
  const next = { ...order };
  if (override.mode) next.mode = override.mode;
  if (override.slotLabel) next.slotLabel = override.slotLabel;
  if (override.slotDate) next.slotDate = override.slotDate;
  if (override.slotStartTime) next.slotStartTime = override.slotStartTime;
  if (override.note) next.notes = override.note;
  if (override.cancelledAt) {
    next.status = "cancelled";
    next.notes = `${next.notes ? `${next.notes} ` : ""}[annulée par le client le ${override.cancelledAt}]`;
  }
  if (override.balanceSettledAt && next.balanceDueCents > 0) {
    next.paidCents += next.balanceDueCents;
    next.balanceDueCents = 0;
  }
  return next;
}

function listAllFixtureOrders(): Order[] {
  const db = readDb();
  const ingested = new Map(db.orders.map((order) => [order.reference, order as Order]));
  const merged: Order[] = [];
  for (const order of fixtureOrders) {
    const live = ingested.get(order.reference);
    merged.push(applyOrderOverride(clone(live ?? order), db.orderOverrides[order.reference]));
    if (live) ingested.delete(order.reference);
  }
  for (const order of ingested.values()) {
    merged.push(applyOrderOverride(clone(order), db.orderOverrides[order.reference]));
  }
  return merged;
}

function findMockOrder(reference: string): Order | null {
  const wanted = reference.trim().toUpperCase();
  return listAllFixtureOrders().find((order) => order.reference.toUpperCase() === wanted) ?? null;
}

function persistMockOverride(reference: string, patch: OrderOverridePatch, actor: string): Order {
  const existing = findMockOrder(reference);
  if (!existing) throw new Error(`Commande introuvable : ${reference}`);
  const at = new Date().toISOString();
  mutateDb((db) => {
    db.orderOverrides[existing.reference] = {
      ...(db.orderOverrides[existing.reference] ?? {}),
      ...patch,
    };
    db.audit.push({
      id: `${existing.reference}-${Date.now()}`,
      at,
      actor,
      action: "order.override",
      entity: existing.reference,
      detail: JSON.stringify(patch),
    });
  });
  const updated = findMockOrder(existing.reference);
  if (!updated) throw new Error(`La commande ${reference} a disparu après la modification.`);
  return updated;
}

function deliveryPostcode(order: Order): string | null {
  const db = readDb();
  const email = normalized(order.customerEmail);
  const customer = db.customers.find(
    (candidate) => candidate.emailNormalized === email || normalized(candidate.email) === email,
  );
  if (!customer) return null;
  const addresses = db.addresses.filter((address) => address.customerId === customer.id);
  const address = addresses.find((candidate) => candidate.isDefaultDelivery) ?? addresses[0];
  const postcode = address?.postalCode.trim() ?? "";
  return /^\d{5}$/.test(postcode) ? postcode : null;
}

function resolveMockZoneForOrder(order: Order): DeliveryZone | null {
  const postcode = deliveryPostcode(order);
  if (!postcode) return null;
  const local = mockDeliveryZones.find((zone) => zone.carrier === "coursier-local" && zone.postcodes.includes(postcode));
  const store = mockStores.find((candidate) => candidate.id === order.storeId);
  if (local && store?.localDeliveryPostcodes?.includes(postcode)) return clone(local);
  const fallback = mockDeliveryZones.find((zone) => zone.postcodes.includes("*"));
  return fallback ? clone(fallback) : null;
}

export function createMockPortalRepositories(): PortalRepositories {
  return {
    source: "mock",
    orders: {
      async findByReference(reference) {
        return findMockOrder(reference);
      },
      async listForCustomerEmail(email) {
        return listAllFixtureOrders()
          .filter((order) => normalized(order.customerEmail) === normalized(email))
          .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      },
      async listForCapacity({ storeId }) {
        return listAllFixtureOrders().filter((order) => order.storeId === storeId);
      },
      async applyOverride(reference, patch, actor) {
        return persistMockOverride(reference, patch, actor);
      },
      async updateFulfilment(reference, change, actor) {
        return persistMockOverride(reference, change, actor);
      },
    },
    stores: {
      async list() {
        return clone(mockStores);
      },
      async findById(id) {
        const store = mockStores.find((candidate) => candidate.id === id || candidate.slug === id);
        return store ? clone(store) : null;
      },
    },
    catalogue: {
      async findPlanningDataBySlug(slug) {
        const product = fixtureProducts.find((candidate) => candidate.slug === slug);
        return product
          ? { slug: product.slug, categorySlug: product.categorySlug, leadTimeHours: product.leadTimeHours }
          : null;
      },
      async findPackshotBySlug(slug) {
        const product = fixtureProducts.find((candidate) => candidate.slug === slug);
        return product?.media?.find((entry) => entry.kind === "packshot")?.src ?? product?.media?.[0]?.src ?? null;
      },
    },
    availability: {
      async listForProducts(slugs) {
        const requested = new Set(slugs);
        return clone(mockAvailabilityRecords.filter((record) => requested.has(record.slug)));
      },
    },
    deliveryZones: {
      async list() {
        return clone(mockDeliveryZones);
      },
      async forOrder(order) {
        return resolveMockZoneForOrder(order);
      },
    },
    slotRules: {
      async getTimingRules() {
        return clone(mockTiming);
      },
    },
    butchery: {
      async listForCustomer(customerId) {
        return readDb()
          .butcheryPreferences.filter((preference) => preference.customerId === customerId)
          .sort((left, right) => new Date(right.updatedAt).getTime() - new Date(left.updatedAt).getTime())
          .map(clone);
      },
      async saveForCustomer(customerId, preference: ButcheryPreferenceWrite) {
        return mutateDb((db) => {
          const existing = db.butcheryPreferences.find(
            (candidate) => candidate.customerId === customerId && candidate.slug === preference.slug,
          );
          if (existing) {
            Object.assign(existing, clone(preference));
            return clone(existing);
          }
          const created = { ...clone(preference), id: randomUUID(), customerId };
          db.butcheryPreferences.push(created);
          return clone(created);
        });
      },
      async deleteForCustomer(customerId, slug) {
        return mutateDb((db) => {
          const before = db.butcheryPreferences.length;
          db.butcheryPreferences = db.butcheryPreferences.filter(
            (preference) => !(preference.customerId === customerId && preference.slug === slug),
          );
          return db.butcheryPreferences.length < before;
        });
      },
    },
    atelierMessages: {
      async listForCustomerOrder(customerId, orderRef) {
        return (readDb().atelierMessages ?? [])
          .filter((message) => message.customerId === customerId && message.orderRef === orderRef)
          .map(clone);
      },
      async createForCustomer(message: AtelierMessageCreate) {
        return mutateDb((db) => {
          db.atelierMessages = db.atelierMessages ?? [];
          const created = { ...clone(message), id: `ATL-${randomUUID().toUpperCase()}` };
          db.atelierMessages.push(created);
          return clone(created);
        });
      },
    },
    notificationOutbox: {
      async listForCustomer(customerId) {
        return readDb().notifications
          .filter((notification) => notification.customerId === customerId)
          .sort((left, right) => new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime())
          .map(clone);
      },
      async listForCustomerOrder(customerId, orderRef, orderEmail) {
        return readDb().notifications
          .filter((notification) =>
            notification.orderRef === orderRef &&
            (notification.customerId === customerId ||
              (notification.customerId === null && normalized(notification.email) === normalized(orderEmail))),
          )
          .sort((left, right) => new Date(left.createdAt).getTime() - new Date(right.createdAt).getTime())
          .map(clone);
      },
      async enqueue(notification: NotificationOutboxWrite) {
        return mutateDb((db) => {
          if (notification.category === "marketing") {
            if (notification.mandatory || !marketingDeliveryEligible(db, notification)) return null;
          } else if (!notification.mandatory) {
            return null;
          }

          const created = {
            ...clone(notification),
            id: randomUUID(),
            status: "queued" as const,
            createdAt: new Date().toISOString(),
            sentAt: null,
            attempts: 0,
          };
          db.notifications.push(created);
          return clone(created);
        });
      },
      async suppressQueuedMarketingForCustomer(customerId, channel) {
        return mutateDb((db) => {
          let suppressed = 0;
          for (const notification of db.notifications) {
            if (
              notification.customerId !== customerId ||
              notification.category !== "marketing" ||
              notification.status !== "queued" ||
              (channel !== undefined && notification.channel !== channel)
            ) {
              continue;
            }
            notification.status = "suppressed";
            suppressed += 1;
          }
          return suppressed;
        });
      },
      async deliverQueuedByIds(notificationIds) {
        const targetIds = new Set(notificationIds);
        if (targetIds.size === 0) return 0;
        return mutateDb((db) => {
          let sent = 0;
          for (const notification of db.notifications) {
            if (!targetIds.has(notification.id) || notification.status !== "queued") continue;
            if (notification.category === "marketing" && !marketingDeliveryEligible(db, notification)) {
              /* Eligibility is rechecked atomically for these IDs; a withdrawal,
               * pause, or changed channel choice suppresses rather than delivers. */
              notification.status = "suppressed";
              continue;
            }
            notification.status = "sent";
            notification.sentAt = new Date().toISOString();
            notification.attempts += 1;
            sent += 1;
          }
          return sent;
        });
      },
      async unreadCountForCustomer(customerId) {
        const db = readDb();
        const latestSeen = db.audit
          .filter((entry) => entry.action === "notifications.seen" && entry.entity === customerId)
          .map((entry) => entry.at)
          .sort()
          .at(-1) ?? null;
        return db.notifications.filter(
          (notification) =>
            notification.customerId === customerId &&
            notification.status !== "suppressed" &&
            (latestSeen === null || notification.createdAt > latestSeen),
        ).length;
      },
      async markSeenForCustomer(customerId, email) {
        mutateDb((db) => {
          const latestSeen = db.audit
            .filter((entry) => entry.action === "notifications.seen" && entry.entity === customerId)
            .map((entry) => entry.at)
            .sort()
            .at(-1);
          const latestMessage = db.notifications
            .filter((notification) => notification.customerId === customerId && notification.status !== "suppressed")
            .map((notification) => notification.createdAt)
            .sort()
            .at(-1);
          if (latestSeen && (!latestMessage || latestSeen >= latestMessage)) return;
          db.audit.push({
            id: randomUUID(),
            at: new Date().toISOString(),
            actor: email,
            action: "notifications.seen",
            entity: customerId,
            detail: "Page des notifications consultée.",
          });
        });
      },
    },
    notificationPreferences: {
      async listForCustomer(customerId) {
        return readDb().notificationPreferences.filter((preference) => preference.customerId === customerId).map(clone);
      },
      async upsertForCustomer(customerId, preference: NotificationPreferenceWrite) {
        return mutateDb((db) => {
          const existing = db.notificationPreferences.find(
            (candidate) =>
              candidate.customerId === customerId &&
              candidate.category === preference.category &&
              candidate.channel === preference.channel,
          );
          if (existing) {
            existing.enabled = preference.enabled;
            return clone(existing);
          }
          const created = {
            ...clone(preference),
            id: randomUUID(),
            customerId,
            mandatory: false,
          };
          db.notificationPreferences.push(created);
          return clone(created);
        });
      },
      async disableMarketingChannelForCustomer(customerId, channel) {
        mutateDb((db) => {
          for (const preference of db.notificationPreferences) {
            if (preference.customerId === customerId && preference.category === "marketing" && preference.channel === channel) {
              preference.enabled = false;
            }
          }
        });
      },
      async suspendForPause(customerId) {
        mutateDb((db) => {
          for (const preference of db.notificationPreferences) {
            if (preference.customerId !== customerId || preference.mandatory) continue;
            if (!preference.suspendedByPause) preference.suspendedByPause = preference.enabled;
            preference.enabled = false;
          }
        });
      },
      async resumeAfterPause(customerId) {
        mutateDb((db) => {
          for (const preference of db.notificationPreferences) {
            if (preference.customerId !== customerId) continue;
            if (preference.suspendedByPause) preference.enabled = true;
            preference.suspendedByPause = false;
          }
        });
      },
    },
    consents: {
      async listForCustomer(customerId) {
        return readDb().consents.filter((consent) => consent.customerId === customerId).map(clone);
      },
      async recordGranted(record: ConsentRecord) {
        if (record.grantedAt === null || record.withdrawnAt !== null) {
          throw new Error("Only a confirmed, non-withdrawn record can be recorded as granted consent.");
        }
        return mutateDb((db) => {
          const created = clone(record);
          db.consents.push(created);
          return clone(created);
        });
      },
      async createPending(record: ConsentRecord) {
        if (record.grantedAt !== null || record.withdrawnAt !== null) {
          throw new Error("Only an unconfirmed, non-withdrawn record can be created as pending consent.");
        }
        return mutateDb((db) => {
          const created = clone(record);
          db.consents.push(created);
          return clone(created);
        });
      },
      /** New rows store only a token hash; raw-token matching is temporary legacy compatibility. */
      async confirmPending(customerId, secret, confirmedAt) {
        return mutateDb((db) => {
          const record = db.consents.find(
            (consent) =>
              consent.customerId === customerId &&
              (consent.source === `pending:${sha256(secret)}` || consent.source === `pending:${secret}`) &&
              consent.grantedAt === null &&
              consent.withdrawnAt === null,
          );
          if (!record) return null;
          record.grantedAt = confirmedAt;
          record.source = "double_optin";
          return clone(record);
        });
      },
      async withdrawForCustomer(customerId, purpose: ConsentPurpose, withdrawnAt) {
        return mutateDb((db) => {
          let withdrawn = 0;
          for (const consent of db.consents) {
            if (consent.customerId !== customerId || consent.purpose !== purpose || consent.withdrawnAt !== null) continue;
            consent.withdrawnAt = withdrawnAt;
            withdrawn += 1;
          }
          return withdrawn;
        });
      },
    },
    favourites: {
      async listForOwner(owner) {
        return favouriteRowsFor(readDb(), owner);
      },
      async addIfBelowLimit(record, limit) {
        if (!fixtureProducts.some((product) => product.slug === record.slug)) return "unknown-product";
        return mutateDb((db) => {
          const exists = db.favourites.some(
            (item) => favouriteBelongsTo(item, record.owner) && item.slug === record.slug,
          );
          if (exists) return "exists";
          if (favouriteRowsFor(db, record.owner).length >= limit) return "limit";
          db.favourites.push(clone(record));
          return "added";
        });
      },
      async toggle(owner, record, limit) {
        const current = favouriteRowsFor(readDb(), owner);
        const alreadyPresent = current.some((item) => item.slug === record.slug);
        if (!alreadyPresent && !fixtureProducts.some((product) => product.slug === record.slug)) {
          return "unknown-product";
        }
        if (!alreadyPresent && current.length >= limit) return "limit";
        return mutateDb((db) => {
          const exists = db.favourites.some((item) => favouriteBelongsTo(item, owner) && item.slug === record.slug);
          if (exists) {
            db.favourites = db.favourites.filter(
              (item) => !(favouriteBelongsTo(item, owner) && item.slug === record.slug),
            );
            return "removed";
          }
          if (!fixtureProducts.some((product) => product.slug === record.slug)) return "unknown-product";
          if (favouriteRowsFor(db, owner).length >= limit) return "limit";
          db.favourites.push(clone(record));
          return "added";
        });
      },
      async remove(owner, slug) {
        return mutateDb((db) => {
          const before = db.favourites.length;
          db.favourites = db.favourites.filter(
            (item) => !(favouriteBelongsTo(item, owner) && item.slug === slug),
          );
          return db.favourites.length < before;
        });
      },
      async clear(owner) {
        return mutateDb((db) => {
          const before = favouriteRowsFor(db, owner).length;
          db.favourites = db.favourites.filter((item) => !favouriteBelongsTo(item, owner));
          return before;
        });
      },
      async claimVisitor(visitorId, customerId) {
        if (!visitorId || !customerId) return 0;
        return mutateDb((db) => {
          const visitor: FavouriteOwner = { kind: "visitor", id: visitorId };
          const customer: FavouriteOwner = { kind: "customer", id: customerId };
          const visitorRows = db.favourites.filter((item) => favouriteBelongsTo(item, visitor));
          if (visitorRows.length === 0) return 0;
          const existing = new Set(favouriteRowsFor(db, customer).map((item) => item.slug));
          const duplicateIds = new Set<string>();
          let claimed = 0;
          for (const item of visitorRows) {
            if (existing.has(item.slug)) {
              duplicateIds.add(item.id);
              continue;
            }
            item.owner = customer;
            item.claimedAt = new Date().toISOString();
            existing.add(item.slug);
            claimed += 1;
          }
          if (duplicateIds.size > 0) {
            db.favourites = db.favourites.filter((item) => !duplicateIds.has(item.id));
          }
          if (claimed > 0) {
            db.audit.push({
              id: randomUUID(),
              at: new Date().toISOString(),
              actor: `customer:${customerId}`,
              action: "favourites.claimed",
              entity: customerId,
              detail: `${claimed} favori(s) de visiteur rattaché(s) au compte`,
            });
          }
          return claimed;
        });
      },
      async importForOwner(owner, slugs, limit) {
        const unique = [...new Set(slugs.map((slug) => slug.trim()).filter(Boolean))];
        const known = unique.filter((slug) => fixtureProducts.some((product) => product.slug === slug));
        return mutateDb((db) => {
          const existing = new Set(favouriteRowsFor(db, owner).map((item) => item.slug));
          const candidates = known.filter((slug) => !existing.has(slug));
          const availableSlots = Math.max(0, Math.floor(limit) - existing.size);
          const toAdd = candidates.slice(0, availableSlots);
          const ignored = unique.filter(
            (slug) => !fixtureProducts.some((product) => product.slug === slug) ||
              (candidates.includes(slug) && !toAdd.includes(slug)),
          );
          for (const slug of toAdd) {
            db.favourites.push({
              id: randomUUID(),
              owner,
              slug,
              createdAt: new Date().toISOString(),
            });
          }
          db.audit.push({
            id: randomUUID(),
            at: new Date().toISOString(),
            actor: `${owner.kind}:${owner.id}`,
            action: "favourites.imported",
            entity: owner.id,
            detail: `${toAdd.length} favori(s) importé(s)`,
          });
          return { imported: toAdd.length, ignored };
        });
      },
    },
  };
}

export type MockPortalStore = Store;
