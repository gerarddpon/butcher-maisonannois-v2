"use client";

import * as React from "react";
import type { FilterFacet } from "@/core/domain/catalog";
import { scrollBehavior } from "@/features/preferences/reduced-motion";
import { cn } from "@/shared/lib/cn";
import type { FacetState } from "./facet-panel";

/* ──────────────────────────────────────────────────────────────────────────
 * BARRE DE FILTRES HORIZONTALE — écrans moyens (tablette, laptop moyen).
 *
 * Disposition demandée par la recette (point 3.1) :
 *   · la barre est posée SOUS la navigation de rayons, en pleine largeur ;
 *   · au défilement, quand elle atteint l'en-tête global, elle s'y colle
 *     DIRECTEMENT dessous — d'où le calcul de `top` ci-dessous, qui suit la
 *     hauteur réelle de l'en-tête (compactée ou non) ;
 *   · elle laisse la zone de résultats visible : un seul panneau ouvert à la
 *     fois, ancré sous la barre, fermé au clic extérieur et à Échap.
 *
 * Ce qui a changé par rapport à la version précédente, et pourquoi :
 *   1. `top` était figé sur `--header-height + 4px`, alors que rien ne se
 *      collait sous l'en-tête et que celui-ci se compacte au défilement. On
 *      lit maintenant la hauteur mesurée (voir `--header-geometry`).
 *   2. Sur grand écran, la barre s'affichait EN PLUS du rail vertical : deux
 *      jeux de critères concurrents. Elle disparaît à partir du seuil
 *      `facet-rail` (1 180 px), dans un seul sens ou dans l'autre.
 *   3. La rangée de critères débordait horizontalement, sans indice : « Nombre
 *      de convives » était coupé net. Le débordement reste (une rangée qui
 *      passe à la ligne ferait 120 px de haut sur une tablette), mais il est
 *      signifié : masque de fondu à droite, défilement horizontal, et la
 *      première puce de chaque rangée reste collée à gauche.
 *   4. « Tout effacer » était poussé par `ml-auto` hors de la zone visible :
 *      il vit désormais sur sa propre rangée, avec le compteur de résultats.
 * ──────────────────────────────────────────────────────────────────────── */

