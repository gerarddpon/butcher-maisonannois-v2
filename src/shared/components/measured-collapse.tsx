"use client";

import * as React from "react";
import { cn } from "@/shared/lib/cn";
import { env } from "@/core/config/env";

/* ──────────────────────────────────────────────────────────────────────────
 * REPLI MESURÉ — « Afficher plus » sur un contenu dont on ignore la hauteur
 * ────────────────────────────────────────────────────────────────────────
 * La fiche du boucher était un accordéon `open={false}` : Fermée par défaut,
 * donc un contenu de référence caché derrière un clic, et deux en-têtes
 * empilés (le résumé de l'accordéon et le titre de la section) qui disaient
 * la même chose. Un accordéon est fait pour des sections INDÉPENDANTES ; ici
 * il n'y en a qu'une, et la cacher d'emblée est un choix éditorial qu'on ne
 * peut pas défendre.
 *
 * Le bon motif est celui des grandes fiches : on montre le début, on annonce
 * « Afficher plus », on déplie. Mais il ne se décide pas au moment de la
 * conception — il se décide à la MESURE. Une fiche courte s'affiche en
 * entier, sans lien ; une fiche longue se replie. Un seuil unique
 * (`FICHE_COLLAPSE_PX`, 560 px par défaut) arbitre, et il est *lu* depuis la
 * configuration plutôt que recopié dans le JSX.
 *
 * ── POURQUOI PAS UNE SIMPLE CLASSE CSS ──────────────────────────────────
 * `line-clamp` et `max-height` ne savent pas si le contenu déborde : ils le
 * coupent, même quand il n'y a rien à couper. Ici on mesure, donc on ne
 * propose jamais un « Afficher plus » qui n'afficherait rien de plus.
 *
 * ── PAS DE SAUT, PAS DE SCINTILLEMENT ───────────────────────────────────
 * La mesure se fait dans un `useLayoutEffect`, avant la peinture : le repli
 * est appliqué avant que l'œil ne voie la version dépliée. On attend
 * `document.fonts.ready` et on observe le conteneur (`ResizeObserver`) : une
 * police qui arrive ou une colonne qui rétrécit peut faire basculer le seuil.
 * ──────────────────────────────────────────────────────────────────────── */

const PREVIEW_RATIO = 0.6;
const PREVIEW_MAX = 360;

export function MeasuredCollapse({
  children,
  threshold = env.product.ficheCollapsePx,
  moreLabel = "Afficher plus",
  lessLabel = "Afficher moins",
  className,
}: {
  children: React.ReactNode;
  /** Hauteur au-delà de laquelle on replie. */
  threshold?: number;
  moreLabel?: string;
  lessLabel?: string;
  className?: string;
}) {
  const innerRef = React.useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = React.useState(false);
  const [state, setState] = React.useState<{ collapsible: boolean; full: number; preview: number }>({
    collapsible: false,
    full: 0,
    preview: 0,
  });

  React.useLayoutEffect(() => {
    const el = innerRef.current;
    if (!el) return;

    const measure = () => {
      /* `scrollHeight` sur un conteneur non contraint : on le lit sur
       * l'élément intérieur, qui garde sa hauteur naturelle même replié
       * (c'est lui qui porte `max-height`, pas son parent). */
      const full = el.scrollHeight;
      const collapsible = full > threshold;
      setState({
        collapsible,
        full,
        /* Aperçu : la moitié du contenu, plafonnée. On montre assez pour
         * donner le ton et le début des rubriques, jamais assez pour qu'un
         * « Afficher plus » paraisse inutile. */
        preview: Math.round(Math.min(PREVIEW_MAX, full * PREVIEW_RATIO)),
      });
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    void document.fonts?.ready.then(measure);
    return () => observer.disconnect();
  }, [threshold]);

  /* Replié, on masque le débordement ; déplié, on rend la hauteur naturelle.
   * `max-height` avec une transition serait plus joli, mais un contenu de
   * hauteur inconnue demande une valeur en pixels : c'est exactement le
   * calcul qu'on veut éviter de maintenir. Le basculement est instantané et
   * net — c'est préférable à une animation approximative. */
  const collapsed = state.collapsible && !expanded;

  return (
    <div className={className}>
      <div
        ref={innerRef}
        id="fiche-contenu"
        style={collapsed ? { maxHeight: state.preview, overflow: "hidden" } : undefined}
        /* Le fondu de bas de bloc dit « il y a une suite » sans couper le
         * texte : un dégradé de 24 px sur le fond du panneau, pas un masque
         * qui effacerait la dernière ligne. */
        className={cn("relative", collapsed && "after:pointer-events-none after:absolute after:inset-x-0 after:bottom-0 after:h-16 after:bg-gradient-to-t after:from-lin-100 after:to-transparent")}
      >
        {children}
      </div>

      {state.collapsible && (
        <div className="mt-4 flex justify-center">
          <button
            type="button"
            onClick={() => setExpanded((value) => !value)}
            aria-expanded={expanded}
            aria-controls="fiche-contenu"
            className="group inline-flex min-h-11 items-center gap-1.5 text-small font-semibold text-bordeaux-700 underline decoration-bordeaux-700/40 underline-offset-4 transition-colors hover:text-bordeaux-800 hover:decoration-bordeaux-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700"
          >
            {expanded ? lessLabel : moreLabel}
            <svg
              width="12"
              height="12"
              viewBox="0 0 12 12"
              stroke="currentColor"
              strokeWidth="1.6"
              fill="none"
              aria-hidden="true"
              className={cn("transition-transform duration-200", expanded && "rotate-180")}
            >
              <path d="m2.5 4.5 3.5 3.5 3.5-3.5" />
            </svg>
          </button>
        </div>
      )}
    </div>
  );
}
