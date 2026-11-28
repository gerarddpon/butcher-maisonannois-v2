import type { Metadata } from "next";
import * as React from "react";
import { ensureSeeded } from "@/portal/data/seed";
import { runDueErasures } from "@/portal/services/account";
import { requireCustomer } from "@/portal/auth/guard";
import { PortalShell } from "@/portal/ui/shell";
import { portalOrdersForCustomer } from "@/portal/services/portal-orders";
import { invoicesForOrders } from "@/portal/services/documents";
import { claimsFor } from "@/portal/services/claims";
import { subscriptionsFor } from "@/portal/services/subscriptions";
import { unreadNotificationCount } from "@/portal/services/notifications";

/**
 * Coque des pages privées : **toute** page de ce groupe est derrière
 * `requireCustomer()`, y compris les sous-pages ajoutées plus tard — c'est
 * l'intérêt de la mettre dans le layout et non dans chaque page (C-10, H7).
 */
export const metadata: Metadata = {
  title: { default: "Votre compte", template: "%s — Maison Annois" },
  robots: { index: false, follow: false, nocache: true },
};

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  ensureSeeded();

  /* ══ L'EFFACEMENT ARRIVE À ÉCHÉANCE — il s'exécute ici ══════════════════
   * GAP-22. `requestErasure` annonçait au client « votre compte sera anonymisé
   * le … », et rien ne lisait jamais cette date : la promesse expirait sans
   * effet. Une application de démonstration n'a pas de planificateur ; le
   * balayage prend donc la porte la plus fréquentée du portail — chaque rendu
   * d'une page de compte.
   *
   * Il est **idempotent et bon marché** : une seule lecture pour constater
   * qu'il n'y a rien à faire, ce qui est le cas courant. Il est placé AVANT
   * `requireCustomer`, pour que le compte supprimé soit déjà inaccessible si
   * c'est celui de la personne qui arrive.
   *
   * En production, la même fonction est appelée par la tâche planifiée ; la
   * mettre ici n'est pas un contournement, c'est la ceinture en plus des
   * bretelles — et la seule façon qu'un effacement soit vérifiable en recette. */
  runDueErasures();

  const customer = await requireCustomer();

  /* Compteurs de navigation : calculés par les services, ici, une fois. Un
   * chiffre affiché dans la coque ne doit jamais venir d'un état local — sinon
   * il finit par mentir. */
  const orders = await portalOrdersForCustomer(customer.email);
  const counts = {
    "/account/orders": orders.filter((order) => !["collected", "closed", "cancelled", "no_show"].includes(order.status)).length,
    "/account/documents": invoicesForOrders(orders.map((order) => order.reference)).length,
    "/account/support": claimsFor(customer.email).filter((claim) => !["resolved", "rejected"].includes(claim.status)).length,
    "/account/subscriptions": subscriptionsFor(customer.id).filter((subscription) => subscription.status === "active").length,
    /* Messages reçus depuis la dernière consultation de la page (voir
     * `unreadNotificationCount` : ce n'est pas la taille de l'outbox). */
    "/account/notifications": await unreadNotificationCount(customer.id),
  };

  return (
    <PortalShell customer={customer} counts={counts}>
      {children}
    </PortalShell>
  );
}
