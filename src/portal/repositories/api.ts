import type { Order } from "@/core/domain/orders";
import type { DeliveryZone, Store, TimingRules } from "@/core/domain/fulfilment";
import type { FavouriteOwner, FavouriteRecord } from "@/portal/data/store";
import type {
  FavouriteAddOutcome,
  FavouriteImportResult,
  FavouriteToggleOutcome,
  FulfilmentChange,
  OrderOverridePatch,
  PortalApiRequest,
  PortalApiTransport,
  PortalAtelierMessagesRepository,
  PortalAvailabilityRepository,
  PortalButcheryRepository,
  PortalConsentRepository,
  PortalFavouritesRepository,
  PortalNotificationOutboxRepository,
  PortalNotificationPreferencesRepository,
  PortalRepositories,
} from "./contracts";

export class PortalApiRepositoryError extends Error {
  constructor(message: string, readonly status: number, readonly code?: string) {
    super(message);
    this.name = "PortalApiRepositoryError";
  }
}

const joinApiPath = (baseUrl: string, path: string): string =>
  `${baseUrl.replace(/\/+$/, "")}/${path.replace(/^\/+/, "")}`;

export type PortalApiQualification = {
  /** Doit être une déclaration explicite de l'opérateur, jamais déduite du hostname. */
  targetEnvironment?: string;
  /** L'opérateur ne pose `true` qu'après qualification du contrat et de l'authentification. */
  contractQualified?: string;
  /** URL de base exacte, côté serveur, dont la qualification a été approuvée. */
  qualifiedBaseUrl?: string;
};

function canonicalBaseUrl(value: string): string {
  const url = new URL(value);
  if (url.username || url.password || url.search || url.hash) {
    throw new Error("P13-F05 API base URLs must not include credentials, query parameters or fragments.");
  }
  const localHosts = new Set(["localhost", "127.0.0.1", "[::1]"]);
  if (url.protocol !== "https:" && !(url.protocol === "http:" && localHosts.has(url.hostname.toLowerCase()))) {
    throw new Error("P13-F05 API base URL must use HTTPS except for local loopback tests.");
  }
  return `${url.origin}${url.pathname.replace(/\/+$/, "")}`;
}

/** The placeholder `.invalid` and all unqualified targets fail before any fetch can occur. */
export function createPortalApiTransport(
  baseUrl: string,
  timeoutMs: number,
  fetchImpl: typeof fetch = fetch,
  qualification: PortalApiQualification = {
    targetEnvironment: process.env.PORTAL_API_TARGET_ENV,
    contractQualified: process.env.PORTAL_API_CONTRACT_QUALIFIED,
    qualifiedBaseUrl: process.env.PORTAL_API_QUALIFIED_BASE_URL,
  },
): PortalApiTransport {
  let parsed: URL;
  try {
    parsed = new URL(baseUrl);
  } catch {
    throw new Error("P13-F05 API mode requires a valid NEXT_PUBLIC_API_BASE_URL.");
  }
  if (parsed.hostname === "api.invalid" || parsed.hostname.endsWith(".invalid")) {
    throw new Error("P13-F05 API mode is disabled: NEXT_PUBLIC_API_BASE_URL is still a placeholder (.invalid).");
  }
  if (qualification.targetEnvironment?.trim().toLowerCase() !== "non-production") {
    throw new Error("P13-F05 API mode is closed: PORTAL_API_TARGET_ENV must explicitly be non-production.");
  }
  if (qualification.contractQualified?.trim().toLowerCase() !== "true") {
    throw new Error("P13-F05 API mode is closed: contract/auth qualification must be explicitly confirmed.");
  }
  let configuredBase: string;
  let qualifiedBase: string;
  try {
    configuredBase = canonicalBaseUrl(baseUrl);
    qualifiedBase = qualification.qualifiedBaseUrl ? canonicalBaseUrl(qualification.qualifiedBaseUrl) : "";
  } catch {
    throw new Error("P13-F05 API mode requires a safe HTTPS base URL and its exact qualified counterpart.");
  }
  if (!qualifiedBase || configuredBase !== qualifiedBase) {
    throw new Error("P13-F05 API mode is closed: configured base URL does not exactly match PORTAL_API_QUALIFIED_BASE_URL.");
  }
  if (!Number.isFinite(timeoutMs) || timeoutMs < 1) {
    throw new Error("P13-F05 API timeout must be a positive number of milliseconds.");
  }

  return async <T>(path: string, request: PortalApiRequest = {}): Promise<T> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    request.signal?.addEventListener("abort", () => controller.abort(), { once: true });
    if (request.signal?.aborted) controller.abort();
    try {
      const response = await fetchImpl(joinApiPath(baseUrl, path), {
        method: request.method ?? "GET",
        headers: {
          Accept: "application/json",
          ...(request.body === undefined ? {} : { "Content-Type": "application/json" }),
        },
        body: request.body === undefined ? undefined : JSON.stringify(request.body),
        cache: "no-store",
        signal: controller.signal,
      });
      if (response.status === 204 || response.status === 205) return undefined as T;
      const text = await response.text();
      if (!response.ok) {
        let message = `Portal API returned HTTP ${response.status}.`;
        let code: string | undefined;
        if (response.headers.get("content-type")?.includes("application/json") && text.trim()) {
          try {
            const payload = JSON.parse(text) as { message?: unknown; code?: unknown };
            if (typeof payload.message === "string" && payload.message.trim()) message = payload.message.trim().slice(0, 180);
            if (typeof payload.code === "string") code = payload.code;
          } catch {
            // Keep the generic message for malformed or proxy-generated payloads.
          }
        }
        throw new PortalApiRepositoryError(message, response.status, code);
      }
      if (!text.trim()) return undefined as T;
      try {
        return JSON.parse(text) as T;
      } catch {
        throw new PortalApiRepositoryError("Portal API returned invalid JSON.", 502, "INVALID_JSON");
      }
    } finally {
      clearTimeout(timer);
    }
  };
}

