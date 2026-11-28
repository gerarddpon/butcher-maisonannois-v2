/**
 * F-01 / F-02 / P13-F05 · Projection des commandes.
 * ────────────────────────────────────────────────────────────────────────────
 * Les lectures et mutations passent par le contrat `PortalRepositories` ; le
 * service métier ne choisit ni le jeu Mock ni le transport API. La ligne figée
 * porte les noms, prix et poids historiques, tandis que la boutique est résolue
 * via son repository pour ne pas dépendre d'une fixture locale.
 *
 * Toute lecture est filtrée côté serveur par l'identité résolue (compte ou jeton
 * de commande vérifié) : aucun identifiant fourni par le client n'est cru.
 */

import type { Order, OrderLine } from "@/core/domain/orders";
import { getMarketConfig, categoryRule } from "@/portal/config/market";
import { categorySlugOf } from "@/portal/data/catalogue";
import { orderEntitlements, type OrderEntitlements } from "@/portal/core/entitlements";
import { handoverDate, orderStatusInfo, projectStatus, slotEnd, timelineFor, type TimelineStep } from "@/portal/core/status";
import { lotForLine, type LotInfo } from "@/portal/data/traceability";
import { portalRepositories } from "@/portal/repositories/factory";
import type { OrderOverridePatch } from "@/portal/repositories/contracts";

export type { Order, OrderLine };

export type LineView = {
  line: OrderLine;
  lot: LotInfo;
  /**
   * L'image de la ligne, garantie par le service.
   *
   * Le modèle portait déjà `OrderLine.image`, mais rien ne garantissait
   * qu'elle fût peuplée : une ligne dont le `productMeta` manquait arrivait
   * au rendu avec une chaîne vide, et la vue — qui ne sait rien du
   * catalogue — affichait un trou. Le service, lui, sait : il retombe sur la
   * fiche produit par le slug, puis sur `null`. Les vues reçoivent donc
   * toujours une réponse utilisable, et n'ont plus à tester trois cas.
   */
  image: string | null;
  vatRate: number;
  /** Prix net de TVA, en centimes (prix TTC affiché au client). */
  netCents: number;
  vatCents: number;
  categoryLabel: string;
  withdrawable: boolean;
  withdrawalReason: string | null;
};

export type PaymentView = {
  id: string;
  orderRef: string;
  type: string;
  status: string;
  method: string;
  amountCents: number;
  capturedCents: number;
  refundedCents: number;
  createdAt: string;
  providerRef: string | null;
  authorizationExpiresAt: string | null;
};

export type OrderView = {
  order: Order;
  status: ReturnType<typeof orderStatusInfo>;
  entitlements: OrderEntitlements;
  timeline: TimelineStep[];
  lines: LineView[];
  payments: PaymentView[];
  slotEndsAt: string;
  handoverAt: string | null;
  balanceDueCents: number;
  paidCents: number;
  totals: { subtotalCents: number; vatCents: number; totalCents: number; depositCents: number };
  store: { name: string; phone: string; shortName: string; address: string } | null;
  hasInvoice: boolean;
  openClaims: number;
  withdrawalSubmitted: boolean;
};

export async function storeInfo(storeId: string): Promise<OrderView["store"]> {
  const store = await portalRepositories().stores.findById(storeId);
  if (!store) return null;
  return {
    name: store.name,
    phone: store.phone,
    shortName: store.shortName,
    address: `${store.address.line1}, ${store.address.postalCode} ${store.address.city}`,
  };
}

/** Tous les accès à la commande passent par la fabrique serveur Mock/API. */
export function setOrderOverride(reference: string, patch: OrderOverridePatch, actor: string): Promise<Order> {
  return portalRepositories().orders.applyOverride(reference, patch, actor);
}

export function findOrder(reference: string): Promise<Order | null> {
  return portalRepositories().orders.findByReference(reference);
}

/** Commandes rattachées à l'adresse vérifiée du compte, côté serveur. */
export function ordersForEmail(email: string): Promise<Order[]> {
  return portalRepositories().orders.listForCustomerEmail(email);
}

/** Commandes d'un compte : même règle, l'e-mail du compte fait foi. */
export function ordersForCustomer(email: string): Promise<Order[]> {
  return ordersForEmail(email);
}

