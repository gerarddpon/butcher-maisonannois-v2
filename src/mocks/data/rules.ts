import type { DepositRule, DepositRuleVersion, Role, StaffUser, CustomerTier } from "@/core/domain/orders";

/* ────────────────────────────────────────────────────────────────────────────
 * Règles d'arrhes — version publiée « v4 » (en démonstration).
 * Chaque règle est rédigée pour être lue à voix haute par un gérant :
 * « Si … alors … ». Les valeurs sont modifiables en back-office.
 * ──────────────────────────────────────────────────────────────────────── */

export const mockDepositRules: DepositRule[] = [
  {
    id: "R1",
    code: "R1",
    name: "Pièces d'exception & sur-mesure",
    enabled: true,
    priority: 10,
    scope: { modes: ["pickup", "delivery"] },
    conditions: { depositClasses: ["exception", "sur-mesure"] },
    action: { kind: "percent", percent: 50 },
    calculationBase: "concerned-lines",
    floorCents: 1000,
    capCents: 30000,
    rounding: "up-to-euro",
    override: false,
    customerText:
      "Pièce d'exception ou découpe sur mesure : 50 % d'arrhes sur les lignes concernées pour réserver votre découpe.",
    internalNote: "Wagyu, Ibérique, côte de bœuf sur mesure, agneau entier.",
    crmModifier: { tier: "trusted", effect: "cap-at", value: 30 },
  },
  {
    id: "R1b",
    code: "R1b",
    name: "Méchoui & commandes événementielles",
    enabled: true,
    priority: 5,
    scope: { modes: ["pickup", "delivery"] },
    conditions: { leadTimeOverHours: 72 },
    action: { kind: "percent", percent: 50 },
    calculationBase: "concerned-lines",
    floorCents: 5000,
    capCents: 60000,
    rounding: "up-to-euro",
    override: false,
    customerText:
      "Commande événementielle (méchoui, agneau entier) : 50 % d'arrhes, préparation bloquée 72 h à l'avance.",
  },
  {
    id: "R2",
    code: "R2",
    name: "Panier à forte valeur",
    enabled: true,
    priority: 20,
    scope: { modes: ["pickup", "delivery"] },
    conditions: { minCartTotalCents: 12000 },
    action: { kind: "higher-of", percent: 30, amountCents: 4000 },
    calculationBase: "cart",
    floorCents: 4000,
    capCents: 30000,
    rounding: "up-to-euro",
    override: false,
    customerText:
      "Panier supérieur à 120 € : arrhes de 30 % du panier, avec un minimum de 40 €.",
  },
  {
    id: "R2b",
    code: "R2b",
    name: "Panier intermédiaire (50 € – 120 €)",
    enabled: true,
    priority: 30,
    scope: { modes: ["pickup"] },
    conditions: { minCartTotalCents: 5000, maxCartTotalCents: 11999 },
    action: { kind: "percent", percent: 20 },
    calculationBase: "cart",
    floorCents: 1000,
    rounding: "up-to-euro",
    override: false,
    customerText:
      "Panier entre 50 € et 120 € : arrhes de 20 % pour réserver votre créneau, le solde est réglé au retrait.",
    internalNote: "Comble le vide du cahier des charges entre R3 et R2. Valeur à confirmer par le gérant.",
  },
  {
    id: "R3",
    code: "R3",
    name: "Petit panier standard au retrait",
    enabled: true,
    priority: 40,
    scope: { modes: ["pickup"] },
    conditions: { maxCartTotalCents: 4999, depositClasses: ["standard"] },
    action: { kind: "customer-choice" },
    calculationBase: "cart",
    rounding: "none",
    override: false,
    customerText:
      "Petit panier standard : vous choisissez de payer en ligne ou au retrait, sans arrhes.",
    crmModifier: { tier: "watch", effect: "force-full" },
  },
  {
    id: "R-delivery",
    code: "R-DEL",
    name: "Livraison réfrigérée : paiement intégral",
    enabled: true,
    priority: 1,
    scope: { modes: ["delivery"] },
    conditions: {},
    action: { kind: "full" },
    calculationBase: "cart",
    rounding: "none",
    override: true,
    customerText:
      "Livraison réfrigérée : la commande est réglée en totalité en ligne. La différence de poids vous est remboursée après pesée.",
  },
];

