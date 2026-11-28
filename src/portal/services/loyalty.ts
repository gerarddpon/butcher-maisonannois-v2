/**
 * Statut de confiance — la contrepartie du « client de confiance » de l'ancien `/compte`,
 * avec **le critère affiché**.
 *
 * La vitrine affichait un badge « Client de confiance » sans jamais dire ce qui
 * le donnait. Un privilège dont la règle est invisible se lit comme un
 * arbitrage du commerçant, pas comme un dû — et c'est exactement ce que la
 * cliente de 72 ans nous a reproché en recette de la vague 1 (« pourquoi moi,
 * et pas ma sœur ? »).
 *
 * La règle est donc écrite, et elle est calculée sur des faits que le client
 * peut vérifier dans son espace : nombre de retraits honorés, et ancienneté.
 *
 * Ce que ce statut ne fait **pas** : il ne change aucun montant dans le
 * portail. Les arrhes sont décidées par la boutique à la commande (`H4`), et le
 * portail ne recalcule pas un prix. Le statut dit seulement, en clair, ce que
 * la maison s'engage à faire au comptoir.
 */

import type { Order } from "@/core/domain/orders";
import type { PortalCustomer } from "@/portal/data/store";

export type LoyaltyTier = "nouveau" | "fiable" | "confiance";

export type LoyaltyStatus = {
  tier: LoyaltyTier;
  label: string;
  /** Ce que le statut change concrètement, dit sans jargon. */
  benefit: string;
  /** Le critère, chiffres en main. */
  criteria: string;
  collectedCount: number;
  sinceLabel: string | null;
  /** Ce qu'il reste à faire pour passer au cran suivant, ou `null` au sommet. */
  nextStep: string | null;
};

const MONTHS = [
  "janvier", "février", "mars", "avril", "mai", "juin",
  "juillet", "août", "septembre", "octobre", "novembre", "décembre",
];

const monthLabel = (iso: string): string | null => {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return `${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
};

export function loyaltyFor(customer: PortalCustomer, orders: Order[]): LoyaltyStatus {
  const collected = orders.filter((order) => order.status === "collected" || order.status === "closed");
  const noShow = orders.filter((order) => order.status === "no_show").length;
  const count = collected.length;
  const since = monthLabel(customer.createdAt);

  /* Trois crans, deux seuils, aucun arbitrage caché. Les retraits manqués
   * repoussent le passage au cran supérieur : la confiance se gagne aussi en
   * ne faisant pas attendre un rôti qui n'est pas venu. */
  if (count >= 8 && noShow === 0) {
    return {
      tier: "confiance",
      label: "Client de confiance",
      benefit:
        "Au comptoir : votre commande est préparée en priorité le samedi matin, et aucune arrhes n'est demandée sur vos commandes courantes.",
      criteria: `${count} retraits honorés, aucun retrait manqué${since ? ` · client depuis ${since}` : ""}`,
      collectedCount: count,
      sinceLabel: since,
      nextStep: null,
    };
  }

  if (count >= 3) {
    return {
      tier: "fiable",
      label: "Client fidèle",
      benefit:
        "Au comptoir : votre nom suffit pour retirer une commande déjà réglée, et vos préférences d'atelier sont relues avant préparation.",
      criteria: `${count} retraits honorés${noShow > 0 ? `, ${noShow} retrait manqué` : ""}${since ? ` · client depuis ${since}` : ""}`,
      collectedCount: count,
      sinceLabel: since,
      nextStep:
        noShow > 0
          ? "Aucun retrait manqué pendant six mois, et vous passez client de confiance."
          : `${Math.max(0, 8 - count)} retrait${8 - count > 1 ? "s" : ""} encore, et vous passez client de confiance.`,
    };
  }

  return {
    tier: "nouveau",
    label: "Nouveau client",
    benefit:
      "Vos commandes courantes se règlent au retrait, sans arrhes. L'atelier relit vos préférences avant chaque préparation.",
    criteria: `${count} retrait${count > 1 ? "s" : ""} honoré${count > 1 ? "s" : ""}${since ? ` · client depuis ${since}` : ""}`,
    collectedCount: count,
    sinceLabel: since,
    nextStep: `${Math.max(0, 3 - count)} retrait${3 - count > 1 ? "s" : ""} encore, et vous devenez client fidèle.`,
  };
}