/**
 * P13-F03 · Slugs achetés fréquemment par ce compte.
 *
 * Règle approuvée : tout l'historique disponible; au moins deux commandes
 * distinctes terminées (`collected` ou `closed`); une ligne produit ne compte
 * qu'une fois par commande, quelle que soit sa quantité. L'identité filtrée
 * reste celle fournie par la session serveur.
 */
export const FREQUENT_PURCHASE_MIN_DISTINCT_ORDERS = 2;
const FREQUENT_PURCHASE_COMPLETED_STATUSES = new Set<Order["status"]>(["collected", "closed"]);

export async function frequentPurchaseSlugsForCustomer(email: string): Promise<Set<string>> {
  const orders = await ordersForCustomer(email);
  const orderCountBySlug = new Map<string, number>();
  for (const order of orders) {
    if (!FREQUENT_PURCHASE_COMPLETED_STATUSES.has(order.status)) continue;
    const distinctSlugs = new Set(order.lines.map((line) => line.slug.trim()).filter(Boolean));
    for (const slug of distinctSlugs) {
      orderCountBySlug.set(slug, (orderCountBySlug.get(slug) ?? 0) + 1);
    }
  }
  return new Set(
    [...orderCountBySlug.entries()]
      .filter(([, orderCount]) => orderCount >= FREQUENT_PURCHASE_MIN_DISTINCT_ORDERS)
      .map(([slug]) => slug),
  );
}

/** Montants TTC → net + TVA, par taux de catégorie. */
export function splitVat(totalCents: number, rate: number): { netCents: number; vatCents: number } {
  const net = Math.round((totalCents * 100) / (100 + rate));
  return { netCents: net, vatCents: totalCents - net };
}

export function lineTotalCents(line: OrderLine): number {
  return line.finalTotalCents ?? line.estimatedTotalCents;
}

/**
 * Vue complète d'une commande pour les écrans.
 * Les données ponctuelles (réclamations, rétractation, facture) sont passées en
 * paramètre plutôt que lues ici : ce module reste sans effet de bord.
 */
/* ── IMAGE DE LIGNE, SANS DÉPENDANCE AUX FIXTURES ─────────────────────────
 * Priorité à l'image figée sur la commande; pour les anciennes lignes qui
 * n'en portaient pas, le packshot vient du repository catalogue sélectionné.
 * Une panne de cette donnée facultative ne masque pas le reste de la commande. */
async function resolveLineImage(slug?: string, image?: string): Promise<string | null> {
  if (image?.trim()) return image;
  if (!slug) return null;
  try {
    return await portalRepositories().catalogue.findPackshotBySlug(slug);
  } catch {
    return null;
  }
}

