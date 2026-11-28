/**
 * Commandes de démonstration propres au portail.
 * ────────────────────────────────────────────────────────────────────────────
 * Le jeu de données de la boutique ne contient que des denrées périssables :
 * aucune ligne n'y est rétractable au sens de l'art. L. 221-28 4° C. conso. Le
 * parcours de rétractation (F-09, P0) serait donc invérifiable, alors qu'il est
 * l'un des rares chemins où le client agit **sans compte**.
 *
 * Deux commandes sont donc ajoutées **côté portail uniquement**, sans toucher
 * aux données de la vitrine :
 *
 *   · `CMD-9001` — cliente inscrite, retrait en boutique, contient une carte
 *     cadeau (accessoire, rétractable) et une pièce de boucherie (exclue) :
 *     elle permet de montrer le traitement **ligne par ligne** de la
 *     rétractation, y compris le refus motivé ;
 *   · `CMD-9002` — invité sans compte, prête à retirer : parcours G2 complet
 *     (code à six chiffres, suivi, documents, réclamation).
 *
 * En production, ces deux commandes viennent du même service de commande que
 * les autres ; rien dans les écrans ne distingue leur origine.
 */

import type { Order, OrderLine, Payment } from "@/core/domain/orders";
import { computeDeposit } from "@/core/rules/deposit-engine";
import { mockDepositVersion } from "@/mocks/data/rules";

const iso = (value: string) => new Date(value).toISOString();
/** `slotDate` est une date locale (`YYYY-MM-DD`), pas un horodatage : c'est le
 *  format que manipule la boutique pour composer un créneau. */
const isoDate = (value: string) => new Date(value).toISOString().slice(0, 10);

const daysAgo = (days: number, hour = 10) => {
  const date = new Date();
  date.setDate(date.getDate() - days);
  date.setHours(hour, 0, 0, 0);
  return date.toISOString();
};

const giftCard: OrderLine = {
  id: "ol-gc-1",
  productId: "p-carte-cadeau-50",
  slug: "accessoires/carte-cadeau-50",
  name: "Carte cadeau Maison Annois — 50 €",
  /* Pas de photo : une carte cadeau n'est pas un produit photographié. Le
   * fichier annoncé ici n'a jamais existé sur le disque — chaque affichage
   * déclenchait un 400 dans la console. On déclare l'absence plutôt que de
   * pointer vers le vide : `ProductThumb` dessine alors un médaillon, et le
   * service renvoie `null` (voir `lineImage`). */
  image: "",
  saleMode: "piece",
  quantity: 1,
  pricePerKgCents: 0,
  estimatedGrams: null,
  realGrams: null,
  estimatedTotalCents: 5000,
  finalTotalCents: 5000,
  varianceCents: 0,
  variancePercent: 0,
  depositClass: "standard",
  options: [],
  lineDepositCents: 0,
  priceLockedAt: daysAgo(9),
};

const coteDeBoeuf: OrderLine = {
  id: "ol-gc-2",
  productId: "p-cote-de-boeuf-maturee-28-jours",
  slug: "cote-de-boeuf-maturee-28-jours",
  name: "Côte de bœuf maturée 28 jours",
  image: "/images/produits/cote-de-boeuf.jpg",
  saleMode: "weight",
  quantity: 1,
  pricePerKgCents: 3900,
  estimatedGrams: 1200,
  realGrams: 1240,
  estimatedTotalCents: 4680,
  finalTotalCents: 4836,
  varianceCents: 156,
  variancePercent: 3.3,
  depositClass: "standard",
  options: [{ optionId: "preparation", valueId: "parée", label: "Parée main" }],
  note: "Cuisson saignante",
  weighedBy: "Antoine Roux",
  weighedAt: daysAgo(9, 7),
  lineDepositCents: 0,
  priceLockedAt: daysAgo(9),
};