async function orNullOn404<T>(get: () => Promise<T>): Promise<T | null> {
  try {
    return await get();
  } catch (error) {
    if (error instanceof PortalApiRepositoryError && error.status === 404) return null;
    throw error;
  }
}

function unconfiguredFavouritesRepository(): PortalFavouritesRepository {
  const fail = async (): Promise<never> => {
    throw new PortalApiRepositoryError(
      "Portal favourites API is not qualified; refusing local JSON fallback.",
      503,
      "FAVOURITES_API_UNQUALIFIED",
    );
  };
  return {
    listForOwner: async () => fail(),
    addIfBelowLimit: async () => fail(),
    toggle: async () => fail(),
    remove: async () => fail(),
    clear: async () => fail(),
    claimVisitor: async () => fail(),
    importForOwner: async () => fail(),
  };
}

/**
 * No stock source or endpoint has been qualified yet. Returning no rows is
 * deliberately fail-closed: the availability service projects every missing
 * product/store pair to `unknown`, and this adapter makes no HTTP request.
 */
function unconfiguredAvailabilityRepository(): PortalAvailabilityRepository {
  return { listForProducts: async () => [] };
}

/** Butchery preferences include free text and are customer-owned; no API route/auth contract is qualified. */
function unconfiguredButcheryRepository(): PortalButcheryRepository {
  const fail = async (): Promise<never> => {
    throw new PortalApiRepositoryError(
      "Portal butchery preferences API is not qualified; refusing local JSON fallback.",
      503,
      "BUTCHERY_API_UNQUALIFIED",
    );
  };
  return {
    listForCustomer: async () => fail(),
    saveForCustomer: async () => fail(),
    deleteForCustomer: async () => fail(),
  };
}

/** No atelier-message route/auth contract is qualified; never guess an endpoint or fall back to JSON. */
function unconfiguredAtelierMessagesRepository(): PortalAtelierMessagesRepository {
  const fail = async (): Promise<never> => {
    throw new PortalApiRepositoryError(
      "Portal atelier messages API is not qualified; refusing local JSON fallback.",
      503,
      "ATELIER_MESSAGES_API_UNQUALIFIED",
    );
  };
  return {
    listForCustomerOrder: async () => fail(),
    createForCustomer: async () => fail(),
  };
}

/** No notification/outbox route or authorization contract is qualified. */
function unconfiguredNotificationOutboxRepository(): PortalNotificationOutboxRepository {
  const fail = async (): Promise<never> => {
    throw new PortalApiRepositoryError(
      "Portal notification outbox API is not qualified; refusing local JSON fallback.",
      503,
      "NOTIFICATION_OUTBOX_API_UNQUALIFIED",
    );
  };
  return {
    listForCustomer: async () => fail(),
    listForCustomerOrder: async () => fail(),
    enqueue: async () => fail(),
    suppressQueuedMarketingForCustomer: async () => fail(),
    deliverQueuedByIds: async () => fail(),
    unreadCountForCustomer: async () => fail(),
    markSeenForCustomer: async () => fail(),
  };
}

/** Notification preferences have no qualified API route/auth contract; never use the local store as fallback. */
function unconfiguredNotificationPreferencesRepository(): PortalNotificationPreferencesRepository {
  const fail = async (): Promise<never> => {
    throw new PortalApiRepositoryError(
      "Portal notification preferences API is not qualified; refusing local JSON fallback.",
      503,
      "NOTIFICATION_PREFERENCES_API_UNQUALIFIED",
    );
  };
  return {
    listForCustomer: async () => fail(),
    upsertForCustomer: async () => fail(),
    disableMarketingChannelForCustomer: async () => fail(),
    suspendForPause: async () => fail(),
    resumeAfterPause: async () => fail(),
  };
}

