import type { ID, DepositClass, Product } from "./catalog";
import type { FulfilmentMode } from "./fulfilment";

/* ────────────────────────────────────────────────────────────────────────────
 * Domaine « Commande »
 * ──────────────────────────────────────────────────────────────────────── */

export type OrderStatus =
  | "draft"
  | "pending_payment"
  | "paid_deposit"
  | "confirmed"
  | "in_preparation"
  | "weighed"
  | "ready"
  | "shipped"
  | "collected"
  | "closed"
  | "cancelled"
  | "no_show";

export type OrderChannel = "web" | "counter" | "phone" | "marketplace";

export type CartLineOption = {
  /** Identifiant de l'option : épaisseur, ficelage, marinade… */
  optionId: string;
  valueId: string;
  label: string;
  surchargeCents?: number;
  extraLeadHours?: number;
};

export type CartLine = {
  /** Clé de ligne (produit + configuration) — sert à regrouper les ajouts identiques. */
  id: string;
  productId: ID;
  slug: string;
  categorySlug: string;
  name: string;
  image: string;
  saleMode: Product["saleMode"];
  /** Mode de saisie utilisé par le client (mémorisé pour l'édition inline). */
  inputMode: "guests" | "weight" | "piece";
  guests?: number;
  appetite?: "small" | "normal" | "large";
  /** Poids estimé commandé, en grammes. */
  estimatedGrams: number;
  quantity: number;
  pricePerKgCents: number;
  unitPriceCents?: number;
  /** Variante choisie (format colis, ½ agneau…). */
  variantId?: string;
  variantLabel?: string;
  options: CartLineOption[];
  note?: string;
  depositClass: DepositClass;
  leadTimeHours: number;
  /** Badges recopiés pour l'affichage panier sans rappeler le catalogue. */
  badges: string[];
  /** Prix estimé de la ligne (calculé, jamais stocké côté serveur). */
  estimatedTotalCents: number;
};

export type OrderLine = {
  id: ID;
  productId: ID;
  slug: string;
  name: string;
  image: string;
  saleMode: Product["saleMode"];
  quantity: number;
  pricePerKgCents: number;
  estimatedGrams: number | null;
  realGrams: number | null;
  /** Prix estimé initial — ne bouge plus. */
  estimatedTotalCents: number;
  /** Prix final après pesée — null tant que la ligne n'est pas pesée. */
  finalTotalCents: number | null;
  varianceCents: number | null;
  variancePercent: number | null;
  depositClass: DepositClass;
  options: CartLineOption[];
  note?: string;
  weighedBy?: string;
  weighedAt?: string;
  lineDepositCents: number;
  /** Prix figé une fois la commande payée (audit). */
  priceLockedAt?: string;
};

export type PaymentType = "deposit" | "balance" | "full" | "refund" | "authorisation";
export type PaymentStatus =
  | "requires_action"
  | "authorized"
  | "captured"
  | "partially_captured"
  | "refunded"
  | "partially_refunded"
  | "failed"
  | "cancelled";

export type Payment = {
  id: ID;
  orderId: ID;
  type: PaymentType;
  status: PaymentStatus;
  amountCents: number;
  capturedCents: number;
  refundedCents: number;
  method: "card" | "apple_pay" | "google_pay" | "cash" | "ticket_resto" | "cheque";
  provider: string;
  providerRef?: string;
  /** Date d'expiration d'une autorisation bancaire (≈ 7 jours). */
  authorizationExpiresAt?: string;
  createdAt: string;
  details?: string;
};

export type DepositDecision = {
  /** Montant à régler en ligne aujourd'hui, en centimes. */
  amountCents: number;
  /** Montant estimé réglé en boutique / à la livraison. */
  balanceCents: number;
  /** 0–100, pour l'affichage « arrhes de 30 % ». */
  percent: number;
  /** Lignes concernées (si calcul au niveau ligne). */
  concernedLineIds: string[];
  /** Règles déclenchées, du plus strict au moins strict. */
  appliedRules: AppliedRule[];
  /** Explication client en français, prête à afficher. */
  customerExplanation: string;
  /** Le client peut-il choisir de tout payer en ligne ? */
  onlineChoiceAllowed: boolean;
  /** Le paiement au comptoir est-il possible (au moins pour le solde) ? */
  counterAllowed: boolean;
  /** Détail pédagogique pour le panneau « Pourquoi ce paiement d'avance ? ». */
  reasons: string[];
  /** Version de règles appliquée — recopiée sur la commande (audit). */
  ruleVersionId: string;
  computedAt: string;
};

