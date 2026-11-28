import type { Metadata } from "next";
import * as React from "react";
import { ensureSeeded } from "@/portal/data/seed";
import Link from "next/link";
import { currentCustomer } from "@/portal/auth/session";
import { PortalShell } from "@/portal/ui/shell";
import { portalOrdersForCustomer } from "@/portal/services/portal-orders";
import { invoicesForOrders } from "@/portal/services/documents";
import { claimsFor } from "@/portal/services/claims";
import { subscriptionsFor } from "@/portal/services/subscriptions";
import { unreadNotificationCount } from "@/portal/services/notifications";

/**
 * Parcours accessibles **sans compte** : rétractation et réclamation.
 *
 * Ces deux pages vivent volontairement hors du groupe `(app)` — qui exige une
 * session — parce que la loi ne demande pas de compte pour se rétracter. Elles
 * vérifient leur propre accès (session de membre **ou** jeton de commande G2)
 * et n'affichent aucune donnée qui ne soit déjà couverte par cet accès.
 */
export const metadata: Metadata = {
  title: { default: "Commande", template: "%s — Maison Annois" },
  robots: { index: false, follow: false, nocache: true },
};

export default async function SharedLayout({ children }: { children: React.ReactNode }) {
  ensureSeeded();

  /* ── Deux publics, un seul parcours ──────────────────────────────────────
   * Ces pages s'adressent à la fois au membre connecté et au client qui suit
   * une commande avec un code. Chacun doit s'y retrouver :
   *
   *  - **membre** : il est dans son espace, il doit y rester. La référence le
   *    montre — l'assistant de réclamation s'affiche DANS la coque, avec le
   *    rail. Le sortir de son espace pour un fil d'Ariane à deux liens serait
   *    une régression de repères, pas une simplification.
   *  - **invité** : il n'a pas de session, il n'a donc pas de rail à voir. La
   *    coque du portail l'obligerait à s'authentifier pour lire sa propre
   *    page. Il garde la mise en page nue, avec son fil d'Ariane.
   *
   * Le choix se fait ici, une fois, et pas dans chaque page. */
  const customer = await currentCustomer();
  if (customer) {
    /* Compteurs identiques à ceux de `(app)` : un membre qui arrive ici depuis
     * le rail doit retrouver les mêmes pastilles, comptées de la même façon.
     * Les recalculer autrement ferait clignoter les chiffres d'un écran à
     * l'autre — le genre de détail qui fait douter de tout le reste. */
    const orders = await portalOrdersForCustomer(customer.email);
    const counts = {
      "/account/orders": orders.filter(
        (order) => !["collected", "closed", "cancelled", "no_show"].includes(order.status),
      ).length,
      "/account/documents": invoicesForOrders(orders.map((order) => order.reference)).length,
      "/account/support": claimsFor(customer.email).filter((claim) => !["resolved", "rejected"].includes(claim.status)).length,
      "/account/subscriptions": subscriptionsFor(customer.id).filter((subscription) => subscription.status === "active").length,
      "/account/notifications": await unreadNotificationCount(customer.id),
    };
    return (
      <PortalShell customer={customer} counts={counts}>
        {children}
      </PortalShell>
    );
  }

  return (
    <div className="section-y">
      <div className="shell-narrow">
        <nav aria-label="Fil d'ariane" className="mb-6 text-small text-ardoise-600">
          <Link href="/account" className="underline decoration-laiton-500 underline-offset-4 hover:text-bordeaux-700">
            Mon espace
          </Link>
          <span aria-hidden="true" className="px-2 text-ardoise-300">
            /
          </span>
          <Link href="/track" className="underline decoration-laiton-500 underline-offset-4 hover:text-bordeaux-700">
            Suivre une commande
          </Link>
        </nav>
        {/* Pas de `<main>` ici : la région principale est celle de la coque du
          * site. Un second `<main>` dupliquait `#contenu` et cassait la
          * navigation par repères (WCAG 2.4.1). */}
        <div>{children}</div>
      </div>
    </div>
  );
}
