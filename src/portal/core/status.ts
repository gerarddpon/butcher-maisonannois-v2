/**
 * F-01 · Modèle de statut à branches — un seul modèle pour les deux modes.
 * ────────────────────────────────────────────────────────────────────────────
 * Le socle est commun : reçu → paiement autorisé → paiement encaissé → confirmé
 * → en préparation → pesé. Puis la branche dépend du mode de réception :
 *
 *   Retrait  : prêt à retirer → retiré        (à-côtés : non retiré, expiré)
 *   Livraison: expédié → en cours de livraison → livré
 *                                             (à-côtés : en attente, annulé,
 *                                              échec de paiement, à régler en
 *                                              boutique, remboursé en partie,
 *                                              remboursé)
 *
 * Le statut stocké par la boutique (`OrderStatus` du domaine existant) n'est PAS
 * réécrit : on le projette. Le portail est une lecture, pas une seconde vérité
 * (spec H4, §8.1). C'est aussi ce qui permet au modèle à branches d'exister sans
 * toucher au service de commande.
 *
 * ── TOK-02 · LA RÈGLE DE ZONAGE ───────────────────────────────────────────
 * **Une couleur, un sens.** Sur tout le portail, un ton ne sert qu'à une chose,
 * et une chose n'emploie qu'un ton. C'est ce qui permet de lire un écran sans
 * lire les libellés : l'œil repère le rouge avant les mots.
 *
 *   ton          sens UNIQUE                                  interdit
 *   ─────────    ──────────────────────────────────────────   ─────────────────────────
 *   danger       une action est requise du client, maintenant   signaler une info « grave »
 *   warning      une échéance approche ou une somme est due     un simple retard cosmétique
 *   success      c'est terminé, et bien                          « étape en cours, tout va bien »
 *   info         le parcours avance, rien à faire                célébrer quoi que ce soit
 *   brass        le comptoir a la main : préparation, pesée,     un état final
 *                expédition, mise en route
 *   slate        terminé sans suite : annulé, expiré             une erreur
 *   outline      neutre, sans signification d'état               attirer l'attention
 *
 * Le **bordeaux** (la couleur d'action de la maison) n'apparaît dans **aucun**
 * statut : il est réservé aux boutons et aux liens. Confondre « ceci est un état »
 * et « ceci est actionnable » est la façon la plus rapide de rendre les deux
 * illisibles. Vérifié sur `/account/orders` : six statuts simultanés, aucun
 * bordeaux.
 *
 * Deux règles d'application, qui comptent autant que le tableau :
 *
 *   ① **Jamais la couleur seule** (WCAG 1.4.1). Chaque ton s'accompagne toujours
 *      de son libellé dans la pastille ; une pastille muette n'existe pas.
 *   ② **Jamais la couleur comme hiérarchie.** Si deux éléments d'une même liste
 *      portent deux tons alors qu'ils ont la même importance, la couleur ment.
 *      Le poids relatif se dit par la graisse et la position, pas par le ton.
 *
 * Ce qui a été refusé, et pourquoi : le rapport d'origine proposait d'ajouter un
 * second rouge (`#c0392b`) pour signifier « vous êtes ici » dans la navigation.
 * Le rôle est déjà rempli **sans couleur** — filet bordeaux, graisse, et
 * `aria-current="page"` qui le dit aux lecteurs d'écran et à l'impression noir
 * et blanc. Un second rouge aurait affaibli le premier sans rien ajouter.
 */

import type { Order, OrderStatus } from "@/core/domain/orders";
import { categoryRule } from "@/portal/config/market";
import { categorySlugOf } from "@/portal/data/catalogue";

export type PortalStatus =
  | "received"
  | "payment_authorised"
  | "payment_captured"
  | "confirmed"
  | "in_preparation"
  | "weighed"
  | "ready_for_collection"
  | "collected"
  | "dispatched"
  | "out_for_delivery"
  | "delivered"
  | "on_hold"
  | "cancelled"
  | "payment_failed"
  | "pay_at_store_pending"
  | "not_collected"
  | "expired"
  | "partially_refunded"
  | "refunded";

export type PortalStatusInfo = {
  status: PortalStatus;
  label: string;
  /** Phrase courte affichée sous le statut — ce qui se passe, côté client. */
  hint: string;
  tone: "brass" | "bordeaux" | "success" | "warning" | "danger" | "info" | "slate" | "outline";
  /** Le parcours est terminé : plus d'action attendue du client. */
  terminal: boolean;
};

