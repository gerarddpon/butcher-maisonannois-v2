/**
 * F-18 · Cagnotte, bons et cartes cadeaux.
 * ────────────────────────────────────────────────────────────────────────────
 * Tout est **registre** : un solde n'est jamais un champ qu'on incrémente, c'est
 * la somme de mouvements datés. C'est ce qui permet de répondre à « pourquoi
 * 340 points ? » et de réconcilier un solde avec son historique.
 *
 * Trois règles de la spec sont tenues ici :
 *   · **aucun bon sans fondement enregistré** (`basis` obligatoire) ;
 *   · **expiration publiée** — la date est affichée, jamais découverte à l'usage ;
 *   · **carte cadeau** : les lignes non périssables restent dans le champ de la
 *     rétractation (F-09), y compris lorsqu'elles ont été payées par carte cadeau.
 *
 * Le profilage (points fondés sur l'historique) exige un consentement : sans
 * `profiling`, la cagnotte s'alimente uniquement sur des événements de commande.
 */

import { randomUUID } from "node:crypto";
import type { Order } from "@/core/domain/orders";
import { mutateDb, readDb, type GiftCard, type LoyaltyEntry, type PortalDb, type Voucher } from "@/portal/data/store";
import { ordersForEmail, productShotOf } from "./orders";

const DAY = 86_400_000;
export const POINTS_PER_EURO = 1;
/**
 * Points de bienvenue — le geste de la Maison à l'ouverture de la carte.
 *
 * La référence (capture 5) montre un compte neuf avec « 320 points · 32,00 € »
 * avant toute commande : ce solde de départ est donc offert, pas gagné. Il est
 * versé **à l'inscription**, une seule fois, et il est écrit dans le registre
 * avec son fondement en clair — le module interdit un bon sans fondement
 * enregistré. Un compte qui n'a jamais commandé a donc de quoi essayer la
 * cagnotte au panier, ce qui est précisément ce que la capture promet.
 */
export const WELCOME_POINTS = 320;

/** Le mouvement de bienvenue d'un compte, s'il existe déjà. */
export function welcomeEntryFor(customerId: string): LoyaltyEntry | null {
  return readDb().loyaltyEntries.find((entry) => entry.customerId === customerId && entry.reason === "welcome") ?? null;
}

/** Verse les points de bienvenue. Idempotent : un seul mouvement par compte. */
export function grantWelcomePoints(customerId: string, at = new Date()): LoyaltyEntry | null {
  return awardPoints({
    customerId,
    points: WELCOME_POINTS,
    reason: "welcome",
    orderRef: null,
    basis: "Ouverture de la carte de fidélité — points de bienvenue",
    at,
  });
}
export const POINTS_VALIDITY_DAYS = 730;
export const VOUCHER_VALIDITY_DAYS = 365;

/* ── Points ──────────────────────────────────────────────────────────────── */

export function loyaltyEntriesFor(customerId: string): LoyaltyEntry[] {
  return readDb()
    .loyaltyEntries.filter((entry) => entry.customerId === customerId)
    .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
}

export type LoyaltySummary = {
  balance: number;
  earned: number;
  expired: number;
  expiringSoon: { points: number; at: string }[];
  entries: LoyaltyEntry[];
  rule: string;
};

/**
 * Un mouvement de cagnotte, tel qu'un écran le dessine.
 *
 * Le modèle stocke des points, une raison et parfois une commande ; la
 * référence affiche, elle, une ICÔNE ou la PHOTO du produit qui a valu les
 * points (« Gagnés : Commande CMD-8492 » + packshot). Ce sont des données
 * d'affaires, pas de la décoration : le service les résout, la vue les pose.
 */
export type LoyaltyMovement = LoyaltyEntry & {
  label: string;
  /** Photo du premier article de la commande, si le mouvement en vient. */
  image: string | null;
  orderRef: string | null;
};