/** Consent history and proof mutations have no qualified route/auth contract. */
function unconfiguredConsentRepository(): PortalConsentRepository {
  const fail = async (): Promise<never> => {
    throw new PortalApiRepositoryError(
      "Portal consent API is not qualified; refusing local JSON fallback.",
      503,
      "CONSENT_API_UNQUALIFIED",
    );
  };
  return {
    listForCustomer: async () => fail(),
    recordGranted: async () => fail(),
    createPending: async () => fail(),
    confirmPending: async () => fail(),
    withdrawForCustomer: async () => fail(),
  };
}

function favouritesOwnerQuery(owner: FavouriteOwner, extra: Record<string, string> = {}): string {
  return new URLSearchParams({ ownerKind: owner.kind, ownerId: owner.id, ...extra }).toString();
}

function isFavouriteRecord(value: unknown, owner: FavouriteOwner): value is FavouriteRecord {
  if (typeof value !== "object" || value === null) return false;
  const row = value as Partial<FavouriteRecord>;
  return typeof row.id === "string" &&
    typeof row.slug === "string" &&
    typeof row.createdAt === "string" &&
    typeof row.owner === "object" &&
    row.owner !== null &&
    row.owner.kind === owner.kind &&
    row.owner.id === owner.id &&
    (row.claimedAt === undefined || typeof row.claimedAt === "string");
}

function expectOutcome<T extends string>(value: unknown, allowed: readonly T[], operation: string): T {
  if (typeof value === "string" && allowed.includes(value as T)) return value as T;
  throw new PortalApiRepositoryError(
    `Portal API returned an invalid favourites ${operation} outcome.`,
    502,
    "INVALID_FAVOURITES_RESPONSE",
  );
}

function expectCount(value: unknown, operation: string): number {
  if (typeof value === "number" && Number.isSafeInteger(value) && value >= 0) return value;
  throw new PortalApiRepositoryError(
    `Portal API returned an invalid favourites ${operation} count.`,
    502,
    "INVALID_FAVOURITES_RESPONSE",
  );
}

/**
 * Provisional HTTP mapping for the favourites domain. This adapter is exposed
 * for an injected contract transport (and therefore stub-only tests); the
 * production composition intentionally does not enable it until endpoint,
 * authentication and authorization are qualified.
 */
export function createApiFavouritesRepository(transport: PortalApiTransport): PortalFavouritesRepository {
  return {
    async listForOwner(owner) {
      const rows = await transport<unknown>(`/favourites?${favouritesOwnerQuery(owner)}`);
      if (!Array.isArray(rows) || !rows.every((row) => isFavouriteRecord(row, owner))) {
        throw new PortalApiRepositoryError("Portal API returned an invalid or cross-owner favourites list.", 502, "INVALID_FAVOURITES_RESPONSE");
      }
      return rows;
    },
    async addIfBelowLimit(record, limit) {
      const outcome = await transport<unknown>("/favourites", {
        method: "POST",
        body: { record, limit },
      });
      return expectOutcome<FavouriteAddOutcome>(outcome, ["added", "exists", "limit", "unknown-product"], "add");
    },
    async toggle(owner, record, limit) {
      const outcome = await transport<unknown>("/favourites/toggle", {
        method: "PATCH",
        body: { owner, record, limit },
      });
      return expectOutcome<FavouriteToggleOutcome>(outcome, ["added", "removed", "limit", "unknown-product"], "toggle");
    },
    async remove(owner, slug) {
      const result = await transport<unknown>(`/favourites?${favouritesOwnerQuery(owner, { slug })}`, { method: "DELETE" });
      if (typeof result !== "object" || result === null || typeof (result as { removed?: unknown }).removed !== "boolean") {
        throw new PortalApiRepositoryError("Portal API returned an invalid favourites remove response.", 502, "INVALID_FAVOURITES_RESPONSE");
      }
      return (result as { removed: boolean }).removed;
    },
    async clear(owner) {
      const result = await transport<unknown>(`/favourites?${favouritesOwnerQuery(owner)}`, { method: "DELETE" });
      if (typeof result !== "object" || result === null) {
        throw new PortalApiRepositoryError("Portal API returned an invalid favourites clear response.", 502, "INVALID_FAVOURITES_RESPONSE");
      }
      return expectCount((result as { cleared?: unknown }).cleared, "clear");
    },
    async claimVisitor(visitorId, customerId) {
      const result = await transport<unknown>("/favourites/claim", {
        method: "POST",
        body: { visitorId, customerId },
      });
      if (typeof result !== "object" || result === null) {
        throw new PortalApiRepositoryError("Portal API returned an invalid favourites claim response.", 502, "INVALID_FAVOURITES_RESPONSE");
      }
      return expectCount((result as { claimed?: unknown }).claimed, "claim");
    },
    async importForOwner(owner, slugs, limit) {
      const result = await transport<unknown>("/favourites/import", {
        method: "POST",
        body: { owner, slugs, limit },
      });
      if (typeof result !== "object" || result === null) {
        throw new PortalApiRepositoryError("Portal API returned an invalid favourites import response.", 502, "INVALID_FAVOURITES_RESPONSE");
      }
      const imported = expectCount((result as { imported?: unknown }).imported, "import");
      const ignored = (result as { ignored?: unknown }).ignored;
      if (!Array.isArray(ignored) || !ignored.every((slug) => typeof slug === "string")) {
        throw new PortalApiRepositoryError("Portal API returned an invalid favourites import response.", 502, "INVALID_FAVOURITES_RESPONSE");
      }
      return { imported, ignored };
    },
  };
}

