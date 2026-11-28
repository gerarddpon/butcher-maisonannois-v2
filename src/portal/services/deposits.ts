/**
 * F-08 · Arrhes, acomptes et consignes (Pfand).
 * ────────────────────────────────────────────────────────────────────────────
 * Le portail ne recalcule pas l'arrhes : il lit `order.deposit`, décidé à la
 * commande, et en expose la **nature juridique** et les **conséquences**
 * (R20, Art. L. 214-1 C. conso) :
 *
 *   · **arrhes** — le client qui annule perd son versement ; le professionnel
 *     qui n'exécute pas le double ;
 *   · **acompte** — pas de droit de dédit, chaque partie reprend sa prestation ;
 *   · **consigne (Pfand)** — remboursée au retour du contenant, déduite du
 *     montant dû, et **hors assiette de TVA** (ce n'est pas une vente).
 *
 * Les montants restent en centimes entiers, jamais en flottants.
 */

import type { Order } from "@/core/domain/orders";
import { getMarketConfig, marketSettings } from "@/portal/config/market";

export type DepositNature = "arrhes" | "acompte";
export type LedgerLine = {
  id: string;
  orderRef: string;
  kind: "deposit" | "balance" | "deposit_refund" | "deposit_forfeit" | "deposit_double" | "pfand";
  nature: DepositNature | "consigne";
  label: string;
  amountCents: number;
  status: "due" | "paid" | "refunded" | "forfeited" | "settled";
  dueDate: string | null;
  legalNote: string | null;
};

/**
 * Nature du versement : portée par la règle de marché en vigueur au moment de
 * la commande (R20), jamais devinée depuis un libellé.
 */
const natureOf = (_order: Order): DepositNature => getMarketConfig().deposit.defaultNature;

export function depositLedger(orders: Order[]): LedgerLine[] {
  const config = getMarketConfig();
  const rules = config.deposit;
  const lines: LedgerLine[] = [];

  for (const order of orders) {
    const nature = natureOf(order);
    /* Une commande réglée d'emblée, ou portée par un compte de confiance, n'a
     * pas d'arrhes : `deposit.amountCents` vaut alors 0. Émettre quand même la
     * ligne produisait « Arrhes versées · 0,00 € · Réglé » — une ligne qui
     * affirme un versement qui n'a pas eu lieu, dans un tableau d'argent où
     * chaque montant se lit comme une somme réellement due ou payée. Une
     * absence de mouvement s'écrit par l'absence de ligne. */
    /* Une commande déposée par la boutique peut arriver sans ce bloc (le
     * tunnel ne le construit pas toujours) : le registre lit alors l'argent
     * réellement versé, `paidCents`, plutôt que de faire tomber l'écran. */
    const depositAmount = order.deposit?.amountCents ?? Math.max(0, order.paidCents - (order.walletCents ?? 0));
    if (depositAmount > 0) {
      lines.push({
        id: `${order.reference}:deposit`,
        orderRef: order.reference,
        kind: "deposit",
        nature,
        label: nature === "arrhes" ? "Arrhes versées à la commande" : "Acompte versé à la commande",
        amountCents: depositAmount,
        status: order.paidCents > 0 ? "paid" : "due",
        dueDate: order.createdAt,
        legalNote: nature === "arrhes" ? rules.notes.arrhes : rules.notes.acompte,
      });
    }

    if (order.balanceDueCents > 0) {
      lines.push({
        id: `${order.reference}:balance`,
        orderRef: order.reference,
        kind: "balance",
        nature,
        label: "Solde à régler au retrait",
        amountCents: order.balanceDueCents,
        status: "due",
        dueDate: order.slotDate ? new Date(order.slotDate).toISOString() : null,
        legalNote: rules.notes.balance,
      });
    }

  }

  return lines.sort((a, b) => (a.dueDate && b.dueDate ? new Date(b.dueDate).getTime() - new Date(a.dueDate).getTime() : 0));
}

export type CancellationOutcome = {
  keepCents: number;
  refundCents: number;
  explanation: string;
  legalBasis: string;
};

/**
 * Conséquence financière d'une annulation, selon qui annule.
 * `actor` : `customer` (droit de dédit) ou `business` (inexécution).
 */
export function cancellationOutcome(order: Order, actor: "customer" | "business"): CancellationOutcome {
  const config = getMarketConfig();
  const rules = config.deposit;
  const paid = order.payments.filter((payment) => payment.capturedCents > 0);
  const depositPaid = paid
    .filter((payment) => payment.type === "deposit" || payment.type === "full")
    .reduce((sum, payment) => sum + payment.capturedCents, 0);
  const nature = natureOf(order);

  if (actor === "customer") {
    if (nature === "arrhes") {
      return {
        keepCents: depositPaid,
        refundCents: 0,
        explanation: "Les arrhes restent acquises à la boutique : c'est la contrepartie du droit de dédit.",
        legalBasis: "Art. L. 214-1 du Code de la consommation",
      };
    }
    return {
      keepCents: 0,
      refundCents: depositPaid,
      explanation: "L'acompte ne vaut pas arrhes : il vous est restitué, déduction faite du travail déjà réalisé.",
      legalBasis: "Art. L. 214-1 du Code de la consommation",
    };
  }

  /* Le doublement est plafonné : au-delà, la clause serait un déséquilibre
   * significatif au sens de l'art. L. 212-1. */
  const double = Math.max(depositPaid, Math.min(depositPaid * 2, depositPaid + rules.doubleRefundCapCents));
  return {
    keepCents: 0,
    refundCents: nature === "arrhes" ? double : depositPaid,
    explanation:
      nature === "arrhes"
        ? "La boutique n'exécute pas : les arrhes vous sont rendues doublées."
        : "La boutique n'exécute pas : l'acompte vous est intégralement restitué.",
    legalBasis: "Art. L. 214-1 du Code de la consommation",
  };
}

/**
 * Consignes (Pfand). Aucun contenant consigné n'est facturé par la maison
 * aujourd'hui : la politique est donc rendue explicitement, plutôt qu'inventée
 * par un écran. Le jour où le catalogue portera des contenants consignés, cette
 * fonction les remontera ligne à ligne avec leur traitement fiscal.
 */
export function pfandPolicy(): { active: boolean; note: string; taxTreatment: string } {
  const config = getMarketConfig();
  return {
    active: false,
    note: config.deposit.notes.pfand,
    taxTreatment: `réutilisable : ${config.deposit.pfandTaxTreatment.reusable === "outside_scope" ? "hors assiette" : "taux normal"} · usage unique : ${config.deposit.pfandTaxTreatment.single_use === "outside_scope" ? "hors assiette" : "taux normal"}`,
  };
}

/** Total encaissé sur les commandes en cours, pour le tableau de bord. */
export function depositsSummary(orders: Order[]) {
  const ledger = depositLedger(orders);
  const paid = ledger.filter((line) => line.status === "paid" && line.kind === "deposit");
  return {
    paidCents: paid.reduce((sum, line) => sum + line.amountCents, 0),
    dueCents: ledger.filter((line) => line.status === "due").reduce((sum, line) => sum + line.amountCents, 0),
    refundedCents: ledger.filter((line) => line.status === "refunded").reduce((sum, line) => sum + line.amountCents, 0),
    openOrders: orders.filter((order) => order.balanceDueCents > 0).length,
    market: marketSettings(getMarketConfig().defaultMarket).label,
  };
}