const LABELS: Record<PortalStatus, Omit<PortalStatusInfo, "status">> = {
  received: {
    label: "Commande reçue",
    hint: "Nous avons votre commande. Elle attend la validation du paiement.",
    tone: "info",
    terminal: false,
  },
  payment_authorised: {
    label: "Paiement autorisé",
    hint: "Votre banque a autorisé le montant. Nous encaissons à l'expédition.",
    tone: "info",
    terminal: false,
  },
  payment_captured: {
    label: "Paiement encaissé",
    hint: "L'acompte est encaissé. La commande part en préparation.",
    tone: "info",
    terminal: false,
  },
  confirmed: {
    label: "Confirmée",
    hint: "La commande est enregistrée pour votre créneau.",
    tone: "info",
    terminal: false,
  },
  in_preparation: {
    label: "En préparation",
    hint: "Nos bouchers préparent votre commande.",
    tone: "brass",
    terminal: false,
  },
  weighed: {
    label: "Pesée",
    hint: "La commande est pesée : le montant final est arrêté.",
    tone: "brass",
    terminal: false,
  },
  ready_for_collection: {
    label: "Prête à retirer",
    hint: "Votre commande vous attend au comptoir Click & Collect.",
    tone: "success",
    terminal: false,
  },
  collected: {
    label: "Retirée",
    hint: "Commande remise en boutique. Merci de votre confiance.",
    tone: "success",
    terminal: true,
  },
  dispatched: {
    label: "Expédiée",
    hint: "Votre colis a quitté la boutique en froid contrôlé.",
    tone: "brass",
    terminal: false,
  },
  out_for_delivery: {
    label: "En cours de livraison",
    hint: "Le livreur est en route vers votre adresse.",
    tone: "brass",
    terminal: false,
  },
  delivered: {
    label: "Livrée",
    hint: "Commande livrée. Le relevé de température à la remise est disponible.",
    tone: "success",
    terminal: true,
  },
  on_hold: {
    label: "En attente",
    hint: "Un point bloque la préparation : la boutique vous contacte.",
    tone: "warning",
    terminal: false,
  },
  cancelled: {
    label: "Annulée",
    hint: "La commande est annulée. Les sommes encaissées sont remboursées selon les conditions publiées.",
    tone: "slate",
    terminal: true,
  },
  payment_failed: {
    label: "Paiement refusé",
    hint: "Le paiement n'a pas abouti. Aucune somme n'a été prélevée.",
    tone: "danger",
    terminal: false,
  },
  pay_at_store_pending: {
    label: "À régler en boutique",
    hint: "Aucun paiement en ligne pour cette commande : le règlement se fait au retrait.",
    tone: "warning",
    terminal: false,
  },
  not_collected: {
    label: "Non retirée",
    hint: "Le créneau est passé sans retrait. La boutique applique la politique publiée.",
    tone: "warning",
    terminal: true,
  },
  expired: {
    label: "Expirée",
    hint: "Le créneau de retrait est dépassé.",
    tone: "slate",
    terminal: true,
  },
  partially_refunded: {
    label: "Remboursée en partie",
    hint: "Un remboursement partiel a été effectué sur le moyen de paiement d'origine.",
    tone: "info",
    terminal: true,
  },
  refunded: {
    label: "Remboursée",
    hint: "La commande est intégralement remboursée sur le moyen de paiement d'origine.",
    tone: "info",
    terminal: true,
  },
};

/** Projette le statut de commande de la boutique vers le statut portail. */
export function projectStatus(order: Order): PortalStatus {
  const refunded = order.payments.filter((payment) => payment.status === "refunded").reduce((sum, p) => sum + p.refundedCents, 0);
  const partially = order.payments.some((payment) => payment.status === "partially_refunded");

  if (order.status === "cancelled") return refunded > 0 && refunded >= order.paidCents ? "refunded" : "cancelled";
  if (partially) return "partially_refunded";
  if (order.payments.some((payment) => payment.status === "failed") && order.paidCents === 0) return "payment_failed";

  switch (order.status) {
    case "draft":
    case "pending_payment":
      return order.deposit.amountCents === 0 && order.paidCents === 0 ? "pay_at_store_pending" : "received";
    case "paid_deposit":
      return order.payments.some((payment) => payment.status === "authorized") ? "payment_authorised" : "payment_captured";
    case "confirmed":
      return "confirmed";
    case "in_preparation":
      return "in_preparation";
    case "weighed":
      return order.mode === "pickup" ? "weighed" : "weighed";
    case "ready":
      return order.mode === "pickup" ? "ready_for_collection" : "weighed";
    case "shipped":
      return "out_for_delivery";
    case "collected":
      return "collected";
    case "closed":
      return order.mode === "pickup" ? "collected" : "delivered";
    case "no_show":
      return "not_collected";
    default:
      return "received";
  }
}

export function statusInfo(status: PortalStatus): PortalStatusInfo {
  return { status, ...LABELS[status] };
}

export function orderStatusInfo(order: Order): PortalStatusInfo {
  return statusInfo(projectStatus(order));
}

/* ── Frise du parcours ───────────────────────────────────────────────────── */

export type TimelineStepState = "done" | "current" | "todo" | "skipped";