export function FacetBar({
  facets,
  state,
  activeCount,
  resultCount,
  startIndex,
  endIndex,
  onToggleValue,
  onRange,
  onReset,
  renderFacet,
  className,
}: {
  facets: FilterFacet[];
  state: FacetState;
  activeCount: number;
  resultCount: number;
  /** Position du premier résultat affiché dans le total — pour écrire
   *  « 1–24 sur 87 » dans la barre, comme la référence citée. */
  startIndex: number;
  endIndex: number;
  onToggleValue: (facet: FilterFacet, value: string) => void;
  onRange: (facet: FilterFacet, range: { min?: number; max?: number }) => void;
  onReset: () => void;
  /** Le rendu d'une facette est fourni par le parent : il partage ainsi le
   *  même `FacetBlock` que le rail vertical, sans le dupliquer. */
  renderFacet: (facet: FilterFacet) => React.ReactNode;
  className?: string;
}) {
  const [openKey, setOpenKey] = React.useState<string | null>(null);
  const [stuck, setStuck] = React.useState(false);
  const wrapRef = React.useRef<HTMLDivElement>(null);
  /* La rangée de critères défile horizontalement plutôt que de passer à la
   * ligne (une rangée qui se casse ferait 120 px de haut sur une tablette).
   * Mais un débordement muet est un piège : « Nombre de convives » était
   * coupé net, sans aucun signe qu'il restait des critères à droite. On
   * ajoute donc deux choses : un fondu sur le bord, et une flèche qui fait
   * défiler la rangée — la flèche disparaît quand on a atteint le bout. */
  const rowRef = React.useRef<HTMLDivElement>(null);
  const [canScroll, setCanScroll] = React.useState({ left: false, right: false });

  React.useEffect(() => {
    const row = rowRef.current;
    if (!row) return;
    const measure = () =>
      setCanScroll({
        left: row.scrollLeft > 4,
        right: row.scrollLeft + row.clientWidth < row.scrollWidth - 4,
      });
    measure();
    row.addEventListener("scroll", measure, { passive: true });
    const observer = new ResizeObserver(measure);
    observer.observe(row);
    window.addEventListener("resize", measure);
    return () => {
      row.removeEventListener("scroll", measure);
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);

  /* Fermeture au clic extérieur et à Échap : sans cela, un panneau ouvert
   * restait posé par-dessus la grille et masquait des cartes. */
  React.useEffect(() => {
    if (!openKey) return;
    const onPointer = (event: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target as Node)) setOpenKey(null);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpenKey(null);
    };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [openKey]);

  /* État « collée » : la barre n'a besoin d'un fond opaque et d'une ombre que
   * lorsqu'elle recouvre du contenu. Sans cette bascule, une barre translucide
   * laissait lire les cartes au travers quand on défilait. */
  React.useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const stack = Number.parseFloat(
      getComputedStyle(document.documentElement).getPropertyValue("--site-top-h") || "81",
    );
    const observer = new IntersectionObserver(
      ([entry]) => setStuck(!entry.isIntersecting || entry.boundingClientRect.top <= stack + 1),
      { rootMargin: `-${Number.isFinite(stack) ? stack + 1 : 82}px 0px 0px 0px`, threshold: [0, 1] },
    );
    const sentinel = document.createElement("div");
    sentinel.style.cssText = "position:absolute;top:0;height:1px;width:1px;";
    el.parentElement?.insertBefore(sentinel, el);
    observer.observe(sentinel);
    return () => {
      observer.disconnect();
      sentinel.remove();
    };
  }, []);

  const countOf = (facet: FilterFacet) => (state.selected[facet.key] ?? []).length + (state.ranges[facet.key] ? 1 : 0);

  return (
    <div
      ref={wrapRef}
      data-facet-bar=""
      data-stuck={stuck ? "" : undefined}
      /* `top` suit l'en-tête RÉEL, pas une constante : `--header-h` est publié
       * par l'en-tête lui-même (81 px au repos, 65 px une fois compacté au
       * défilement). Une valeur figée laissait un jour de 16 px par lequel les
       * cartes passaient. Marge de 0 : la recette demande de coller
       * DIRECTEMENT sous l'en-tête. */
      style={{ top: "var(--site-top-h, var(--header-height))" }}
      className={cn(
        /* L'état `stuck` resserre la bande une fois collée : deux bandes
         * (navigation + critères) qui gardent leur hauteur de repos mangent
         * sinon un tiers de la fenêtre d'un portable. */
        /* Le fond devient franc et l'ombre apparaît seulement une fois collée.
         * `-mx-[var(--gutter)]` + `px-[var(--gutter)]` : la bande couvre toute
         * la largeur pendant que le contenu garde sa gouttière. */
        "sticky z-30 -mx-[var(--gutter)] border-b px-[var(--gutter)] transition-[background-color,box-shadow] duration-200",
        stuck
          ? "border-lin-300 bg-lin-50/98 shadow-[0_6px_16px_-14px_rgba(18,19,22,0.5)] backdrop-blur-md"
          : "border-transparent bg-lin-50",
        className,
      )}
    >
      {/* ── RANGÉE 1 : les critères ─────────────────────────────────────
        * Filets de contrôle en `lin-400` (3,23:1), puce active en ardoise
        * pleine : les deux états restent lisibles côte à côte. */}
      <div className="relative">
        {/* Fondus de bord : ils disent « il reste des critères » sans texte. */}
        {canScroll.left && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 z-10 w-8 bg-gradient-to-r from-lin-50 to-transparent"
          />
        )}
        {canScroll.right && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-0 z-10 w-10 bg-gradient-to-l from-lin-50 to-transparent"
          />
        )}
      <div
        ref={rowRef}
        className={cn(
          "no-scrollbar flex items-center gap-1.5 overflow-x-auto transition-[padding] duration-200",
          stuck ? "py-1.5" : "py-2",
        )}
      >
        <span className="shrink-0 pr-1 text-caption font-semibold uppercase tracking-[0.14em] text-ardoise-500">
          Filtrer
        </span>
        {facets.map((facet) => {
          const count = countOf(facet);
          const open = openKey === facet.key;
          return (
            <button
              key={facet.key}
              type="button"
              aria-expanded={open}
              aria-controls={`facet-bar-${facet.key}`}
              onClick={() => setOpenKey(open ? null : facet.key)}
              className={cn(
                "inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-control border px-3 text-caption font-medium transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-bordeaux-700",
                count > 0
                  ? "border-ardoise-900 bg-ardoise-900 text-lin-50"
                  : "border-lin-400 bg-white text-ardoise-700 hover:border-ardoise-500 hover:bg-lin-100",
                open && count === 0 && "border-ardoise-900 bg-white text-ardoise-900",
              )}
            >
              {facet.label}
              {count > 0 && (
                <span className="inline-flex min-w-4 items-center justify-center rounded-full bg-lin-50 px-1 text-[0.75rem] font-semibold leading-4 text-ardoise-900">
                  {count}
                </span>
              )}
              <svg
                width="12"
                height="12"
                viewBox="0 0 16 16"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
                aria-hidden="true"
                className={cn("shrink-0 transition-transform duration-200", open && "rotate-180")}
              >
                <path d="m4 6 4 4 4-4" />
              </svg>
            </button>
          );
        })}
      </div>
        {/* Flèche de défilement : cible de 36 px, hors de la rangée pour ne
         * pas défiler avec elle. Elle n'existe que s'il reste des critères. */}
        {canScroll.right && (
          <button
            type="button"
            aria-label="Voir les critères suivants"
            onClick={() => rowRef.current?.scrollBy({ left: 220, behavior: scrollBehavior() })}
            className="absolute right-0 top-1/2 z-20 flex size-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-lin-400 bg-white text-ardoise-800 shadow-[var(--shadow-card)] transition-colors hover:border-ardoise-900 hover:bg-lin-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700"
          >
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <path d="m6 3 5 5-5 5" />
            </svg>
          </button>
        )}
      </div>

      {/* ── RANGÉE 2 : résultat + remise à zéro ─────────────────────────
        * Une rangée à part, sur la même bande : « Tout effacer » ne peut plus
        * sortir de l'écran en même temps que la dernière puce. */}
      <div
        className={cn(
          "flex items-center justify-between gap-3 border-t border-lin-200/70 transition-[padding,opacity] duration-200",
          stuck ? "py-0.5 opacity-80" : "py-1.5",
        )}
      >
        <p className="truncate text-caption tabular-nums text-ardoise-500" aria-live="polite">
          {resultCount === 0
            ? "Aucune pièce avec ces critères"
            : `${startIndex}–${endIndex} sur ${resultCount} pièce${resultCount > 1 ? "s" : ""}`}
        </p>
        {activeCount > 0 && (
          <button
            type="button"
            onClick={onReset}
            className="inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-1.5 px-1 text-caption font-semibold text-bordeaux-700 underline decoration-from-font underline-offset-4 hover:text-bordeaux-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700"
          >
            Tout effacer ({activeCount})
          </button>
        )}
      </div>

      {openKey && (
        <div
          id={`facet-bar-${openKey}`}
          /* Ancrer le panneau sous la barre collée : il ne doit jamais
           * recouvrir les puces qui viennent de l'ouvrir. */
          className="mb-2 max-h-[min(60dvh,32rem)] overflow-y-auto rounded-lg border border-lin-300 bg-white p-4 shadow-[var(--shadow-lifted)]"
        >
          {renderFacet(facets.find((facet) => facet.key === openKey)!)}
        </div>
      )}
    </div>
  );
}