const poulet: OrderLine = {
  id: "ol-inv-1",
  productId: "p-poulet-fermier-label-rouge",
  slug: "poulet-fermier-label-rouge",
  name: "Poulet fermier Label Rouge",
  image: "/images/produits/poulet-fermier.jpg",
  saleMode: "weight",
  quantity: 1,
  pricePerKgCents: 1290,
  estimatedGrams: 1800,
  realGrams: 1840,
  estimatedTotalCents: 2322,
  finalTotalCents: 2374,
  varianceCents: 52,
  variancePercent: 2.2,
  depositClass: "standard",
  options: [],
  weighedBy: "Antoine Roux",
  weighedAt: daysAgo(1, 7),
  lineDepositCents: 0,
  priceLockedAt: daysAgo(2),
};

/* ── Commande livrée (F-20, F-21) ─────────────────────────────────────────
 * Sans commande **livrée**, deux exigences resteraient invérifiables : le
 * relevé de température adossé au bordereau de remise (F-20) et l'avis
 * subordonné à un achat vérifié (F-21). Cette commande est donc une livraison
 * close, avec trois lignes pesées et remises.
 */

const rotiDeVeau: OrderLine = {
  id: "ol-liv-1",
  productId: "p-roti-de-veau-fermier",
  slug: "roti-de-veau-fermier",
  name: "Rôti de veau fermier",
  image: "/images/produits/roti-veau.jpg",
  saleMode: "weight",
  quantity: 1,
  pricePerKgCents: 2450,
  estimatedGrams: 1200,
  realGrams: 1180,
  estimatedTotalCents: 2940,
  finalTotalCents: 2891,
  varianceCents: -49,
  variancePercent: -1.7,
  depositClass: "standard",
  options: [{ optionId: "preparation", valueId: "ficellee", label: "Ficelée" }],
  note: "Ficelée serrée, pour une cuisson de 1 h 15.",
  weighedBy: "Antoine Roux",
  weighedAt: daysAgo(6, 7),
  lineDepositCents: 0,
  priceLockedAt: daysAgo(8),
};

const merguez: OrderLine = {
  id: "ol-liv-2",
  productId: "p-merguez-maison",
  slug: "merguez-maison",
  name: "Merguez maison",
  image: "/images/produits/merguez.jpg",
  saleMode: "weight",
  quantity: 2,
  pricePerKgCents: 1390,
  estimatedGrams: 800,
  realGrams: 812,
  estimatedTotalCents: 1112,
  finalTotalCents: 2257,
  varianceCents: 17,
  variancePercent: 0.8,
  depositClass: "standard",
  options: [],
  weighedBy: "Antoine Roux",
  weighedAt: daysAgo(6, 7),
  lineDepositCents: 0,
  priceLockedAt: daysAgo(8),
};

const magret: OrderLine = {
  id: "ol-liv-3",
  productId: "p-magret-canard",
  slug: "magret-canard-sud-ouest",
  name: "Magret de canard du Sud-Ouest",
  image: "/images/produits/magret.jpg",
  saleMode: "weight",
  quantity: 1,
  pricePerKgCents: 2890,
  estimatedGrams: 400,
  realGrams: 412,
  estimatedTotalCents: 1156,
  finalTotalCents: 1191,
  varianceCents: 35,
  variancePercent: 3,
  depositClass: "standard",
  options: [],
  weighedBy: "Antoine Roux",
  weighedAt: daysAgo(6, 7),
  lineDepositCents: 0,
  priceLockedAt: daysAgo(8),
};