export type AppliedRule = {
  ruleId: ID;
  name: string;
  /** Phrase lisible : « Pièce Exception → 50 % d'arrhes sur les lignes concernées ». */
  sentence: string;
  amountCents: number;
  overriddenBy?: string;
};

export type DepositAction =
  | { kind: "percent"; percent: number }
  | { kind: "fixed"; amountCents: number }
  | { kind: "higher-of"; percent: number; amountCents: number }
  | { kind: "full" }
  | { kind: "waiver" }
  | { kind: "customer-choice" };

export type DepositRule = {
  id: ID;
  code: string;
  name: string;
  enabled: boolean;
  priority: number;
  /** Portée. */
  scope: {
    modes?: FulfilmentMode[];
    storeIds?: ID[];
    validFrom?: string;
    validTo?: string;
  };
  conditions: {
    depositClasses?: DepositClass[];
    categorySlugs?: string[];
    productTags?: string[];
    minLineWeightGrams?: number;
    minCartTotalCents?: number;
    maxCartTotalCents?: number;
    customerTiers?: CustomerTier[];
    leadTimeOverHours?: number;
  };
  action: DepositAction;
  /** Base de calcul. */
  calculationBase: "concerned-lines" | "cart";
  floorCents?: number;
  capCents?: number;
  /** Arrondi à l'euro supérieur. */
  rounding: "none" | "up-to-euro";
  /** Si vrai, le résultat écrase les autres au lieu du « plus strict ». */
  override: boolean;
  /** Texte affiché au client (FR). */
  customerText: string;
  /** Explication courte pour l'équipe. */
  internalNote?: string;
  /** Modificateur CRM autorisé (R4). */
  crmModifier?: { tier: CustomerTier; effect: "halve" | "cap-at" | "waive" | "force-full"; value?: number };
};

export type DepositRuleVersion = {
  id: ID;
  versionNumber: number;
  status: "draft" | "published" | "archived";
  rules: DepositRule[];
  /** Paramètres globaux attachés à cette version. */
  parameters: {
    tolerancePercent: number;
    heavyRoastGrams: number;
    freeDeliveryThresholdCents: number;
    deliveryFeeCents: number;
    standardCounterMaxCents: number;
    onlineChoiceMinCents: number;
  };
  authorName: string;
  createdAt: string;
  publishedAt?: string;
  effectiveFrom?: string;
  changeReason: string;
  /** Diff résumé avant/après. */
  changes?: { field: string; before: string; after: string }[];
};

export type CustomerTier = "new" | "reliable" | "trusted" | "watch" | "prepay";

export type ReliabilityEventType =
  | "order_collected"
  | "order_delivered"
  | "no_show"
  | "late_cancellation"
  | "payment_incident"
  | "account_verified"
  | "loyalty_years";

export type ReliabilityScoreEvent = {
  id: ID;
  customerId: ID;
  type: ReliabilityEventType;
  points: number;
  occurredAt: string;
  /** Décote : poids restant après application de la règle de vieillissement. */
  effectivePoints?: number;
  orderId?: ID;
  note?: string;
  authorName?: string;
};

export type Customer = {
  id: ID;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  /** Score 0–100 exposé à l'équipe uniquement. */
  reliabilityScore: number;
  tier: CustomerTier;
  ordersCount: number;
  totalSpentCents: number;
  noShowCount: number;
  lateCancelCount: number;
  customerSince: string;
  preferredStoreId?: ID;
  preferredMode?: FulfilmentMode;
  preferredSlot?: string;
  allergies?: string[];
  butcherNotes?: string;
  marketingOptIn: boolean;
  smsOptIn: boolean;
  accountVerified: boolean;
  tierOverride?: { tier: CustomerTier; reason: string; by: string; until?: string };
  /** 360° : dernier panier pour le « recommander en 1 clic ». */
  lastOrderId?: ID;
  tags: string[];
  /** Bénéfice positif affiché au client (jamais de score négatif). */
  customerFacingBenefit?: string;
};

export type OrderEvent = {
  id: ID;
  orderId: ID;
  status: OrderStatus;
  at: string;
  authorName: string;
  channel: "system" | "customer" | "staff";
  message: string;
};

