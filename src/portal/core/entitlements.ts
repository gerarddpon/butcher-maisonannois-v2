/**
 * F-02 / F-05 / F-09 / F-15 · Service d'habilitation.
 * ────────────────────────────────────────────────────────────────────────────
 * **Un seul endroit** décide de ce qu'un client peut faire sur une commande
 * (spec F-02 : « a single entitlement service decides which actions are
 * available per order and customer »). Les écrans n'inventent rien : ils lisent
 * le résultat et affichent, pour chaque action indisponible, la **raison** et
 * **l'étape suivante** — jamais un bouton grisé sans explication.
 *
 * Rien ici n'écrit : ce module est pur, donc testable sans base ni serveur.
 */

import type { Order } from "@/core/domain/orders";
import { cutoffFor, getMarketConfig, type MarketConfig } from "@/portal/config/market";
import { categorySlugOf } from "@/portal/data/catalogue";
import { DAY_MS, handoverDate, projectStatus, slotEnd, withdrawalEligibility } from "./status";

export type EntitlementKey =
  | "change_fulfilment"
  | "cancel"
  | "withdraw"
  | "claim"
  | "reorder"
  | "pay_balance"
  | "documents";

export type Entitlement = {
  key: EntitlementKey;
  label: string;
  available: boolean;
  /** Pourquoi ce n'est pas disponible — affiché tel quel au client. */
  reason?: string;
  /** Ce qu'il faut faire à la place. */
  nextStep?: string;
  /** Échéance associée, si elle existe. */
  deadline?: Date;
};

export type OrderEntitlements = {
  status: ReturnType<typeof projectStatus>;
  /** Heures de coupure applicables (la plus longue des lignes). */
  cutoffHours: number;
  cutoffAt?: Date;
  withdrawalAt?: Date;
  claimQualityAt?: Date;
  /** Fin de la garantie légale de conformité — 2 ans à compter de la remise
   *  (art. L. 217-12 C. conso.), jamais raccourcie par le délai qualité. */
  conformityWarrantyAt?: Date;
  conformityWarrantyDays: number;
  items: Record<EntitlementKey, Entitlement>;
};

const MAX_DEPOSIT = getMarketConfig().deposit.maxDepositPercent;

