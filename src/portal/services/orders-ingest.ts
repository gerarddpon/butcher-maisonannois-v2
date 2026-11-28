/**
 * ══ INGESTION D'UNE COMMANDE PASSÉE EN BOUTIQUE ═══════════════════════════
 *
 * ── Le trou que ce fichier bouche ──────────────────────────────────────────
 * La boutique et l'espace client étaient deux applications dans la même
 * coquille. Le tunnel de commande écrivait dans un tableau en mémoire du
 * NAVIGATEUR (`mocks/persistence.ts` → `localStorage`) ; le portail lisait un
 * jeu figé importé au build (`mocks/data/orders.ts`). Conséquence mesurée :
 * une commande passée en boutique **n'apparaissait jamais** dans « Mes
 * commandes ». Les deux moitiés ne se parlaient pas.
 *
 * ── Ce que fait ce service ─────────────────────────────────────────────────
 * `ingestOrder` reçoit la commande telle que la boutique l'a conclue, la
 * valide, la range dans le magasin du portail (`orders`), et émet sa facture
 * si elle est due. `services/orders.ts` fusionne ensuite cette table avec le
 * jeu de démonstration : le portail voit donc les commandes réelles EN PLUS
 * de celles du semis, sans que rien ne soit dupliqué.
 *
 * ── Pourquoi le serveur ne recalcule rien ─────────────────────────────────
 * Une commande est un fait accompli. Les prix, les poids et les arrhes sont
 * figés au moment de la conclusion ; les rejouer contre le catalogue
 * d'aujourd'hui donnerait un autre montant que celui que le client a vu, et
 * une facture qui ne correspondrait plus à ce qu'il a payé. Le serveur range,
 * il ne réinterprète pas.
 *
 * ── Ce qu'il refuse, et pourquoi ─────────────────────────────────────────
 *   · une commande sans lignes — une commande vide n'est pas une commande ;
 *   · un montant négatif ou non fini — une erreur d'arithmétique ne doit pas
 *     entrer dans la comptabilité ;
 *   · un doublon de référence — une commande est unique. Un renvoi de
 *     formulaire (double clic, réseau capricieux) ne doit pas créer deux
 *     commandes ni deux factures : la seconde ingestion rend la première.
 *
 * ── Et ce qu'il ne fait PAS ───────────────────────────────────────────────
 * Il n'authentifie pas l'appelant : c'est le rôle de la route (`/api/commandes`),
 * qui lit l'identité dans la session et refuse une commande conclus au nom
 * d'un autre. Un service qui ferait les deux finirait par être appelé
 * ailleurs sans la garde.
 */

import { randomUUID } from "node:crypto";
import type { Order } from "@/core/domain/orders";
import { normalizeEmail } from "@/portal/auth/tokens";
import { mutateDb, readDb, type StoredOrder } from "@/portal/data/store";
import { ensureInvoice } from "@/portal/services/documents";
import { ordersForEmail } from "@/portal/services/orders";
import { awardOrderPoints, spendWallet, walletUseFor } from "@/portal/services/wallet";

export type IngestResult =
  | {
      ok: true;
      reference: string;
      created: boolean;
      invoiceNumber: string | null;
      /** Points effectivement retenus sur la cagnotte, et montant imputé. */
      wallet: { points: number; cents: number };
      /** Points gagnés sur la part réglée par carte (0 au rejeu). */
      pointsEarned: number;
    }
  | { ok: false; error: "reference" | "lignes" | "montant" | "adresse" | "conflit" };

/** Une référence de commande : `CMD-` suivi de chiffres. */
const REFERENCE = /^CMD-\d{3,}$/;

/**
 * `order` arrive du navigateur : on ne le croit pas sur parole. Chaque champ
 * dont dépend une écriture comptable est vérifié ici, une fois.
 */
