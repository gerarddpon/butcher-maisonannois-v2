"use client";

import * as React from "react";
import { cn } from "@/shared/lib/cn";
import { scrollBehavior } from "@/features/preferences/reduced-motion";

/* ──────────────────────────────────────────────────────────────────────────
 * RAIL DES PIÈCES DE LA SEMAINE
 * ────────────────────────────────────────────────────────────────────────
 * La bande montrait QUATRE pièces, écrites en dur dans l'appel de la page.
 * Quatre était à la fois trop (quatre cartes pleine largeur poussent le reste
 * de l'accueil sous la ligne de flottaison) et pas assez (les pièces de
 * saison suivantes n'avaient aucun moyen d'apparaître).
 *
 * Le rail prend jusqu'à `FEATURED_PRODUCTS_MAX` pièces (12 par défaut) et les
 * présente sur UNE rangée défilante. Trois règles :
 *
 *   1. **Si tout tient, ce n'est pas un carrousel.** Une rangée statique et
 *      centrée, sans flèches ni compteur — un carrousel qui ne défile pas est
 *      un carrousel qui ment sur ce qu'il contient.
 *   2. **Le défilement reste horizontal ET confiné.** `overflow-x: auto` sur un
 *      rail qui déborde de la gouttière : la page, elle, ne défile jamais
 *      latéralement.
 *   3. **Le clavier et le doigt disposent du même contenu.** `snap` pour que
 *      chaque carte s'arrête sur un bord net, Tab pour traverser les cartes,
 *      et `scrollIntoView` implicite du focus ramené au centre.
 *
 * Les cartes sont fournies par l'appelant (`children`), pas construites ici :
 * ce rail ne sait pas ce qu'est un produit, il sait comment on en range douze.
 * ──────────────────────────────────────────────────────────────────────── */