export function orderEntitlements(order: Order, now: Date = new Date(), config: MarketConfig = getMarketConfig()): OrderEntitlements {
  const status = projectStatus(order);
  const end = slotEnd(order);
  const hours = Math.max(...order.lines.map((line) => cutoffFor(order.storeId, categorySlugOf(line.slug), config)), 1);
  const cutoffAt = new Date(end.getTime() - hours * 3_600_000);
  const handover = handoverDate(order);

  const settled = ["collected", "delivered", "partially_refunded", "refunded"].includes(status);
  const live = ["received", "payment_authorised", "payment_captured", "confirmed", "in_preparation", "weighed", "ready_for_collection", "pay_at_store_pending", "dispatched", "out_for_delivery", "on_hold"].includes(
    status,
  );
  const beforeCutoff = now < cutoffAt;

  /* ── Rétractation (R1–R3) ─────────────────────────────────────────────── */
  const eligibility = withdrawalEligibility(order);
  const market = config.markets[config.defaultMarket];
  const alreadyWithdrawn = Boolean(order.notes?.includes("[rétractation]"));
  const withdrawalAt = handover ? new Date(handover.getTime() + market.withdrawalDays * DAY_MS) : undefined;
  const withdrawalOpen = Boolean(handover && withdrawalAt && now <= withdrawalAt && eligibility.anyEligible && !alreadyWithdrawn);

  /* ── Réclamation (F-11b) ──────────────────────────────────────────────── */
  // La garantie légale de conformité court deux ans (L. 217-12) : la
  // réclamation reste donc OUVERTE au-delà du délai qualité, qui est une
  // fenêtre plus courte réservée aux défauts de fraîcheur.
  const qualityDays = Math.max(
    ...order.lines.map((line) => config.categoryRules[categorySlugOf(line.slug)]?.qualityClaimDays ?? 7),
  );
  const claimQualityAt = handover ? new Date(handover.getTime() + qualityDays * DAY_MS) : undefined;
  const warrantyAt = handover ? new Date(handover.getTime() + 2 * 365 * DAY_MS) : undefined;

  const items: Record<EntitlementKey, Entitlement> = {
    change_fulfilment: {
      key: "change_fulfilment",
      label: "Changer le retrait ou la livraison",
      available: live && beforeCutoff,
      deadline: cutoffAt,
      reason: !live
        ? "La commande n'est plus modifiable."
        : beforeCutoff
          ? undefined
          : `Le délai de modification est passé (coupure ${hours} h avant le créneau).`,
      nextStep: live && !beforeCutoff ? "Appelez la boutique : nous modifions encore si la préparation n'a pas commencé." : undefined,
    },
    cancel: {
      key: "cancel",
      label: "Annuler la commande",
      available: live && beforeCutoff,
      deadline: cutoffAt,
      reason: !live
        ? "La commande est déjà remise ou annulée."
        : beforeCutoff
          ? undefined
          : "Le délai d'annulation libre est passé.",
      nextStep: live && !beforeCutoff ? "Contactez la boutique : l'annulation suit la politique publiée (arrhes retenues)." : undefined,
    },
    withdraw: {
      key: "withdraw",
      label: "Me rétracter",
      available: withdrawalOpen,
      deadline: withdrawalAt,
      reason: alreadyWithdrawn
        ? "Une rétractation a déjà été enregistrée pour cette commande."
        : !eligibility.anyEligible
          ? (eligibility.lines[0]?.reason ?? "Aucune ligne de cette commande n'ouvre droit à rétractation.")
          : !handover
            ? "La rétractation court à partir de la remise de la commande."
            : withdrawalAt && now > withdrawalAt
              ? `Le délai de ${market.withdrawalDays} jours est écoulé.`
              : undefined,
      nextStep: !eligibility.anyEligible ? "La garantie de conformité de deux ans reste ouverte : ouvrez une réclamation." : undefined,
    },
    claim: {
      key: "claim",
      label: "Signaler un problème",
      available: settled || status === "not_collected",
      deadline: warrantyAt,
      reason: !(settled || status === "not_collected")
        ? /* Une commande annulée ne sera jamais remise : lui appliquer la
             règle de la remise promettait une réclamation qui ne pouvait
             pas s'ouvrir. Le motif dit donc ce qui est vrai — l'annulation a
             fermé ce chemin, et le seul recours est le comptoir. */
          status === "cancelled"
          ? "Cette commande est annulée : une réclamation ne peut plus s'y rattacher. Le comptoir reste joignable pendant les horaires d'ouverture."
          : "La réclamation s'ouvre à la remise de la commande."
        : warrantyAt && now > warrantyAt
          ? "La garantie légale de conformité de deux ans est échue."
          : undefined,
      nextStep: undefined,
    },
    reorder: {
      key: "reorder",
      label: "Recommander",
      available: settled,
      reason: settled ? undefined : "Disponible une fois la commande remise.",
    },
    pay_balance: {
      key: "pay_balance",
      label: "Régler le solde",
      available: order.balanceDueCents > 0 && live,
      reason: order.balanceDueCents > 0 ? undefined : "Cette commande est intégralement réglée.",
      nextStep: order.balanceDueCents > 0 ? "Le solde se règle au retrait, à la pesée définitive." : undefined,
    },
    documents: {
      key: "documents",
      label: "Facture et documents",
      available: settled,
      reason: settled ? undefined : "La facture est émise à la remise de la commande.",
    },
  };

  return {
    status,
    cutoffHours: hours,
    cutoffAt,
    withdrawalAt,
    claimQualityAt,
    conformityWarrantyAt: warrantyAt,
    conformityWarrantyDays: 2 * 365,
    items,
  };
}

/** Acompte maximal admissible — utilisé par le formulaire de commande. */
export const maxDepositPercent = MAX_DEPOSIT;
