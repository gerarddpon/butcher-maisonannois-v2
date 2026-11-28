import type { Order } from "@/core/domain/orders";
import type { DeliveryZone, FulfilmentMode, Store, TimingRules } from "@/core/domain/fulfilment";
import type { ProductStoreAvailabilityRecord } from "@/core/domain/availability";
import type { AtelierMessage, ButcheryPreference, ConsentPurpose, ConsentRecord, FavouriteOwner, FavouriteRecord, NotificationPreference, OutboxNotification } from "@/portal/data/store";

/** Source unique consommée par les services serveur du portail. */
export type PortalDataSource = "mock" | "api";

export type FulfilmentChange = {
  mode: FulfilmentMode;
  slotDate: string;
  slotStartTime: string;
  slotLabel: string;
  note: string;
};

export type OrderOverridePatch = {
  mode?: FulfilmentMode;
  slotLabel?: string;
  slotDate?: string;
  slotStartTime?: string;
  cancelledAt?: string | null;
  /* Motif d'annulation — voir `OrderOverride` dans `store.ts`. Facultatif. */
  cancellationReason?: string | null;
  balanceSettledAt?: string | null;
  note?: string;
};

export type OrderCapacityQuery = {
  storeId: string;
};

/** Données catalogue nécessaires au calcul serveur d'un délai de préparation. */
export type ProductPlanningData = {
  slug: string;
  categorySlug: string;
  leadTimeHours: number;
};

/**
 * Contrats persistants du portail. Les méthodes sont asynchrones même en Mock :
 * le consommateur ne dépend donc ni du fichier JSON ni du transport choisi.
 */
export interface PortalOrdersRepository {
  findByReference(reference: string): Promise<Order | null>;
  listForCustomerEmail(email: string): Promise<Order[]>;
  listForCapacity(query: OrderCapacityQuery): Promise<Order[]>;
  applyOverride(reference: string, patch: OrderOverridePatch, actor: string): Promise<Order>;
  updateFulfilment(reference: string, change: FulfilmentChange, actor: string): Promise<Order>;
}

export interface PortalStoresRepository {
  list(): Promise<Store[]>;
  findById(id: string): Promise<Store | null>;
}

export interface PortalCatalogueRepository {
  findPlanningDataBySlug(slug: string): Promise<ProductPlanningData | null>;
  /** Packshot archivé sur la fiche; les commandes gardent priorité avec leur image figée. */
  findPackshotBySlug(slug: string): Promise<string | null>;
}

/** Lecture groupée, sans mutation ni stockage local du portail. */
export interface PortalAvailabilityRepository {
  listForProducts(slugs: string[]): Promise<ProductStoreAvailabilityRecord[]>;
}

export interface PortalDeliveryZonesRepository {
  list(): Promise<DeliveryZone[]>;
  /** Résolution serveur à partir de l'adresse enregistrée pour cette commande. */
  forOrder(order: Order): Promise<DeliveryZone | null>;
}

export interface PortalSlotRulesRepository {
  getTimingRules(): Promise<TimingRules>;
}

/** Caller-owned preparation preferences; API persistence remains unconfigured until qualified. */
export type ButcheryPreferenceWrite = Omit<ButcheryPreference, "id" | "customerId">;

export interface PortalButcheryRepository {
  listForCustomer(customerId: string): Promise<ButcheryPreference[]>;
  saveForCustomer(customerId: string, preference: ButcheryPreferenceWrite): Promise<ButcheryPreference>;
  deleteForCustomer(customerId: string, slug: string): Promise<boolean>;
}

/** A new customer instruction; repository adapters assign the persistent ID. */
export type AtelierMessageCreate = Omit<AtelierMessage, "id">;

/** Customer-owned messages attached to an order. No HTTP route is qualified yet. */
export interface PortalAtelierMessagesRepository {
  listForCustomerOrder(customerId: string, orderRef: string): Promise<AtelierMessage[]>;
  createForCustomer(message: AtelierMessageCreate): Promise<AtelierMessage>;
}

/**
 * Read-only order-scoped notification history; API persistence remains unqualified.
 * `orderEmail` preserves legacy rows with no customerId, but is resolved from
 * the authenticated order on the server and is never trusted from browser input.
 */
export type NotificationOutboxWrite = Omit<OutboxNotification, "id" | "status" | "createdAt" | "sentAt" | "attempts">;

