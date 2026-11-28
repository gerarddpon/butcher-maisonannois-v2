"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSessionStore } from "@/features/session/session-store";
import { useHydrated } from "@/shared/lib/use-hydrated";

/**
 * L'entrée « compte » d'un pied de page — une seule règle pour tout le site.
 *
 * Le rendu serveur ne connaît pas la session (la vitrine est statique) : il
 * produit donc « Mon compte », qui mène à l'espace client et redirige vers la
 * connexion si besoin, avec un `suite` qui ramène ici. Une fois la session
 * connue, le libellé devient le prénom et le lien va directement aux
 * commandes. Aucune différence de destination pour un moteur de recherche ou
 * pour un visiteur sans JavaScript : le lien fonctionne dans les deux cas.
 */
export function AccountEntryLink({
  className,
  ...rest
}: {
  className?: string;
  /** Identifiant du registre `LEXC_44`, quand l'appelant en pose un. */
  "data-lexc44"?: string;
}) {
  const pathname = usePathname();
  const { customer, status } = useSessionStore();
  /* Le serveur ne connaît pas la session : il écrit « Mon compte ». Le client,
   * lui, sait déjà qui est connecté — et écrirait « Mon compte, Marie » au
   * premier rendu, ce que le HTML servi ne contient pas. On ne se sert donc de
   * l'identité qu'une fois l'hydratation faite ; d'ici là, le libellé est
   * celui du serveur. Voir `use-hydrated.ts`. */
  const hydrated = useHydrated();
  const member = hydrated && status === "member" && customer !== null;

  return (
    <Link
      href={member ? "/account" : `/account/login?suite=${encodeURIComponent(pathname)}`}
      className={className}
      /* ── Les attributs de données passent ────────────────────────────────
       * Le pied de page lui transmettait `data-lexc44="footer-link"`, mais ce
       * composant ne déclarait que `className` : l'attribut était accepté en
       * JSX, puis jeté. Résultat, ce lien-là échappait au registre ET à la
       * zone active de 44 px — l'inverse exact de ce qu'on croyait avoir
       * posé. On relaie donc le reste des props, comme le ferait n'importe
       * quel composant qui enveloppe un élément. */
      {...rest}
    >
      {member ? `Mon compte, ${customer.firstName}` : "Mon compte"}
    </Link>
  );
}