const buildOrder = (input: {
  reference: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  status: Order["status"];
  mode: Order["mode"];
  storeId: string;
  storeName: string;
  slotLabel: string;
  slotDate: string;
  slotStartTime: string;
  lines: OrderLine[];
  createdAt: string;
  collectedAt?: string;
  readyAt?: string;
  timeline: Order["timeline"];
}): Order => {
  const total = input.lines.reduce((sum, line) => sum + (line.finalTotalCents ?? line.estimatedTotalCents), 0);
  const deposit = computeDeposit(
    {
      mode: input.mode,
      storeId: input.storeId,
      cartTotalCents: total,
      tier: "trusted",
      slotDate: input.slotDate,
      lines: input.lines.map((line) => ({
        ...line,
        estimatedGrams: line.estimatedGrams ?? 0,
        leadTimeHours: 0,
        badges: [],
      })),
      now: new Date(input.createdAt),
    },
    mockDepositVersion,
  );

  const depositPayment: Payment = {
    id: `pay-${input.reference}-dep`,
    orderId: input.reference,
    type: "deposit",
    status: "captured",
    amountCents: deposit.amountCents,
    capturedCents: deposit.amountCents,
    refundedCents: 0,
    method: "card",
    provider: "stripe",
    providerRef: `pi_${input.reference.toLowerCase()}`,
    createdAt: input.createdAt,
  };

  const balancePayment: Payment | null =
    deposit.balanceCents > 0 && (input.status === "collected" || input.status === "closed")
      ? {
          id: `pay-${input.reference}-bal`,
          orderId: input.reference,
          type: "balance",
          status: "captured",
          amountCents: deposit.balanceCents,
          capturedCents: deposit.balanceCents,
          refundedCents: 0,
          method: "card",
          provider: "stripe",
          createdAt: input.collectedAt ?? input.createdAt,
        }
      : null;

  const payments = balancePayment ? [depositPayment, balancePayment] : [depositPayment];

  return {
    id: `ord-${input.reference.toLowerCase()}`,
    reference: input.reference,
    customerId: `cust-${input.customerEmail.split("@")[0]}`,
    customerName: input.customerName,
    customerEmail: input.customerEmail,
    customerPhone: input.customerPhone,
    channel: "web",
    status: input.status,
    mode: input.mode,
    storeId: input.storeId,
    storeName: input.storeName,
    slotId: `slot-${input.reference}`,
    slotLabel: input.slotLabel,
    slotDate: input.slotDate,
    slotStartTime: input.slotStartTime,
    lines: input.lines,
    estimatedTotalCents: input.lines.reduce((sum, line) => sum + line.estimatedTotalCents, 0),
    finalTotalCents: total,
    deposit,
    payments,
    paidCents: payments.reduce((sum, payment) => sum + payment.capturedCents, 0),
    balanceDueCents: Math.max(0, total - payments.reduce((sum, payment) => sum + payment.capturedCents, 0)),
    createdAt: input.createdAt,
    updatedAt: input.collectedAt ?? input.createdAt,
    preparationDueAt: input.slotDate,
    weighingCompletedAt: input.lines.every((line) => line.realGrams !== null) ? daysAgo(3, 7) : undefined,
    readyAt: input.readyAt,
    collectedAt: input.collectedAt,
    timeline: input.timeline,
    ruleVersionId: mockDepositVersion.id,
    securityToken: `AN-${input.reference.replace("CMD-", "")}`,
    qrPayload: `maison-annois://order/${input.reference}`,
    notes: undefined,
    riskFlags: [],
  };
};