export async function buildOrderView(
  order: Order,
  extras: {
    claims?: { orderRef: string }[];
    withdrawals?: { orderRef: string }[];
    invoices?: { orderRef: string }[];
    now?: Date;
    /** `undefined` demande le store au repository; `null` signifie « non résolu par la source sélectionnée ». */
    store?: OrderView["store"];
  } = {},
): Promise<OrderView> {
  const config = getMarketConfig();
  const now = extras.now ?? new Date();
  const store = extras.store === undefined ? await storeInfo(order.storeId) : extras.store;

  const lines: LineView[] = await Promise.all(order.lines.map(async (line) => {
    const rule = categoryRule(categorySlugOf(line.slug), config);
    const total = lineTotalCents(line);
    const { netCents, vatCents } = splitVat(total, rule.vatRate);
    return {
      line,
      lot: lotForLine(line, order.createdAt),
      image: await resolveLineImage(line.slug, line.image),
      vatRate: rule.vatRate,
      netCents,
      vatCents,
      categoryLabel: rule.label,
      withdrawable: rule.withdrawable,
      withdrawalReason: rule.withdrawable ? null : (rule.withdrawalExclusionReason ?? "Bien exclu du droit de rétractation."),
    };
  }));

  const totalCents = lines.reduce((sum, line) => sum + lineTotalCents(line.line), 0);
  const vatCents = lines.reduce((sum, line) => sum + line.vatCents, 0);

  return {
    order,
    status: orderStatusInfo(order),
    entitlements: orderEntitlements(order, now, config),
    timeline: timelineFor(order),
    lines,
    payments: order.payments.map((payment) => ({
      id: payment.id,
      orderRef: order.reference,
      type: payment.type,
      status: payment.status,
      method: payment.method,
      amountCents: payment.amountCents,
      capturedCents: payment.capturedCents,
      refundedCents: payment.refundedCents,
      createdAt: payment.createdAt,
      providerRef: payment.providerRef ?? null,
      authorizationExpiresAt: payment.authorizationExpiresAt ?? null,
    })),
    slotEndsAt: slotEnd(order).toISOString(),
    handoverAt: handoverDate(order)?.toISOString() ?? null,
    balanceDueCents: order.balanceDueCents,
    paidCents: order.paidCents,
    /* Le versement d'avance : `deposit.amountCents` quand le tunnel l'a
     * construit, sinon ce qui a été payé hors cagnotte. Une commande déposée
     * par la boutique n'a pas toujours ce bloc, et un écran qui lit un champ
     * absent tombe au lieu d'afficher un zéro honnête. */
    totals: {
      subtotalCents: totalCents - vatCents,
      vatCents,
      totalCents,
      depositCents: order.deposit?.amountCents ?? Math.max(0, order.paidCents - (order.walletCents ?? 0)),
    },
    store,
    hasInvoice: (extras.invoices ?? []).some((invoice) => invoice.orderRef === order.reference),
    openClaims: (extras.claims ?? []).filter((claim) => claim.orderRef === order.reference).length,
    withdrawalSubmitted: (extras.withdrawals ?? []).some((withdrawal) => withdrawal.orderRef === order.reference),
  };
}

/** Statut portail seul (listes, tableaux de bord). */
export const orderStatus = (order: Order) => projectStatus(order);

/** Résumé d'une commande pour les listes — pas de lignes, pas de lots. */
export type OrderSummary = {
  reference: string;
  createdAt: string;
  status: ReturnType<typeof orderStatusInfo>;
  mode: Order["mode"];
  storeName: string;
  slotLabel: string;
  slotDate: string;
  totalCents: number;
  paidCents: number;
  balanceDueCents: number;
  /** Part de `paidCents` couverte par la cagnotte (GAP-12), 0 s'il n'y en a pas. */
  walletCents: number;
  itemCount: number;
  firstProductNames: string[];
  /** Packshot de la première ligne — la référence met une vignette sur chaque
   *  carte de commande. `null` quand la ligne n'en porte pas : la vue dessine
   *  alors un médaillon, jamais un cadre vide. */
  firstProductImage: string | null;
};

/* Packshot d'une ligne — partagé entre liste, détail, réclamation, avis et
 * cagnotte. La résolution respecte la source sélectionnée par la fabrique. */
export function productShotOf(slug?: string, image?: string): Promise<string | null> {
  return resolveLineImage(slug, image);
}

export async function summarise(order: Order): Promise<OrderSummary> {
  return {
    reference: order.reference,
    createdAt: order.createdAt,
    status: orderStatusInfo(order),
    mode: order.mode,
    storeName: order.storeName,
    slotLabel: order.slotLabel,
    slotDate: order.slotDate,
    totalCents: order.finalTotalCents ?? order.estimatedTotalCents,
    paidCents: order.paidCents,
    balanceDueCents: order.balanceDueCents,
    walletCents: order.walletCents ?? 0,
    itemCount: order.lines.reduce((sum, line) => sum + line.quantity, 0),
    firstProductNames: order.lines.slice(0, 3).map((line) => line.name),
    /* Certaines lignes portent `image` directement (données de démonstration) ;
     * les autres n'ont que le slug. On retombe sur la fiche produit, comme la
     * cagnotte le fait déjà pour ses mouvements. */
    firstProductImage: await resolveLineImage(order.lines[0]?.slug, order.lines[0]?.image),
  };
}

/* ── Filtrage, tri et regroupement des commandes (C-10 : pas de logique métier en vue) ───
 * Ce qui suit était jusque-là dans `OrdersPage`. Il appartient au service :
 * la page ne doit que recevoir des données déjà prêtes à l'affichage.
 */