export type TimelineStep = {
  key: string;
  label: string;
  state: TimelineStepState;
  /** Horodatage réel quand il existe — jamais une date inventée. */
  at?: string;
  detail?: string;
};

const SOCLE: { key: string; label: string }[] = [
  { key: "received", label: "Reçue" },
  { key: "payment_captured", label: "Paiement" },
  { key: "confirmed", label: "Confirmée" },
  { key: "in_preparation", label: "En préparation" },
  { key: "weighed", label: "Pesée" },
];

/**
 * Frise commune + branche. Les horodatages viennent de la commande
 * (`timeline`, `readyAt`, `collectedAt`) ou des événements du portail : on
 * n'affiche jamais une étape datée que le système n'a pas enregistrée.
 */
export function timelineFor(order: Order, extra: { withdrawnAt?: string; claimAt?: string } = {}): TimelineStep[] {
  const status = projectStatus(order);
  const rank: Record<string, number> = {
    received: 0,
    payment_authorised: 1,
    payment_captured: 1,
    pay_at_store_pending: 1,
    confirmed: 2,
    in_preparation: 3,
    weighed: 4,
    ready_for_collection: 5,
    collected: 6,
    dispatched: 5,
    out_for_delivery: 6,
    delivered: 7,
  };
  const branch =
    order.mode === "pickup"
      ? [
          { key: "ready_for_collection", label: "Prête à retirer" },
          { key: "collected", label: "Retirée" },
        ]
      : [
          { key: "dispatched", label: "Expédiée" },
          { key: "out_for_delivery", label: "En livraison" },
          { key: "delivered", label: "Livrée" },
        ];

  const steps = [...SOCLE, ...branch];
  const current = rank[status] ?? 0;
  const dead = ["cancelled", "refunded", "partially_refunded", "not_collected", "expired", "payment_failed"].includes(status);

  return steps.map((step, index) => {
    const state: TimelineStepState = dead
      ? index <= current
        ? "done"
        : "skipped"
      : index < current
        ? "done"
        : index === current
          ? "current"
          : "todo";

    let at: string | undefined;
    if (step.key === "received") at = order.createdAt;
    if (step.key === "payment_captured") at = order.payments.find((payment) => payment.capturedCents > 0)?.createdAt;
    if (step.key === "weighed") at = order.weighingCompletedAt;
    if (step.key === "ready_for_collection") at = order.readyAt;
    if (step.key === "collected") at = order.collectedAt;
    if (step.key === "dispatched") at = order.timeline.find((event) => event.status === "shipped")?.at;
    if (step.key === "delivered") at = order.mode === "delivery" ? order.timeline.find((event) => event.status === "closed")?.at : undefined;

    let detail: string | undefined;
    if (step.key === "ready_for_collection") detail = `${order.slotLabel}`;
    if (step.key === "collected" && status === "not_collected") detail = "Créneau passé sans retrait";
    if (step.key === "withdrawn" && extra.withdrawnAt) at = extra.withdrawnAt;
    return { ...step, state, at, detail };
  });
}

/* ── Échéances ───────────────────────────────────────────────────────────── */

export const DAY_MS = 86_400_000;

/** Date et heure de fin de créneau (retrait ou livraison), en ISO. */
export function slotEnd(order: Order): Date {
  return new Date(`${order.slotDate}T${order.slotStartTime}:00`);
}

/** Échéance « à retirer avant » : fin de créneau + tolérance de la boutique. */
export function collectByDeadline(order: Order, graceHours = 24): Date {
  return new Date(slotEnd(order).getTime() + graceHours * 3_600_000);
}

/** Date de remise : retrait ou livraison, selon le mode. */
export function handoverDate(order: Order): Date | null {
  if (order.collectedAt) return new Date(order.collectedAt);
  if (order.mode === "delivery") {
    const delivered = order.timeline.find((event) => event.status === "closed");
    if (delivered) return new Date(delivered.at);
  }
  return null;
}

/**
 * Éligibilité à la rétractation, **ligne par ligne** (R2).
 * La viande fraîche est exclue ; chaque exclusion porte son motif légal.
 */
export function withdrawalEligibility(order: Order) {
  const lines = order.lines.map((line) => {
    const rule = categoryRule(categorySlugOf(line.slug));
    return {
      lineId: line.id,
      name: line.name,
      eligible: rule.withdrawable,
      reason: rule.withdrawable ? null : (rule.withdrawalExclusionReason ?? "Bien exclu du droit de rétractation."),
    };
  });
  const eligibleCount = lines.filter((line) => line.eligible).length;
  const handover = handoverDate(order);
  const config = categoryRule("accessoires");
  return {
    lines,
    eligibleCount,
    /** Au moins une ligne peut être rétractée. */
    anyEligible: eligibleCount > 0,
    /** La remise est nécessaire : le délai court à partir d'elle (Art. 9(2)(b)). */
    handoverAt: handover,
    windowDays: config.withdrawable ? 14 : 14,
  };
}