export type Order = {
  id: ID;
  reference: string;
  customerId: ID;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  channel: OrderChannel;
  status: OrderStatus;
  mode: FulfilmentMode;
  storeId: ID;
  storeName: string;
  slotId: string;
  slotLabel: string;
  slotDate: string;
  slotStartTime: string;
  lines: OrderLine[];
  estimatedTotalCents: number;
  finalTotalCents: number | null;
  deposit: DepositDecision;
  payments: Payment[];
  /** Somme réellement encaissée. */
  paidCents: number;
  balanceDueCents: number;
  createdAt: string;
  updatedAt: string;
  /** Échéance de préparation (slot − leadtime). */
  preparationDueAt: string;
  weighingCompletedAt?: string;
  readyAt?: string;
  collectedAt?: string;
  noShowAt?: string;
  timeline: OrderEvent[];
  /** Version de règles appliquée à la commande (immuable). */
  ruleVersionId: string;
  /** Empreinte de sécurité affichée au client (trust token). */
  securityToken: string;
  qrPayload: string;
  notes?: string;
  /** Créneau à risque : signalé dans le Kanban. */
  riskFlags: string[];
  /**
   * Cagnotte imputée sur cette commande, en centimes (GAP-12).
   *
   * C'est le montant que le client a VU au panier et sur lequel il a coché
   * « utiliser ma cagnotte ». Le serveur le revérifie à l'ingestion — il ne
   * le prend pas pour argent comptant — mais il doit figurer sur la commande :
   * une remise qui n'apparaît pas sur le document n'existe pas pour le client
   * qui la relit trois semaines plus tard.
   */
  walletCents?: number;
  channelStaffName?: string;
};

export type WasteLog = {
  id: ID;
  orderId: ID;
  orderLineId: ID;
  productName: string;
  grams: number;
  valueCents: number;
  reason: "no-show" | "late-cancellation" | "quality" | "error" | "other";
  depositRetainedCents: number;
  loggedAt: string;
  loggedBy: string;
  recoveryAction?: "remise-50" | "transformation" | "don" | "perte-seche";
  note?: string;
};

export type NotificationChannel = "email" | "sms" | "push" | "in-app";

export type NotificationTemplateKey =
  | "order_confirmation"
  | "order_in_preparation"
  | "order_weighed"
  | "order_ready_pickup"
  | "order_shipped"
  | "pickup_reminder"
  | "order_no_show"
  | "refund_issued"
  | "review_request"
  | "abandoned_cart";

export type NotificationLog = {
  id: ID;
  orderId?: ID;
  customerId?: ID;
  templateKey: NotificationTemplateKey;
  channel: NotificationChannel;
  recipient: string;
  sentAt: string;
  status: "queued" | "sent" | "delivered" | "failed" | "skipped";
  consentBasis: "transactional" | "opt-in";
};

export type AuditLogEntry = {
  id: ID;
  at: string;
  actorName: string;
  actorRole: string;
  entity: "deposit-rule" | "order" | "product" | "customer" | "user" | "settings";
  entityId: string;
  action: "create" | "update" | "delete" | "publish" | "rollback" | "override";
  before?: string;
  after?: string;
  reason?: string;
};

export type RoleKey = "owner" | "manager" | "butcher" | "counter" | "marketing";
/** Acteur d'une transition : un rôle interne ou le client lui-même. */
export type TransitionActor = RoleKey | "customer";

export type PermissionKey =
  | "orders.read"
  | "orders.write"
  | "orders.weigh"
  | "orders.cancel"
  | "orders.noshow"
  | "customers.read"
  | "customers.write"
  | "rules.read"
  | "rules.write"
  | "rules.publish"
  | "catalogue.read"
  | "catalogue.write"
  | "users.manage"
  | "settings.manage"
  | "analytics.read"
  | "waste.write";

export type StaffUser = {
  id: ID;
  name: string;
  email: string;
  role: RoleKey;
  storeIds: ID[];
  active: boolean;
  twoFactorEnabled: boolean;
  lastSeenAt?: string;
};

export type Role = {
  key: RoleKey;
  label: string;
  description: string;
  permissions: PermissionKey[];
};

export type Review = {
  id: ID;
  productSlug: string;
  productName: string;
  author: string;
  rating: number;
  title: string;
  body: string;
  createdAt: string;
  verified: boolean;
  source: "avis-verifies" | "google" | "maison";
  photos?: string[];
  staffReply?: string;
};

export type Recipe = {
  id: ID;
  slug: string;
  title: string;
  subtitle: string;
  image: string;
  prepMinutes: number;
  cookMinutes: number;
  servings: number;
  ingredients: { label: string; quantity: string; productSlug?: string }[];
  steps: string[];
  recommendedCutSlugs: string[];
};

export type AdviceRequest = {
  id?: ID;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  guests: number;
  occasion: string;
  budgetCents: number;
  message?: string;
  consent: boolean;
  createdAt?: string;
};