export type OrderFilterState = "tous" | "en-cours" | "terminees" | "sans-suite";
export type OrderSort = "recent" | "ancien" | "montant";
export type OrderPeriod = "tous" | "30j" | "12mois";

export type OrderFilterParams = {
  state: OrderFilterState;
  period: OrderPeriod;
  sort: OrderSort;
  query: string;
};

export type OrderGroup = {
  title: string;
  hint: string;
  items: OrderSummary[];
};

export type OrderFilterResult = {
  rows: OrderSummary[];
  groups: OrderGroup[];
  shown: number;
  total: number;
  filtered: boolean;
};

const STATES: Record<OrderFilterState, { label: string; tone: string[] }> = {
  tous: { label: "Toutes", tone: [] },
  "en-cours": { label: "En cours", tone: ["success", "danger"] },
  terminees: { label: "Terminées", tone: ["success"] },
  "sans-suite": { label: "Sans suite", tone: ["danger"] },
};

/**
 * Filtre, trie et groupe les commandes d'un client selon les paramètres
 * fournis par l'URL. Toute la logique de filtrage et de tri est ici, pas en
 * vue.
 */
export function filterAndSortOrders(
  summaries: OrderSummary[],
  params: OrderFilterParams,
): OrderFilterResult {
  const { state, period, sort, query } = params;

  const since =
    period === "30j"
      ? Date.now() - 30 * 86_400_000
      : period === "12mois"
        ? Date.now() - 365 * 86_400_000
        : null;

  const matches = summaries.filter((row) => {
    const stateTones = STATES[state].tone;
    if (stateTones.length > 0 && !stateTones.includes(row.status.tone)) return false;
    if (since && new Date(row.createdAt).getTime() < since) return false;
    if (!query) return true;
    const haystack = [
      row.reference,
      row.storeName,
      row.status.label,
      ...row.firstProductNames,
    ].join(" ").toLowerCase();
    return haystack.includes(query);
  });

  const rows = [...matches].sort((a, b) => {
    if (sort === "montant") return b.totalCents - a.totalCents;
    const delta = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    return sort === "ancien" ? delta : -delta;
  });

  const groups: OrderGroup[] = [
    {
      title: "En cours",
      hint: "Commandes à préparer, prêtes ou à retirer.",
      items: rows.filter((row) => !["success", "danger"].includes(row.status.tone)),
    },
    {
      title: "Terminées",
      hint: "Retirées ou livrées : vos documents restent disponibles dix ans.",
      items: rows.filter((row) => row.status.tone === "success"),
    },
    {
      title: "Sans suite",
      hint: "Annulées, non retirées ou remboursées.",
      items: rows.filter((row) => row.status.tone === "danger"),
    },
  ];

  const filtered =
    state !== "tous" || period !== "tous" || sort !== "recent" || query !== "";

  return {
    rows,
    groups,
    shown: rows.length,
    total: summaries.length,
    filtered,
  };
}

/**
 * C-10 : toute la logique de calcul des paiements est dans le service, pas en vue.
 * Retourne les paiements plats de toutes les commandes d'un client, avec les
 * totaux calculés (encaissé, dû, autorisations en attente) et le tri par date.
 */
export type PaymentsSummary = {
  payments: PaymentView[];
  capturedCents: number;
  dueCents: number;
  authorisations: PaymentView[];
};

export async function paymentsForCustomer(email: string): Promise<PaymentsSummary> {
  const orders = await ordersForCustomer(email);
  const views = await Promise.all(orders.map((order) => buildOrderView(order)));

  const payments: PaymentView[] = views.flatMap((view) => view.payments);

  const capturedCents = payments.reduce(
    (sum, payment) => sum + payment.capturedCents - payment.refundedCents,
    0,
  );
  const dueCents = views.reduce((sum, view) => sum + view.balanceDueCents, 0);
  const authorisations = payments.filter(
    (payment) => payment.status === "authorized" || payment.status === "requires_action",
  );

  return {
    payments: payments
      .slice()
      .sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      ),
    capturedCents,
    dueCents,
    authorisations,
  };
}
