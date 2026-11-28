/**
 * « Vérification avant clôture » — la capture 9.2.
 *
 * Le geste dangereux d'un compte n'est pas la suppression : c'est de la
 * déclencher sans savoir ce qu'on laisse derrière soi. Une commande en cours,
 * des avoirs non consommés, une cagnotte oubliée ne se récupèrent pas après
 * coup — ils sont perdus, ou bloqués jusqu'à réclamation.
 *
 * Cette fonction ne décide rien et ne supprime rien : elle **inventorie**, avec
 * des chiffres réels. C'est ce qui distingue un avertissement d'une case à
 * cocher : on ne demande pas « êtes-vous sûr ? », on répond « voici ce qui
 * reste ». Le service de suppression, lui, garde ses propres règles.
 */
import type { Order } from "@/core/domain/orders";
import type { PortalCustomer } from "@/portal/data/store";
import { readDb } from "@/portal/data/store";
import { ordersForEmail } from "./orders";
import { vouchersFor } from "./wallet";

export type ClosureLine = {
  id: string;
  /** Une phrase, avec le chiffre dedans : « 2 commandes en cours ». */
  label: string;
  /** Le détail qui rend le chiffre vérifiable : « CMD-2483, retrait le 31 oct. ». */
  hint: string | null;
  /** `true` : l'élément sera perdu. `false` : il sera transféré ou remboursé. */
  lost: boolean;
};

export type ClosureCheck = {
  lines: ClosureLine[];
  /** Vrai dès qu'une ligne sera PERDUE : la confirmation doit être explicite. */
  hasLoss: boolean;
  /** Ce qu'il faut utiliser avant de fermer, s'il y a quelque chose à utiliser. */
  pendingValueCents: number;
  orders: Order[];
};

const euros = (cents: number): string => (cents / 100).toFixed(2).replace(".", ",") + " €";

export async function closureCheck(customer: PortalCustomer): Promise<ClosureCheck> {
  /* Les commandes non clôturées : ni remises, ni annulées. */
  const orders = (await ordersForEmail(customer.email)).filter(
    (order: Order) => !["collected", "closed", "cancelled"].includes(order.status),
  );
  const lines: ClosureLine[] = [];

  if (orders.length > 0) {
    lines.push({
      id: "orders",
      label: `${orders.length} commande${orders.length > 1 ? "s" : ""} en cours`,
      hint: orders
        .map((order) => {
          if (!order.slotDate) return order.reference;
          const date = new Date(`${order.slotDate}T12:00:00`).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
          return `${order.reference}, retrait le ${date}`;
        })
        .join(" · "),
      /* Une commande payée et non retirée n'est pas perdue : elle reste
       * honorée si le client passe. Mais le compte qui la portait ferme. */
      lost: false,
    });
  }

  const vouchers = vouchersFor(customer.id).filter((voucher) => !voucher.usedAt);
  const voucherCents = vouchers.reduce((sum, voucher) => sum + voucher.amountCents, 0);

  const db = readDb();
  const points = db.loyaltyEntries
    .filter((entry) => entry.customerId === customer.id && entry.reason !== "expire")
    .reduce((sum, entry) => sum + entry.points, 0);

  if (voucherCents > 0) {
    lines.push({
      id: "vouchers",
      label: `${vouchers.length} avoir${vouchers.length > 1 ? "s" : ""} non consommé${vouchers.length > 1 ? "s" : ""}`,
      hint: euros(voucherCents),
      lost: true,
    });
  }

  if (points > 0) {
    lines.push({
      id: "points",
      label: `${points} points de fidélité`,
      hint: "nominatifs : ils ne se transfèrent pas et s'éteignent avec le compte.",
      lost: true,
    });
  }

  const pendingValueCents = voucherCents;
  return { lines, hasLoss: lines.some((line) => line.lost), pendingValueCents, orders };
}

/** Ce que la maison refusera d'effacer, et pourquoi — déjà publié ailleurs. */
export const CLOSURE_KEEPS: { label: string; reason: string }[] = [
  { label: "Factures", reason: "Dix ans, obligation comptable (art. L. 123-22 C. com.)." },
  { label: "Commandes en cours", reason: "Jusqu'à leur clôture, pour pouvoir les honorer." },
  { label: "Journaux de sécurité", reason: "Six mois, pseudonymisés — preuve d'incident." },
];