export async function ingestOrder(order: Order): Promise<IngestResult> {
  const reference = String(order?.reference ?? "").trim().toUpperCase();
  if (!REFERENCE.test(reference)) return { ok: false, error: "reference" };
  if (!Array.isArray(order.lines) || order.lines.length === 0) return { ok: false, error: "lignes" };

  const amounts = [
    order.estimatedTotalCents,
    order.paidCents ?? 0,
    order.balanceDueCents ?? 0,
    ...order.lines.map((line) => line.estimatedTotalCents ?? 0),
  ];
  if (amounts.some((amount) => !Number.isFinite(amount) || amount < 0)) return { ok: false, error: "montant" };

  const email = normalizeEmail(String(order.customerEmail ?? ""));
  /* Une commande sans adresse ne peut être ni rattachée à un compte, ni
   * envoyée, ni facturée. C'est le seul champ d'identité dont tout dépend. */
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { ok: false, error: "adresse" };

  const existing = readDb().orders.find((candidate) => candidate.reference === reference);
  if (existing) {
    /* Déjà ingérée : c'est un renvoi, pas une nouvelle commande. On rend son
     * état — y compris sa facture — sans rien réécrire. */
    const invoice = readDb().invoices.find((candidate) => candidate.orderRef === reference && candidate.type === "final");
    const sameOwner = normalizeEmail(existing.customerEmail) === email;
    if (!sameOwner) return { ok: false, error: "conflit" };
    const spent = readDb().loyaltyEntries.find(
      (entry) => entry.orderRef === reference && entry.points < 0 && entry.reason === "adjust",
    );
    return {
      ok: true,
      reference,
      created: false,
      invoiceNumber: invoice?.number ?? null,
      wallet: { points: Math.abs(spent?.points ?? 0), cents: Math.abs(spent?.points ?? 0) },
      pointsEarned: 0,
    };
  }

  /* ── La cagnotte, revérifiée ici ───────────────────────────────────────
   * Le tunnel a annoncé un montant (`order.walletCents`) ; le serveur ne le
   * croit pas. Il recalcule le plafond avec la même fonction et ne retient que
   * ce que le solde ET le montant à payer autorisent. Un client qui forge un
   * `walletCents` de 10 000 € n'obtient rien.
   *
   * Le compte se retrouve par l'adresse : c'est la seule clé qui relie une
   * commande déposée par un invité à un espace client. */
  const account = readDb().customers.find((candidate) => candidate.emailNormalized === email);
  const askedWallet = Math.max(0, Math.floor(Number(order.walletCents ?? 0)));
  const payable = Math.max(0, Number(order.balanceDueCents ?? 0) + Number(order.paidCents ?? 0));
  const walletUse = account && askedWallet > 0
    ? walletUseFor({ customerId: account.id, requestedCents: askedWallet, payableCents: payable })
    : null;

  const now = new Date().toISOString();
  const stored: StoredOrder = {
    ...order,
    reference,
    customerEmail: order.customerEmail,
    emailNormalized: email,
    ingestedAt: now,
  };

  mutateDb((db) => {
    db.orders.push(stored);
    db.audit.push({
      id: randomUUID(),
      at: now,
      actor: `customer:${email}`,
      action: "order.ingested",
      entity: reference,
      detail: `${order.lines.length} ligne(s) · ${(order.estimatedTotalCents / 100).toFixed(2)} € · ${order.mode}`,
    });
  });

  /* La facture : `ensureInvoice` ne l'émet qu'une fois la commande réglée, et
   * il est idempotent. L'appeler ici évite qu'une facture n'apparaisse qu'à la
   * première visite de l'écran « Factures » — un document comptable ne doit pas
   * dépendre du fait qu'on ait cliqué au bon endroit. */
  /* Le débit des points, une fois la commande rangée. Si le solde a bougé
   * entre-temps (autre onglet), `spendWallet` refuse : la commande reste
   * valable, la cagnotte n'est simplement pas imputée, et le client le verra
   * sur son solde. On ne fait jamais échouer une commande pour un programme
   * de fidélité. */
  let walletSpent = { points: 0, cents: 0 };
  if (account && walletUse && walletUse.applicableCents > 0) {
    const spent = spendWallet({ customerId: account.id, orderRef: reference, amountCents: walletUse.applicableCents });
    if (spent.ok) walletSpent = { points: spent.points, cents: walletUse.applicableCents };
  }

  /* ── Le montant retenu prime sur le montant annoncé ───────────────────
   * La commande est arrivée avec le `walletCents` calculé dans le tunnel. Si
   * le serveur n'en a retenu qu'une partie — solde réel plus bas, autre onglet
   * qui vient de le consommer, montant forgé — c'est **le serveur** qui a
   * raison, et c'est sa version qui doit être rangée. Sinon la fiche
   * commanderait « 0 € restant » pendant que la cagnotte, elle, n'a pas été
   * débitée : un écart de caisse invisible.
   *
   * Le règlement carte, lui, ne bouge pas : il a été encaissé pour de vrai.
   * Seule la part cagnotte est réécrite, et les totaux suivent. */
  /* La comparaison porte sur ce que la COMMANDE annonce, pas sur le plafond :
   * une commande qui demande 9 999 € alors que le serveur n'en retient que
   * 0,88 € doit être réécrite — c'était le défaut, la réponse disait juste et
   * la fiche gardait le montant forgé. */
  const settled: StoredOrder = walletSpent.cents === askedWallet
    ? stored
    : (() => {
        const cardCents = Math.max(0, Number(stored.paidCents ?? 0) - Math.min(askedWallet, Number(stored.paidCents ?? 0)));
        const paid = cardCents + walletSpent.cents;
        return {
          ...stored,
          walletCents: walletSpent.cents,
          paidCents: paid,
          balanceDueCents: Math.max(0, Number(stored.estimatedTotalCents ?? 0) - paid),
          deposit: stored.deposit
            ? { ...stored.deposit, balanceCents: Math.max(0, Number(stored.estimatedTotalCents ?? 0) - paid) }
            : stored.deposit,
        } as StoredOrder;
      })();

  if (settled !== stored) {
    mutateDb((db) => {
      const index = db.orders.findIndex((candidate) => candidate.reference === reference);
      if (index >= 0) db.orders[index] = settled;
    });
  }

  /* ── Les points de la commande ────────────────────────────────────────
   * Sans cette ligne, la cagnotte du client ne se rechargeait jamais : le
   * tunnel savait la dépenser, personne ne la nourrissait, et l'écran
   * « Cagnotte » n'affichait que le solde de démonstration. On crédite sur
   * l'argent RÉELLEMENT versé par carte — payer avec des points ne rapporte
   * pas de points, sinon le programme s'auto-alimente.
   *
   * `awardOrderPoints` est idempotente (une seule entrée par commande) : le
   * rejeu du dépôt ne recrédite pas. */
  let earned = 0;
  if (account) {
    const cardPaid = Math.max(0, Number(settled.paidCents ?? 0) - walletSpent.cents);
    earned = awardOrderPoints({ customerId: account.id, orderRef: reference, paidCents: cardPaid });
  }

  const invoice = await ensureInvoice(settled);
  return {
    ok: true,
    reference,
    created: true,
    invoiceNumber: invoice?.number ?? null,
    wallet: walletSpent,
    pointsEarned: earned,
  };
}

/** Les commandes ingérées pour une adresse — sert à la fusion du portail. */
export function storedOrdersForEmail(email: string): StoredOrder[] {
  const normalized = normalizeEmail(email);
  return readDb()
    .orders.filter((order) => (order.emailNormalized ?? normalizeEmail(order.customerEmail)) === normalized)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

/** La commande ingérée d'une référence, ou `null`. */
export function storedOrder(reference: string): StoredOrder | null {
  const wanted = reference.trim().toUpperCase();
  return readDb().orders.find((order) => order.reference === wanted) ?? null;
}
