import Link from "next/link";
import { cn } from "@/shared/lib/cn";

/* Fil d'Ariane unique du site.
 *  Un seul séparateur, discret (chevron d'1 px en lin), une seule
 *  hiérarchie : le dernier élément est la page courante et n'est pas un lien.
 *  Le composant remplace les cinq implémentations divergentes des pages
 *  boutique / produit / panier. */

export type Crumb = { label: string; href?: string };

export function Breadcrumbs({ items, className }: { items: Crumb[]; className?: string }) {
  return (
    <nav aria-label="Fil d'Ariane" className={className}>
      <ol className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-caption text-ardoise-500">
        {items.map((item, index) => {
          const last = index === items.length - 1;
          return (
            <li key={`${item.label}-${index}`} className="flex min-h-6 items-center gap-1.5">
              {index > 0 && (
                /* Un chevron plutôt qu'une barre oblique : même rôle, mais il
                 * ne se lit pas comme un mot parasite par les lecteurs d'écran
                 * en mode « ponctuation », et il garde 4,8:1. */
                <span aria-hidden="true" className="text-ardoise-400">
                  ›
                </span>
              )}
              {/* XDS-02 : une miette de fil d'Ariane est un contrôle, pas un
                * mot dans une phrase. Elle passe par `tap` (44 px de zone de
                * frappe) sans grossir le texte : c'est le doigt qui gagne de
                * la place, pas l'œil. */}
              {item.href && !last ? (
                <Link href={item.href} className="tap transition-colors hover:text-bordeaux-700">
                  {item.label}
                </Link>
              ) : (
                <span aria-current={last ? "page" : undefined} className={cn(last && "font-medium text-ardoise-800")}>
                  {item.label}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
