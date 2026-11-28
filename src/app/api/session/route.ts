/**
 * Identité de la session en cours, pour la vitrine.
 *
 * La vitrine est rendue statiquement ; elle ne peut donc pas lire le cookie de
 * session dans son layout racine sans rendre dynamiques les 25 routes
 * publiques. Cette route fait la lecture à sa place, en `no-store`, et ne
 * renvoie **que** ce dont l'affichage a besoin : ni jeton, ni empreinte, ni
 * score interne.
 *
 * Aucune donnée sensible ne sort : c'est la session de la personne qui appelle,
 * avec ses propres cookies, et `Cache-Control: no-store` interdit tout relais.
 */

import { NextResponse } from "next/server";
import { currentCustomer } from "@/portal/auth/session";
import { loyaltyFor } from "@/portal/services/loyalty";
import { walletBalanceCents, loyaltySummaryFor } from "@/portal/services/wallet";
import { ordersForCustomer } from "@/portal/services/orders";
import { unreadNotificationCount } from "@/portal/services/notifications";
import { rulesService } from "@/services/rules-service";
import type { CustomerTier } from "@/core/domain/orders";

export const dynamic = "force-dynamic";
export const revalidate = 0;

/** Une seule échelle de confiance, deux vocabulaires (portail ↔ règles d'arrhes). */
const TIER: Record<string, CustomerTier> = { nouveau: "new", fiable: "reliable", confiance: "trusted" };

const NO_STORE = { "Cache-Control": "no-store, max-age=0" } as const;

export async function GET() {
  const customer = await currentCustomer();
  if (!customer) {
    return NextResponse.json({ authenticated: false }, { headers: NO_STORE });
  }

  const orders = await ordersForCustomer(customer.email);
  const loyalty = loyaltyFor(customer, orders);

  /* Deux identités pour une même personne.
   *
   * L'espace client numérote ses comptes en UUID ; la boutique, elle, a ses
   * propres fiches clients (`cust-marie` en démonstration) et ses propres
   * commandes, reliées par **l'adresse e-mail**. Sans ce pont, l'ancien `/compte`
   * demandait les commandes d'un identifiant que la boutique ne connaît pas :
   * la vue d'ensemble restait sur ses squelettes et « Mes commandes »
   * affichait « aucune commande » à une cliente qui en avait cinq.
   *
   * La résolution est faite ici, une fois, côté serveur — pas dans trois
   * composants avec trois façons de faire. */
  const storefront = await rulesService.getCustomerByEmail(customer.email);

  return NextResponse.json(
    {
      authenticated: true,
      id: customer.id,
      firstName: customer.firstName,
      lastName: customer.lastName,
      email: customer.email,
      phone: customer.phone,
      tier: TIER[loyalty.tier] ?? "new",
      storefrontId: storefront?.id ?? null,
      /* Bénéfice de confiance affiché sur la fiche produit (« découpe réservée
       * le samedi ») : il vient de la fiche boutique, il ne se déduit pas du
       * palier. */
      benefit: storefront?.customerFacingBenefit ?? null,
      ordersCount: orders.length,
      /* ── Compteurs de l'en-tête (Décision #4) ────────────────────────────
       * Deux chiffres et rien d'autre : ce qui est **en cours** (ni retiré, ni
       * clos, ni annulé) et ce qui est **arrivé depuis la dernière
       * consultation** des notifications. Ils sont calculés ici, une fois,
       * par les mêmes services que les pages — l'en-tête ne recompte jamais.
       *
       * Une route qui lit le magasin est déjà dynamique ; ajouter deux
       * comptages ne change pas son coût de façon mesurable (le magasin est
       * en cache processus). En revanche cela évite une seconde requête par
       * page publique, ce qui aurait doublé le prix payé par les visiteurs
       * anonymes pour un chiffre qu'ils ne voient pas. */
      openOrdersCount: orders.filter(
        (order) => !["collected", "closed", "cancelled", "no_show"].includes(order.status),
      ).length,
      unreadNotifications: await unreadNotificationCount(customer.id),
      /* ── La cagnotte, pour le tunnel de commande (GAP-12) ────────────────
       * Le panier est un composant client : il ne peut pas lire le magasin.
       * Il reçoit donc son solde d'ici — en centimes, pas en points, parce que
       * c'est la monnaie dans laquelle il calcule — et le nombre de points
       * pour l'afficher comme la capture 5 le fait (« 320 points · 32,00 € »).
       *
       * Rien de sensible ne sort : c'est le solde de la personne qui appelle,
       * avec ses propres cookies. */
      wallet: {
        balanceCents: walletBalanceCents(customer.id),
        points: Math.max(0, Math.floor(loyaltySummaryFor(customer.id).balance)),
        rule: loyaltySummaryFor(customer.id).rule,
      },
    },
    { headers: NO_STORE },
  );
}