export const portalDemoOrders: Order[] = [
  buildOrder({
    reference: "CMD-9001",
    customerName: "Marie Lefèvre",
    customerEmail: "marie.lefevre@mail.fr",
    customerPhone: "06 12 34 56 78",
    status: "collected",
    mode: "pickup",
    storeId: "store-sannois",
    storeName: "Maison Annois — Sannois",
    slotLabel: "Retrait — 9 h 30 à 10 h",
    slotDate: isoDate(daysAgo(3, 9)),
    slotStartTime: "09:30",
    lines: [giftCard, coteDeBoeuf],
    createdAt: daysAgo(9),
    collectedAt: daysAgo(3, 9),
    readyAt: daysAgo(3, 8),
    timeline: [
      {
        id: "tl-9001-1",
        orderId: "CMD-9001",
        status: "paid_deposit",
        at: daysAgo(9),
        authorName: "Système",
        channel: "system",
        message: "Arrhes encaissées, commande transmise à l'atelier.",
      },
      {
        id: "tl-9001-2",
        orderId: "CMD-9001",
        status: "weighed",
        at: daysAgo(3, 7),
        authorName: "Antoine Roux",
        channel: "staff",
        message: "Pièce pesée : 1,240 kg, écart +156 g signalé au client.",
      },
      {
        id: "tl-9001-3",
        orderId: "CMD-9001",
        status: "ready",
        at: daysAgo(3, 8),
        authorName: "Boutique de Sannois",
        channel: "staff",
        message: "Commande prête, conservée en chambre froide.",
      },
      {
        id: "tl-9001-4",
        orderId: "CMD-9001",
        status: "collected",
        at: daysAgo(3, 9),
        authorName: "Boutique de Sannois",
        channel: "staff",
        message: "Retrait en boutique, solde réglé sur place.",
      },
    ],
  }),

  buildOrder({
    reference: "CMD-9002",
    customerName: "Thomas Girard",
    customerEmail: "thomas.girard@mail.fr",
    customerPhone: "06 98 76 54 32",
    status: "ready",
    mode: "pickup",
    storeId: "store-franconville",
    storeName: "Maison Annois — Franconville",
    slotLabel: "Retrait — 17 h à 17 h 30",
    slotDate: isoDate(daysAgo(0, 17)),
    slotStartTime: "17:00",
    lines: [poulet],
    createdAt: daysAgo(2),
    readyAt: daysAgo(0, 8),
    timeline: [
      {
        id: "tl-9002-1",
        orderId: "CMD-9002",
        status: "paid_deposit",
        at: daysAgo(2),
        authorName: "Système",
        channel: "system",
        message: "Arrhes encaissées. Aucune création de compte : commande invité.",
      },
      {
        id: "tl-9002-2",
        orderId: "CMD-9002",
        status: "ready",
        at: daysAgo(0, 8),
        authorName: "Boutique de Franconville",
        channel: "staff",
        message: "Commande prête, pesée à 1,840 kg.",
      },
    ],
  }),
  buildOrder({
    reference: "CMD-9003",
    customerName: "Marie Lefèvre",
    customerEmail: "marie.lefevre@mail.fr",
    customerPhone: "06 12 34 56 78",
    status: "closed",
    mode: "delivery",
    storeId: "store-sannois",
    storeName: "Maison Annois — Sannois",
    slotLabel: "Livraison — 14 h à 16 h",
    slotDate: isoDate(daysAgo(6, 14)),
    slotStartTime: "14:00",
    lines: [rotiDeVeau, merguez, magret],
    createdAt: daysAgo(8),
    collectedAt: daysAgo(6, 15),
    readyAt: daysAgo(6, 9),
    timeline: [
      {
        id: "tl-9003-1",
        orderId: "CMD-9003",
        status: "paid_deposit",
        at: daysAgo(8),
        authorName: "Système",
        channel: "system",
        message: "Arrhes encaissées, commande transmise à l'atelier.",
      },
      {
        id: "tl-9003-2",
        orderId: "CMD-9003",
        status: "weighed",
        at: daysAgo(6, 7),
        authorName: "Antoine Roux",
        channel: "staff",
        message: "Trois lignes pesées, écarts dans la tolérance de 5 %.",
      },
      {
        id: "tl-9003-3",
        orderId: "CMD-9003",
        status: "shipped",
        at: daysAgo(6, 13),
        authorName: "Tournée Sannois",
        channel: "system",
        message: "Colis pris en charge, relevé de température à 3,4 °C au départ.",
      },
      {
        id: "tl-9003-4",
        orderId: "CMD-9003",
        status: "collected",
        at: daysAgo(6, 15),
        authorName: "Tournée Sannois",
        channel: "system",
        message: "Remise en main propre, signature relevée, photo du colis conservée 30 jours.",
      },
    ],
  }),
];