export async function loyaltyMovementsFor(customerId: string, email: string): Promise<LoyaltyMovement[]> {
  const entries = loyaltyEntriesFor(customerId);
  const orders = await ordersForEmail(email);
  return Promise.all(
    entries
      .slice()
      .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
      .map(async (entry) => ({
        ...entry,
        label:
          entry.reason === "order"
            ? `Gagnés : commande ${(entry.orderRef ?? "").split(":")[0]}`.trim()
            : entry.reason === "review"
              ? "Gagnés : avis publié"
              : entry.reason === "expire"
                ? "Expirés"
                : entry.reason === "welcome"
                  ? "Bienvenue à la Maison"
                  : "Ajustement du compte",
        image: entry.orderRef ? await firstLineImageOf(entry.orderRef, orders) : null,
      })),
  );
}

/* La photo de la première ligne de la commande concernée. `null` est une
 * réponse : le mouvement s'affiche alors avec une icône. */
async function firstLineImageOf(rawRef: string, orders: Order[]): Promise<string | null> {
  /* Certains mouvements portent `CMD-9001:slug` : seule la référence de
   * commande permet de rattacher le mouvement à la ligne figée. */
  const orderRef = rawRef.includes(":") ? rawRef.split(":")[0] : rawRef;
  const order = orders.find((candidate) => candidate.reference === orderRef);
  const line = order?.lines[0];
  return line ? productShotOf(line.slug, line.image) : null;
}

export function loyaltyFor(customerId: string, now = new Date()): LoyaltySummary {
  const entries = loyaltyEntriesFor(customerId);
  const balance = entries.reduce((sum, entry) => sum + entry.points, 0);
  const earned = entries.filter((entry) => entry.points > 0).reduce((sum, entry) => sum + entry.points, 0);
  const expired = entries.filter((entry) => entry.points < 0).reduce((sum, entry) => sum + Math.abs(entry.points), 0);

  const expiringSoon = entries
    .filter((entry) => entry.points > 0 && entry.expiresAt && new Date(entry.expiresAt).getTime() - now.getTime() < 90 * DAY)
    .map((entry) => ({ points: entry.points, at: entry.expiresAt as string }));

  return {
    balance,
    earned,
    expired,
    expiringSoon,
    entries,
    rule: `1 point par euro dépensé sur une commande remise. Validité ${POINTS_VALIDITY_DAYS / 365} ans à compter de l'acquisition. Les points n'ont pas de valeur monétaire et ne sont jamais échangés sans votre accord.`,
  };
}

export type AwardPointsInput = {
  customerId: string;
  points: number;
  reason: LoyaltyEntry["reason"];
  orderRef?: string | null;
  basis?: string | null;
  at?: Date;
};

/**
 * Ajoute un crédit au brouillon courant. L'export permet à la publication
 * d'avis d'enregistrer statut, journal d'audit et récompense dans une seule
 * mutation atomique.
 */
export function awardPointsInDb(db: PortalDb, input: AwardPointsInput): LoyaltyEntry | null {
  if (input.points === 0) return null;
  /* Un même fait ne crédite qu'une fois : la clé est (raison, commande).
   * Les mouvements sans commande (bienvenue, ajustement) portent leur clé dans
   * la raison elle-même : `awardPointsInDb` refuse un second `welcome`. */
  if (!input.orderRef && input.reason === "welcome") {
    const already = db.loyaltyEntries.find(
      (entry) => entry.customerId === input.customerId && entry.reason === "welcome",
    );
    if (already) return null;
  }
  if (input.orderRef) {
    const already = db.loyaltyEntries.find(
      (entry) => entry.customerId === input.customerId && entry.orderRef === input.orderRef && entry.reason === input.reason,
    );
    if (already) return null;
  }
  const at = input.at ?? new Date();
  const entry: LoyaltyEntry = {
    id: randomUUID(),
    customerId: input.customerId,
    at: at.toISOString(),
    points: input.points,
    reason: input.reason,
    orderRef: input.orderRef ?? null,
    basis: input.basis ?? null,
    expiresAt: new Date(at.getTime() + POINTS_VALIDITY_DAYS * DAY).toISOString(),
  };
  db.loyaltyEntries.push(entry);
  return entry;
}

