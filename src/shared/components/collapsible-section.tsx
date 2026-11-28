"use client";

import * as React from "react";
import { cn } from "@/shared/lib/cn";

/* ──────────────────────────────────────────────────────────────────────────
 * REPLI PROGRESSIF — un `<details>` natif, fermé sur téléphone seulement
 * ────────────────────────────────────────────────────────────────────────
 * Pourquoi ce composant existe : sur `/boutique`, à 390 px, le premier
 * produit apparaissait à **1 209 px**, soit 1,4 écran avant qu'un client voie
 * une seule pièce de viande. L'une des sections en cause était la grille des
 * rayons — utile sur grand écran, mais troisième exemplaire de la même
 * navigation sur téléphone, où la bande de rayons de l'en-tête est déjà
 * présente sur toutes les pages.
 *
 * ── POURQUOI PAS UN ACCORDÉON MAISON ─────────────────────────────────────
 * `<details>`/`<summary>` donne gratuitement : l'ouverture au clavier
 * (Entrée et Espace), l'annonce « réduit / développé » aux lecteurs d'écran,
 * la cible tactile de 44 px, la recherche dans la page qui ouvre la section
 * quand on y arrive, et le fonctionnement sans JavaScript. Un accordéon
 * maison réimplémente les quatre premiers et rate souvent le dernier.
 *
 * ── POURQUOI `matchMedia` ET PAS UNE CLASSE ──────────────────────────────
 * L'attribut `open` n'est pas une propriété CSS : on ne peut pas écrire
 * `md:open`. Deux comportements, donc :
 *
 *   · téléphone (< 768 px) : fermé à l'arrivée, ouvrable au clic ;
 *   · au-delà : ouvert **en permanence**, et le `<summary>` est masqué.
 *
 * Le retour en téléphone referme la section, ce qui est le comportement
 * attendu d'un repli : la mise en page reprend son état d'arrivée.
 *
 * ── CE QUI N'EST PAS FAIT ────────────────────────────────────────────────
 * Rien n'est retiré du DOM. Le contenu reste indexable et trouvable par la
 * recherche du navigateur (qui ouvre le `<details>` pour y amener). On ne
 * cache pas une navigation : on la replie.
 * ──────────────────────────────────────────────────────────────────────── */

const DESKTOP_QUERY = "(min-width: 768px)";

export function CollapsibleSection({
  title,
  id,
  children,
  className,
  contentClassName,
}: {
  title: string;
  id?: string;
  children: React.ReactNode;
  className?: string;
  contentClassName?: string;
}) {
  const ref = React.useRef<HTMLDetailsElement>(null);
  const desktop = React.useRef<boolean | null>(null);

  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const mq = window.matchMedia(DESKTOP_QUERY);

    const apply = (isDesktop: boolean) => {
      // On n'agit qu'au changement de camp : laisser l'utilisateur ouvrir ou
      // fermer la section sur téléphone, et ne rien lui imposer tant qu'il y
      // reste. Seul le passage d'un camp à l'autre réaligne l'état.
      if (desktop.current === isDesktop) return;
      desktop.current = isDesktop;
      el.open = isDesktop;
    };

    apply(mq.matches);
    const onChange = (e: MediaQueryListEvent) => apply(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  return (
    <details ref={ref} className={cn("group/disclosure", className)}>
      <summary
        className={cn(
          "flex min-h-11 cursor-pointer list-none items-center gap-2",
          /* ── Un titre de section, pas un filtre ─────────────────────────
           * « Les rayons » et « Par besoin » étaient réglés à l'identique :
           * même corps, même graisse, même gris. Sur `/boutique` ils se
           * suivent à 80 px d'écart, et l'un est une NAVIGATION (les puces
           * filtrent le comptoir) quand l'autre TITRE une section qui suit.
           * Deux natures, un seul aspect : le lecteur ne sait pas si la
           * seconde ligne annonce du contenu ou propose un filtre.
           *
           * Le titre prend donc le cran au-dessus, en ardoise pleine : il
           * ouvre une partie de page. Les puces gardent leur corps resserré
           * et leur gris, qui est le registre d'un contrôle. */
          "text-body font-semibold tracking-[-0.005em] text-ardoise-800",
          "transition-colors hover:text-ardoise-900",
          "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700",
          "[&::-webkit-details-marker]:hidden",
          // Au-delà de 768 px, la section est toujours ouverte : son titre
          // n'est plus une commande, il redevient un titre.
          "md:pointer-events-none",
        )}
      >
        <h2 id={id} className="text-inherit">
          {title}
        </h2>
        <span
          aria-hidden="true"
          className="ml-auto text-ardoise-400 transition-transform duration-200 group-open/disclosure:rotate-180 md:hidden"
        >
          ▾
        </span>
      </summary>
      <div className={cn("mt-4", contentClassName)}>{children}</div>
    </details>
  );
}