export function FeaturedRail({ children, count }: { children: React.ReactNode[]; count: number }) {
  const railRef = React.useRef<HTMLUListElement>(null);
  const [scrolls, setScrolls] = React.useState(false);
  const [edge, setEdge] = React.useState({ start: false, end: false });

  /* Le besoin de défilement se mesure : c'est le contenu qui décide, pas un
   * palier de largeur. Un rail de trois pièces sur un écran de 1 920 px n'a
   * rien à faire défiler, et ne doit pas afficher de flèches. */
  const measure = React.useCallback(() => {
    const el = railRef.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    const needs = max > 4;
    setScrolls(needs);
    setEdge({ start: el.scrollLeft > 1, end: needs && el.scrollLeft < max - 1 });
  }, []);

  React.useEffect(() => {
    const el = railRef.current;
    if (!el) return;
    let frame = 0;
    const schedule = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        measure();
      });
    };
    el.addEventListener("scroll", schedule, { passive: true });
    const observer = new ResizeObserver(schedule);
    observer.observe(el);
    for (const child of Array.from(el.children)) observer.observe(child);
    void document.fonts?.ready.then(schedule);
    measure();
    return () => {
      if (frame) cancelAnimationFrame(frame);
      el.removeEventListener("scroll", schedule);
      observer.disconnect();
    };
  }, [measure, count]);

  const page = (direction: -1 | 1) => {
    const el = railRef.current;
    if (!el) return;
    el.scrollBy({ left: direction * el.clientWidth * 0.85, behavior: scrollBehavior() });
  };

  return (
    <div className="relative">
      <ul
        ref={railRef}
        role="list"
        onFocus={(event) => {
          const target = event.target as HTMLElement;
          if (!target.matches(":focus-visible")) return;
          const item = target.closest("li");
          const el = railRef.current;
          if (!item || !el) return;
          const box = el.getBoundingClientRect();
          const r = item.getBoundingClientRect();
          if (r.left >= box.left - 1 && r.right <= box.right + 1) return;
          el.scrollTo({ left: el.scrollLeft + (r.left - box.left) - 12, behavior: scrollBehavior() });
        }}
        /* ── Une seule rangée, toujours ────────────────────────────────────
         * Première version : `flex-wrap` quand tout tenait. Défaut mesuré —
         * une rangée qui se replie ne déborde JAMAIS, donc la mesure
         * concluait toujours « tout tient » et les douze cartes s'empilaient
         * sur trois rangées. Un conteneur qui peut replier ne peut pas
         * signaler qu'il déborde.
         *
         * `flex-nowrap` + `overflow-x: auto` en permanence : le débordement
         * existe quand il existe, et `justify-center` centre la rangée quand
         * elle est plus étroite que son conteneur. Une seule disposition,
         * deux comportements, et c'est le contenu qui tranche. */
        className={cn(
          "no-scrollbar flex flex-nowrap gap-x-[1.125rem] overflow-x-auto py-1 [overscroll-behavior-x:contain]",
          scrolls ? "snap-x snap-mandatory" : "justify-center",
        )}
        aria-label={scrolls ? "Sélection de la semaine" : undefined}
      >
        {children.map((child, index) => (
          <li
            key={index}
            className={cn(
              "min-w-0 shrink-0 snap-start flex",
              /* Quatre par écran large quand la rangée défile (29 % laisse
               * voir la carte suivante, ce qui annonce le défilement) ; un
               * quart exact quand tout tient, pour reproduire la grille de
               * quatre d'origine. */
              /* ── Largeur en mode carrousel : plafonnée à 272 px ─────────
               * Le 29 % mesuré à 1 280 px donnait 337 px de carte : trop
               * large pour un rail, où une carte doit se lire d'un coup d'œil
               * et laisser voir la suivante.
               *
               * 272 px et non 280 : la consigne demandait « 280 px ou une
               * valeur proche, à déterminer ». À 272 px, quatre cartes
               * occupent exactement 4 × 272 + 3 × 18 (les gouttières de
               * 1.125 rem) = 1 142 px, ce qui tient dans la largeur utile de
               * 1 280 px une fois retirées les marges de la coque — le rail
               * garde ainsi son alignement sur la grille de la page au lieu
               * d'en déborder de 10 px. 280 px aurait fait 1 174 px et cassé
               * cet alignement.
               *
               * `max-w-[17rem]` = 272 px. Il s'applique APRÈS le pourcentage :
               * sur un écran étroit la carte reste fluide, sur un écran large
               * elle ne dépasse jamais 272 px. */
              scrolls
                ? "w-[78%] min-[480px]:w-[46%] lg:w-[29%] max-w-[17rem]"
                : "w-[78%] min-[480px]:w-[46%] lg:w-[calc(25%-0.85rem)]",
            )}
          >
            {child}
          </li>
        ))}
      </ul>

      {/* Compteur de position, posé en bas du rail sans hauteur supplémentaire. */}
      {scrolls && (
        <p className="absolute bottom-1 left-1 text-[0.75rem] tabular-nums text-ardoise-500 bg-lin-50/80 px-2 py-0.5 rounded backdrop-blur-sm">
          {count} pièces
        </p>
      )}

      {/* Flèches absolument positionnées sur le rail : centrées verticalement sur
       * les cartes, sans hauteur supplémentaire. Masque de bordure du côté où
       * il reste du contenu. */}
      {scrolls && edge.start && (
        <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-0 w-12 bg-gradient-to-r from-lin-50 to-transparent" />
      )}
      {scrolls && edge.end && (
        <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 w-12 bg-gradient-to-l from-lin-50 to-transparent" />
      )}
      {scrolls && (
        <Arrow
          direction="previous"
          label="Pièces précédentes"
          disabled={!edge.start}
          onClick={() => page(-1)}
          className="absolute top-1/2 -translate-y-1/2 left-0"
        />
      )}
      {scrolls && (
        <Arrow
          direction="next"
          label="Pièces suivantes"
          disabled={!edge.end}
          onClick={() => page(1)}
          className="absolute top-1/2 -translate-y-1/2 right-0"
        />
      )}
    </div>
  );
}

/* ── La flèche : 40 px, et c'est une exception assumée ─────────────────────
 * Elle est posée sur le bord des cartes produit. À 44 px, elle recouvrirait
 * le bouton « Ajouter » de la carte sous-jacente. Elle est donc inscrite au
 * registre `LEXC_44` (`carousel-arrow`) avec sa compensation : 40 px reste
 * au-dessus du minimum de 24 px, et le défilement natif reste disponible au
 * doigt comme au clavier — la flèche est un raccourci, jamais le seul moyen. */
function Arrow({
  direction,
  label,
  disabled,
  onClick,
  className,
}: {
  direction: "previous" | "next";
  label: string;
  disabled: boolean;
  onClick: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      disabled={disabled}
      data-lexc44="carousel-arrow"
      className={cn(
        "absolute top-1/2 flex size-10 -translate-y-1/2 items-center justify-center rounded-full border border-lin-400 bg-white text-ardoise-800 shadow-[0_1px_2px_rgba(18,19,22,0.06)] transition-[color,border-color,opacity] duration-200",
        className,
        "hover:border-ardoise-900 hover:text-ardoise-900",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700",
        "disabled:cursor-default disabled:border-lin-200 disabled:text-ardoise-300 disabled:opacity-70 disabled:hover:border-lin-200",
      )}
    >
      <svg
        width="16"
        height="16"
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        focusable="false"
        className={direction === "previous" ? "rotate-180" : undefined}
      >
        <path d="M3 8h10M9.5 3.5 14 8l-4.5 4.5" />
      </svg>
    </button>
  );
}