/** Crédit de points idempotent, adossé à un fait vérifiable. */
export function awardPoints(input: AwardPointsInput): LoyaltyEntry | null {
  if (input.points === 0) return null;
  return mutateDb((db) => awardPointsInDb(db, input));
}

/* ── Bons ────────────────────────────────────────────────────────────────── */

export function vouchersFor(customerId: string, now = new Date()): (Voucher & { state: "active" | "used" | "expired" })[] {
  return readDb()
    .vouchers.filter((voucher) => voucher.customerId === customerId)
    .map((voucher) => ({
      ...voucher,
      state: voucher.usedAt ? ("used" as const) : new Date(voucher.expiresAt).getTime() < now.getTime() ? ("expired" as const) : ("active" as const),
    }))
    .sort((a, b) => new Date(b.issuedAt).getTime() - new Date(a.issuedAt).getTime());
}

export function issueVoucher(input: {
  customerId: string;
  label: string;
  amountCents: number;
  /** Obligatoire : sans fondement, pas de bon. */
  basis: string;
  code?: string;
}): { ok: true; voucher: Voucher } | { ok: false; error: string } {
  if (!input.basis.trim()) return { ok: false, error: "Un bon ne peut pas être émis sans fondement enregistré." };
  if (input.amountCents <= 0) return { ok: false, error: "Montant invalide." };
  const now = new Date();
  const voucher: Voucher = {
    id: randomUUID(),
    customerId: input.customerId,
    code: input.code ?? `BON-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
    label: input.label,
    amountCents: input.amountCents,
    basis: input.basis,
    issuedAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + VOUCHER_VALIDITY_DAYS * DAY).toISOString(),
    usedAt: null,
    usedOrderRef: null,
  };
  mutateDb((db) => {
    db.vouchers.push(voucher);
    db.audit.push({
      id: randomUUID(),
      at: now.toISOString(),
      actor: "system",
      action: "voucher.issued",
      entity: voucher.code,
      detail: `${(voucher.amountCents / 100).toFixed(2)} € — ${voucher.basis}`,
    });
  });
  return { ok: true, voucher };
}

/* ── Cartes cadeaux ──────────────────────────────────────────────────────── */

export function giftCardsFor(customerId: string): GiftCard[] {
  return readDb()
    .giftCards.filter((card) => card.customerId === customerId)
    .sort((a, b) => new Date(b.issuedAt).getTime() - new Date(a.issuedAt).getTime());
}

export const giftCardByCode = (code: string): GiftCard | null =>
  readDb().giftCards.find((card) => card.code.toUpperCase() === code.trim().toUpperCase()) ?? null;

/**
 * Utilisation d'une carte sur une commande.
 * Le solde ne se modifie **que** par l'ajout d'un mouvement : la réconciliation
 * (`balance === initial + Σ mouvements`) est ainsi vérifiable à tout moment.
 */
export function redeemGiftCard(code: string, orderRef: string, amountCents: number): { ok: true; redeemedCents: number } | { ok: false; error: string } {
  const card = giftCardByCode(code);
  if (!card) return { ok: false, error: "Carte cadeau inconnue." };
  if (card.expiresAt && new Date(card.expiresAt).getTime() < Date.now()) return { ok: false, error: "Cette carte cadeau est expirée." };
  if (card.balanceCents <= 0) return { ok: false, error: "Le solde de cette carte est épuisé." };
  const redeemed = Math.min(card.balanceCents, Math.max(0, amountCents));
  if (redeemed === 0) return { ok: false, error: "Montant invalide." };

  mutateDb((db) => {
    const target = db.giftCards.find((candidate) => candidate.id === card.id);
    if (!target) return;
    target.transactions.push({
      at: new Date().toISOString(),
      amountCents: -redeemed,
      orderRef,
      label: `Utilisation sur la commande ${orderRef}`,
    });
    target.balanceCents -= redeemed;
  });
  return { ok: true, redeemedCents: redeemed };
}

/** Contrôle d'intégrité : solde = solde initial + somme des mouvements. */
export function reconcile(card: GiftCard): { ok: boolean; computedCents: number } {
  const computed = card.initialCents + card.transactions.reduce((sum, transaction) => sum + transaction.amountCents, 0);
  return { ok: computed === card.balanceCents, computedCents: computed };
}

export type WalletView = {
  points: number;
  expiringSoon: { points: number; at: string }[];
  vouchers: ReturnType<typeof vouchersFor>;
  activeVoucherCents: number;
  giftCards: (GiftCard & { reconciled: boolean })[];
  giftCardBalanceCents: number;
  rule: string;
};

export function walletFor(customerId: string, now = new Date()): WalletView {
  const loyalty = loyaltyFor(customerId, now);
  const vouchers = vouchersFor(customerId, now);
  const cards = giftCardsFor(customerId).map((card) => ({ ...card, reconciled: reconcile(card).ok }));
  return {
    points: loyalty.balance,
    expiringSoon: loyalty.expiringSoon,
    vouchers,
    activeVoucherCents: vouchers.filter((voucher) => voucher.state === "active").reduce((sum, voucher) => sum + voucher.amountCents, 0),
    giftCards: cards,
    giftCardBalanceCents: cards.reduce((sum, card) => sum + card.balanceCents, 0),
    rule: loyalty.rule,
  };
}

/* ══ DÉPENSER LA CAGNOTTE AU PANIER (GAP-12) ═══════════════════════════════
 * La capture 5 promet « Utiliser à la prochaine commande ». Le solde était
 * calculé et affiché ; aucun tunnel ne savait le dépenser. Une promesse
 * affichée sur un écran de fidélité et tenue nulle part est pire qu'une
 * absence de programme : le client compte dessus.
 *
 * ── Les deux règles, et pourquoi elles sont ici ──────────────────────────
 *   1. **Un point vaut un centime.** `POINTS_PER_EURO = 1`, soit un point par
 *      euro dépensé ; la capture écrit « 320 points (équivalent à 32,00 €) ».
 *      Donc 100 points = 1 €.
 *   2. **On ne dépense pas plus que ce que l'on doit.** Le plafond n'est pas
 *      arbitraire : il évite le cas absurde où la cagnotte rembourse de
 *      l'argent au client. Le plafond est donc le **total à payer**, arrhes
 *      aujourd'hui comprises.
 *
 * Le calcul est une fonction pure : la même est appelée par l'écran du panier
 * (pour afficher le maximum) et par l'ingestion (pour retenir le montant). Deux
 * calculs concurrents finiraient par diverger, et un écart entre le montant
 * annoncé et le montant débité est indéfendable.
 * ─────────────────────────────────────────────────────────────────────── */

/** Accès nommé au résumé, pour les appelants qui n'ont pas lu le module. */
export const loyaltySummaryFor = (customerId: string, now = new Date()) => loyaltyFor(customerId, now);

/** Centimes que vaut un point. 1 point par euro ⇒ 1 centime par point. */
export const CENTS_PER_POINT = 100 / POINTS_PER_EURO / 100; /* = 1 centime */

/** Le solde disponible d'un compte, en centimes. */
export function walletBalanceCents(customerId: string, now = new Date()): number {
  const summary = loyaltyFor(customerId, now);
  /* Les points ne valent rien s'ils sont négatifs : un solde débiteur n'existe
   * pas dans ce programme, et le plancher évite une remise négative. */
  return Math.max(0, Math.floor(summary.balance) * CENTS_PER_POINT);
}

export type WalletUse = {
  /** Ce que le client peut effectivement engager sur cette commande. */
  applicableCents: number;
  /** Ce qu'il a demandé (borné) — pour dire « vous avez demandé X, plafonné à Y ». */
  requestedCents: number;
  /** Solde du compte, avant emploi. */
  balanceCents: number;
  /** Plafond : le total à payer. */
  capCents: number;
  /** Raison du plafonnement, quand il y en a une — affichée au client. */
  cappedReason: string | null;
};

/**
 * Combien de cagnotte une commande peut absorber.
 *
 * `requestedCents` vient du client : il peut demander plus que son solde, plus
 * que sa commande, ou un montant négatif. Les trois sont ramenés dans la bande
 * utile plutôt que refusés — un client qui coche « utiliser ma cagnotte » sur
 * une commande plus petite que son solde ne fait pas une erreur, il fait ce que
 * le programme l'invite à faire.
 */
export function walletUseFor(input: {
  customerId: string;
  requestedCents: number;
  payableCents: number;
  now?: Date;
}): WalletUse {
  const balanceCents = walletBalanceCents(input.customerId, input.now);
  const capCents = Math.max(0, Math.floor(input.payableCents));
  const requested = Math.max(0, Math.floor(input.requestedCents || 0));
  const applicableCents = Math.min(requested, balanceCents, capCents);

  let cappedReason: string | null = null;
  if (requested > balanceCents) {
    cappedReason = `Votre solde ne permet que ${(balanceCents / 100).toFixed(2)} €.`;
  } else if (requested > capCents) {
    cappedReason = `La cagnotte ne peut pas dépasser le montant à payer (${(capCents / 100).toFixed(2)} €).`;
  }

  return { applicableCents, requestedCents: requested, balanceCents, capCents, cappedReason };
}

/**
 * Retient la cagnotte sur une commande. Écrit UN mouvement négatif, adossé à
 * la référence de commande : le solde baisse du montant exact, et l'historique
 * de la capture 5 montre la ligne correspondante (« Convertis : Bon 10 €
 * utilisé · −100 pts · 15 nov. 2026 »).
 *
 * Refuse un second emploi sur la même commande : une commande ne se paie
 * qu'une fois avec la même cagnotte, même si le formulaire est rejoué.
 */
export function spendWallet(input: {
  customerId: string;
  orderRef: string;
  amountCents: number;
  at?: Date;
}): { ok: true; points: number } | { ok: false; error: "deja-utilisee" | "montant" | "solde" } {
  const amount = Math.floor(input.amountCents);
  if (!Number.isFinite(amount) || amount <= 0) return { ok: false, error: "montant" };

  const at = input.at ?? new Date();
  const already = readDb().loyaltyEntries.find(
    (entry) => entry.orderRef === input.orderRef && entry.points < 0,
  );
  if (already) return { ok: false, error: "deja-utilisee" };

  const points = Math.round(amount / CENTS_PER_POINT);
  const balance = loyaltyFor(input.customerId, at).balance;
  if (points > balance) return { ok: false, error: "solde" };

  mutateDb((db) => {
    db.loyaltyEntries.push({
      id: randomUUID(),
      customerId: input.customerId,
      at: at.toISOString(),
      points: -points,
      reason: "adjust",
      orderRef: input.orderRef,
      expiresAt: null,
    });
    db.audit.push({
      id: randomUUID(),
      at: at.toISOString(),
      actor: `customer:${input.customerId}`,
      action: "wallet.spent",
      entity: input.orderRef,
      detail: `${points} points (${(amount / 100).toFixed(2)} €)`,
    });
  });

  return { ok: true, points };
}

/** Crédite les points d'une commande remise. 1 point par euro encaissé. */
export function awardOrderPoints(input: {
  customerId: string;
  orderRef: string;
  paidCents: number;
  at?: Date;
}): number {
  const points = Math.floor(input.paidCents / 100) * POINTS_PER_EURO;
  if (points <= 0) return 0;
  const already = readDb().loyaltyEntries.find(
    (entry) => entry.orderRef === input.orderRef && entry.points > 0 && entry.reason === "order",
  );
  if (already) return 0;
  awardPoints({ customerId: input.customerId, points, reason: "order", orderRef: input.orderRef, at: input.at });
  return points;
}