export function createApiPortalRepositories(
  transport: PortalApiTransport,
  options: {
    favourites?: PortalFavouritesRepository;
    /** Injection for contract tests or a source qualified in a later pass. */
    availability?: PortalAvailabilityRepository;
    /** Injection only; no production route/auth contract has been qualified. */
    butchery?: PortalButcheryRepository;
  } = {},
): PortalRepositories {
  return {
    source: "api",
    orders: {
      findByReference(reference) {
        return orNullOn404(() => transport<Order>(`/orders/${encodeURIComponent(reference)}`));
      },
      listForCustomerEmail(email) {
        const query = new URLSearchParams({ customerEmail: email.trim() });
        return transport<Order[]>(`/orders?${query.toString()}`);
      },
      listForCapacity({ storeId }) {
        const query = new URLSearchParams({ storeId });
        const capacityStatuses: Order["status"][] = ["paid_deposit", "confirmed", "in_preparation", "weighed", "ready", "shipped"];
        for (const status of capacityStatuses) query.append("status", status);
        return transport<Order[]>(`/orders?${query.toString()}`);
      },
      applyOverride(reference, patch: OrderOverridePatch, actor) {
        return transport<Order>(`/orders/${encodeURIComponent(reference)}`, {
          method: "PATCH",
          body: { patch, actor },
        });
      },
      updateFulfilment(reference, change: FulfilmentChange, actor) {
        return transport<Order>(`/orders/${encodeURIComponent(reference)}/fulfilment`, {
          method: "PATCH",
          body: { change, actor },
        });
      },
    },
    stores: {
      list() {
        return transport<Store[]>("/stores");
      },
      findById(id) {
        return orNullOn404(() => transport<Store>(`/stores/${encodeURIComponent(id)}`));
      },
    },
    catalogue: {
      async findPlanningDataBySlug(slug) {
        return orNullOn404(async () => {
          const product = await transport<{ slug: string; categorySlug: string; leadTimeHours: number }>(
            `/products/${encodeURIComponent(slug)}`,
          );
          return {
            slug: product.slug,
            categorySlug: product.categorySlug,
            leadTimeHours: product.leadTimeHours,
          };
        });
      },
      async findPackshotBySlug(slug) {
        return orNullOn404(async () => {
          const product = await transport<{ media?: { kind?: string; src?: string }[] }>(
            `/products/${encodeURIComponent(slug)}`,
          );
          const media = product.media ?? [];
          const image = media.find((entry) => entry.kind === "packshot")?.src ?? media[0]?.src;
          return typeof image === "string" && image.trim() ? image : null;
        });
      },
    },
    availability: options.availability ?? unconfiguredAvailabilityRepository(),
    deliveryZones: {
      list() {
        return transport<DeliveryZone[]>("/delivery-zones");
      },
      forOrder(order) {
        return orNullOn404(() => transport<DeliveryZone>(`/orders/${encodeURIComponent(order.reference)}/delivery-zone`));
      },
    },
    slotRules: {
      getTimingRules() {
        return transport<TimingRules>("/settings/timing");
      },
    },
    butchery: options.butchery ?? unconfiguredButcheryRepository(),
    atelierMessages: unconfiguredAtelierMessagesRepository(),
    notificationOutbox: unconfiguredNotificationOutboxRepository(),
    notificationPreferences: unconfiguredNotificationPreferencesRepository(),
    consents: unconfiguredConsentRepository(),
    favourites: options.favourites ?? unconfiguredFavouritesRepository(),
  };
}