/** Customer-owned notification delivery records; marketing eligibility is rechecked at delivery time. */
export interface PortalNotificationOutboxRepository {
  listForCustomer(customerId: string): Promise<OutboxNotification[]>;
  listForCustomerOrder(customerId: string, orderRef: string, orderEmail: string): Promise<OutboxNotification[]>;
  enqueue(notification: NotificationOutboxWrite): Promise<OutboxNotification | null>;
  suppressQueuedMarketingForCustomer(customerId: string, channel?: "email" | "sms"): Promise<number>;
  /** Process only these server-held IDs returned by enqueue; never drain the global queue. */
  deliverQueuedByIds(notificationIds: readonly string[]): Promise<number>;
  unreadCountForCustomer(customerId: string): Promise<number>;
  markSeenForCustomer(customerId: string, email: string): Promise<void>;
}

/** Customer-owned notification preferences; consent evidence remains separate. */
export type NotificationPreferenceWrite = Pick<NotificationPreference, "category" | "channel" | "enabled">;

export interface PortalNotificationPreferencesRepository {
  /** Explicitly saved preferences only; the service supplies display defaults. */
  listForCustomer(customerId: string): Promise<NotificationPreference[]>;
  upsertForCustomer(customerId: string, preference: NotificationPreferenceWrite): Promise<NotificationPreference>;
  disableMarketingChannelForCustomer(customerId: string, channel: "email" | "sms"): Promise<void>;
  suspendForPause(customerId: string): Promise<void>;
  resumeAfterPause(customerId: string): Promise<void>;
}

/** Consent evidence, kept distinct from editable notification channel preferences. */
export interface PortalConsentRepository {
  listForCustomer(customerId: string): Promise<ConsentRecord[]>;
  /**
   * Preuve d'un consentement recueilli **dans l'interface**, sans double
   * opt-in : les traitements d'observation (audience, personnalisation) ne
   * passent par aucun message, il n'y a donc rien à confirmer. Distinct de
   * `createPending` : un enregistrement confirmé n'est pas « en attente », et
   * `createPending` le refuse à juste titre.
   */
  recordGranted(record: ConsentRecord): Promise<ConsentRecord>;
  createPending(record: ConsentRecord): Promise<ConsentRecord>;
  confirmPending(customerId: string, secret: string, confirmedAt: string): Promise<ConsentRecord | null>;
  withdrawForCustomer(customerId: string, purpose: ConsentPurpose, withdrawnAt: string): Promise<number>;
}

export type FavouriteAddOutcome = "added" | "exists" | "limit" | "unknown-product";
export type FavouriteToggleOutcome = "added" | "removed" | "limit" | "unknown-product";
export type FavouriteImportResult = { imported: number; ignored: string[] };

/**
 * Server-side persistence boundary for account and visitor favourites.
 * Claim/import operations are aggregate operations so each adapter can keep
 * the transfer, deduplication and audit record atomic.
 */
export interface PortalFavouritesRepository {
  listForOwner(owner: FavouriteOwner): Promise<FavouriteRecord[]>;
  addIfBelowLimit(record: FavouriteRecord, limit: number): Promise<FavouriteAddOutcome>;
  toggle(owner: FavouriteOwner, record: FavouriteRecord, limit: number): Promise<FavouriteToggleOutcome>;
  remove(owner: FavouriteOwner, slug: string): Promise<boolean>;
  clear(owner: FavouriteOwner): Promise<number>;
  claimVisitor(visitorId: string, customerId: string): Promise<number>;
  importForOwner(owner: FavouriteOwner, slugs: string[], limit: number): Promise<FavouriteImportResult>;
}

export type PortalRepositories = {
  source: PortalDataSource;
  orders: PortalOrdersRepository;
  stores: PortalStoresRepository;
  catalogue: PortalCatalogueRepository;
  availability: PortalAvailabilityRepository;
  deliveryZones: PortalDeliveryZonesRepository;
  slotRules: PortalSlotRulesRepository;
  butchery: PortalButcheryRepository;
  atelierMessages: PortalAtelierMessagesRepository;
  notificationOutbox: PortalNotificationOutboxRepository;
  notificationPreferences: PortalNotificationPreferencesRepository;
  consents: PortalConsentRepository;
  favourites: PortalFavouritesRepository;
};

export type PortalApiRequest = {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: unknown;
  signal?: AbortSignal;
};

/** Injection utilisée par les tests de contrat; le transport par défaut est serveur. */
export type PortalApiTransport = <T>(path: string, request?: PortalApiRequest) => Promise<T>;