export const mockDepositVersion: DepositRuleVersion = {
  id: "rv-4",
  versionNumber: 4,
  status: "published",
  rules: mockDepositRules,
  parameters: {
    tolerancePercent: 5,
    heavyRoastGrams: 1500,
    freeDeliveryThresholdCents: 9900,
    deliveryFeeCents: 1290,
    standardCounterMaxCents: 5000,
    onlineChoiceMinCents: 0,
  },
  authorName: "Hélène Annois",
  createdAt: "2026-09-02T09:30:00.000Z",
  publishedAt: "2026-09-02T10:12:00.000Z",
  effectiveFrom: "2026-09-05T00:00:00.000Z",
  changeReason:
    "Passage du seuil R2 de 150 € à 120 € et arrhes minimum de 40 € : trop de no-shows sur les paniers de 130 à 150 € en août.",
  changes: [
    { field: "R2 · seuil", before: "150,00 €", after: "120,00 €" },
    { field: "R2 · minimum", before: "30,00 €", after: "40,00 €" },
    { field: "R2b · taux", before: "aucune règle", after: "20 % sur 50–120 €" },
  ],
};

export const mockRoleDefinitions: Role[] = [
  {
    key: "owner",
    label: "Propriétaire",
    description: "Accès total, y compris la publication des règles et la gestion des comptes.",
    permissions: [
      "orders.read", "orders.write", "orders.weigh", "orders.cancel", "orders.noshow",
      "customers.read", "customers.write", "rules.read", "rules.write", "rules.publish",
      "catalogue.read", "catalogue.write", "users.manage", "settings.manage",
      "analytics.read", "waste.write",
    ],
  },
  {
    key: "manager",
    label: "Gérant de boutique",
    description: "Pilote la boutique : commandes, CRM, règles (brouillon) et catalogue de son magasin.",
    permissions: [
      "orders.read", "orders.write", "orders.weigh", "orders.cancel", "orders.noshow",
      "customers.read", "customers.write", "rules.read", "rules.write",
      "catalogue.read", "catalogue.write", "analytics.read", "waste.write",
    ],
  },
  {
    key: "butcher",
    label: "Boucher",
    description: "Liste de découpe, pesée et passage en prête. Aucun accès aux prix d'achat ni aux règles.",
    permissions: ["orders.read", "orders.weigh", "catalogue.read", "waste.write"],
  },
  {
    key: "counter",
    label: "Vendeur comptoir",
    description: "Remise des commandes, encaissement du solde, prise de commande téléphonique.",
    permissions: [
      "orders.read", "orders.write", "orders.cancel", "customers.read",
      "catalogue.read", "waste.write",
    ],
  },
  {
    key: "marketing",
    label: "Marketing & CRM",
    description: "Contenus, fiches produits, campagnes. Lecture seule sur les commandes.",
    permissions: ["orders.read", "customers.read", "customers.write", "catalogue.read", "catalogue.write", "analytics.read"],
  },
];

export const mockStaffUsers: StaffUser[] = [
  { id: "u1", name: "Hélène Annois", email: "helene@maison-annois.fr", role: "owner", storeIds: ["store-sannois", "store-franconville", "store-ermont"], active: true, twoFactorEnabled: true, lastSeenAt: "2026-10-27T07:40:00.000Z" },
  { id: "u2", name: "Karim Benali", email: "karim@maison-annois.fr", role: "manager", storeIds: ["store-sannois"], active: true, twoFactorEnabled: true, lastSeenAt: "2026-10-27T06:55:00.000Z" },
  { id: "u3", name: "Antoine Roux", email: "antoine@maison-annois.fr", role: "butcher", storeIds: ["store-sannois"], active: true, twoFactorEnabled: false, lastSeenAt: "2026-10-27T05:30:00.000Z" },
  { id: "u4", name: "Sabrina Lopez", email: "sabrina@maison-annois.fr", role: "counter", storeIds: ["store-sannois", "store-ermont"], active: true, twoFactorEnabled: false, lastSeenAt: "2026-10-26T18:10:00.000Z" },
  { id: "u5", name: "Marc Delaunay", email: "marc@maison-annois.fr", role: "manager", storeIds: ["store-franconville"], active: true, twoFactorEnabled: true },
  { id: "u6", name: "Julie Renard", email: "julie@maison-annois.fr", role: "marketing", storeIds: ["store-sannois"], active: false, twoFactorEnabled: true },
];

export const tierLabels: Record<CustomerTier, { label: string; emoji: string; effect: string }> = {
  new: { label: "Nouveau client", emoji: "🆕", effect: "Règles standard R1–R3" },
  reliable: { label: "Fiable", emoji: "✅", effect: "Arrhes −50 %, retrait sans arrhes jusqu'à 120 €" },
  trusted: { label: "Client de confiance", emoji: "⭐", effect: "Aucun arrhes, sauf pièces Exception plafonnées à 30 %" },
  watch: { label: "À surveiller", emoji: "⚠️", effect: "Arrhes minimum 30 % sur chaque commande" },
  prepay: { label: "Prépaiement obligatoire", emoji: "⛔", effect: "Paiement 100 % en ligne" },
};
