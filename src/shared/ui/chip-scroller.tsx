"use client";

import * as React from "react";
import { cn } from "@/shared/lib/cn";
import { scrollBehavior } from "@/features/preferences/reduced-motion";

/* ──────────────────────────────────────────────────────────────────────────
 * BANDE DE PUCES DÉFILANTE — un seul degré de roue, pas un carrousel
 *
 * Passe 16 (Task 3.2). Les puces « Par besoin » passent de `flex-wrap` à une
 * ligne unique qui défile horizontalement. Les mêmes règles serviront demain
 * aux autres rangées de puces (rayons, filtres actifs) : d'où un composant
 * partagé plutôt qu'une rustine dans la page boutique.
 *
 * Ce qui est délibérément ABSENT :
 *   · aucune bibliothèque de carrousel (Embla, Swiper…) — le défilement natif
 *     fait tout, et mieux : trackpad, molette horizontale, Shift + molette et
 *     glissement inertiel du doigt fonctionnent sans une ligne de JS ;
 *   · aucun `role` inventé, aucun piège de focus. Les puces restent des liens
 *     ou des boutons natifs, dans l'ordre du DOM ; la rangée est un `role="group"`
 *     étiqueté par le titre de section, et c'est tout ;
 *   · aucun `scroll-behavior: smooth` en dur : il n'est activé que si le
 *     client n'a pas demandé de réduire les animations.
 *
 * Ce que le JS ajoute, et qui doit exister :
 *   · deux masques en dégradé qui ne s'affichent que s'il reste du contenu du
 *     côté concerné — un dégradé permanent mentirait sur la fin de la liste ;
 *   · deux flèches sur les appareils à pointeur fin, désactivées en bout de
 *     course, avec un nom accessible fourni par l'appelant (i18n).

 * Mesures : `overflow-x: auto` + `overscroll-behavior-x: contain` empêchent la
 * page de partir latéralement ; `scroll-snap-type: x proximity` (et non
 * `mandatory`) aligne les puces sans jamais bloquer au milieu d'une lecture ;
 * `scroll-padding-inline` cale la première puce sous le masque.
 * ──────────────────────────────────────────────────────────────────────── */

export function ChipScroller({
  children,
  label,
  previousLabel,
  nextLabel,
  className,
  /** Aligne une puce active au centre à l'arrivée. */
  activeSelector = "[aria-current], [aria-pressed='true'], [data-active='true']",
}: {
  children: React.ReactNode;
  /** Nom accessible de la rangée (le titre de la section, en français). */
  label: string;
  /** Noms accessibles des deux flèches (i18n). */
  previousLabel: string;
  nextLabel: string;
  className?: string;
  activeSelector?: string;
}) {
  const scrollerRef = React.useRef<HTMLDivElement>(null);
  const [edge, setEdge] = React.useState({ start: false, end: false });
  /* `aria-controls` demande une cible identifiable : l'identifiant est engendré
   * par React (stable entre serveur et client) plutôt qu'écrit en dur, pour que
   * deux scrollers sur la même page ne se confondent pas. */
  const id = React.useId();
  const scrollerId = `${id}-scroller`;

  /* Un seul état, recalculé à la demande : « reste-t-il du contenu à gauche,
   * à droite ? ». Tolérance de 1 px pour les sous-pixels de Safari. */
  const measure = React.useCallback(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    setEdge({ start: el.scrollLeft > 1, end: max > 1 && el.scrollLeft < max - 1 });
  }, []);

  React.useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;

    /* Le calcul des bords ne dépend que de trois nombres : on le cale sur une
     * frame (`requestAnimationFrame`), pas sur chaque événement `scroll`. Un
     * glissement de doigt émet des dizaines d'événements par seconde ; sans ce
     * garde-fou, chacun relisait `scrollWidth` et provoquait un recalcule de
     * mise en page. Une frame au plus, et le défilement reste natif. */
    let frame = 0;
    const schedule = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        measure();
      });
    };

    el.addEventListener("scroll", schedule, { passive: true });

    /* `ResizeObserver` plutôt qu'un écouteur de redimensionnement de fenêtre :
     * la rangée change aussi de largeur quand le rail de filtres apparaît ou
     * qu'un texte passe à la ligne — pas seulement quand la fenêtre bouge. */
    const observer = new ResizeObserver(schedule);
    observer.observe(el);
    /* Les enfants sont mesurés à part : une puce dont le libellé s'allonge
     * (traduction, zoom texte) change la largeur du contenu, pas celle du
     * conteneur. */
    for (const child of Array.from(el.children)) observer.observe(child);

    measure();

    /* Arrivée sur la page : la puce active est ramenée au centre, sans
     * animation si le client a demandé de réduire les mouvements. */
    const active = el.querySelector<HTMLElement>(activeSelector);
    if (active) centerActiveChip(el, active);

    return () => {
      if (frame) cancelAnimationFrame(frame);
      el.removeEventListener("scroll", schedule);
      observer.disconnect();
    };
  }, [measure, activeSelector]);

  /* ── GLISSER À LA SOURIS ────────────────────────────────────────────────
   * Le défilement natif couvre le doigt, le trackpad et la molette ; il ne
   * couvre pas le glisser à la souris, qu'aucun navigateur n'implémente sur
   * un conteneur `overflow-x`. Sur un poste sans trackpad horizontal — un
   * poste de comptoir, typiquement — la rangée se réduisait donc à ses deux
   * flèches.
   *
   * Trois garde-fous :
   *   · seuil de 4 px avant de considérer que c'est un glissement, sinon un
   *     clic sur une puce se transforme en micro-défilement ;
   *   · une fois le seuil franchi, le clic suivant est neutralisé en capture
   *     — sinon relâcher la souris sur le lien voisin l'ouvre ;
   *   · `pointer: fine` uniquement : au doigt, le natif est meilleur. */
  const drag = React.useRef({ active: false, startX: 0, startLeft: 0, moved: false, pointerId: -1 });

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== "mouse" || event.button !== 0) return;
    const el = scrollerRef.current;
    if (!el || el.scrollWidth - el.clientWidth < 2) return;
    drag.current = { active: true, startX: event.clientX, startLeft: el.scrollLeft, moved: false, pointerId: event.pointerId };
    /* Les puces sont des LIENS : au premier mouvement, le navigateur démarre
     * son propre glisser-déposer de lien, qui annule la suite des événements
     * de pointeur. Mesuré : `pointermove` puis `dragstart`, et plus rien — le
     * scroller ne bougeait pas d'un pixel. On coupe le glisser natif pour la
     * durée de l'appui seulement, pas globalement. */
    const blockDrag = (dragEvent: DragEvent) => dragEvent.preventDefault();
    el.addEventListener("dragstart", blockDrag);
    const once = () => {
      el.removeEventListener("dragstart", blockDrag);
      el.removeEventListener("pointerup", once);
      el.removeEventListener("pointercancel", once);
    };
    el.addEventListener("pointerup", once, { once: true });
    el.addEventListener("pointercancel", once, { once: true });
  };

  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const state = drag.current;
    if (!state.active) return;
    const el = scrollerRef.current;
    if (!el) return;
    const delta = event.clientX - state.startX;
    if (!state.moved && Math.abs(delta) < 4) return;
    if (!state.moved) {
      state.moved = true;
      /* `preventDefault` sur le pointeur : sans lui, le navigateur démarre
       * une sélection de texte au premier mouvement, et c'est la sélection
       * qui gagne la souris — le scroller ne reçoit plus rien. */
      event.preventDefault();
      el.setPointerCapture(state.pointerId);
      el.style.scrollSnapType = "none";
      el.style.cursor = "grabbing";
      el.style.userSelect = "none";
    }
    el.scrollLeft = state.startLeft - delta;
  };

  const endDrag = () => {
    const el = scrollerRef.current;
    const state = drag.current;
    if (!state.active) return;
    if (el) {
      el.style.cursor = "";
      el.style.scrollSnapType = "";
      el.style.userSelect = "";
    }
    state.active = false;
    /* Le clic qui suit un vrai glissement ne doit pas ouvrir la puce
     * survolée : on l'avale en phase de capture, puis on rend la main. */
    if (state.moved) {
      const swallow = (clickEvent: MouseEvent) => {
        clickEvent.preventDefault();
        clickEvent.stopPropagation();
      };
      window.addEventListener("click", swallow, { capture: true, once: true });
      window.setTimeout(() => window.removeEventListener("click", swallow, { capture: true }), 0);
    }
  };

  const scrollByPage = (direction: -1 | 1) => {
    const el = scrollerRef.current;
    if (!el) return;
    /* 75 % de la largeur visible : on garde une puce d'amorce pour que l'œil
     * retrouve ses repères d'un saut à l'autre. */
    const behavior: ScrollBehavior = scrollBehavior();
    el.scrollBy({ left: direction * el.clientWidth * 0.75, behavior });
  };

  return (
    <div className={cn("relative", className)}>
      {/* Les masques sont posés sur une enveloppe, pas sur la zone qui défile :
       * un `mask-image` sur le scroller découperait aussi le texte. */}
      <div
        className={cn(
          /* `mask-repeat`/`mask-size` ne sont posés QUE lorsqu'un masque
           * existe : sur une enveloppe sans `mask-image`, il ne restait qu'un
           * `mask` partiel, et `getComputedStyle().maskImage` renvoyait un
           * dégradé fantôme. */
          (edge.start || edge.end) &&
            "[-webkit-mask-repeat:no-repeat] [mask-repeat:no-repeat] [mask-size:100%_100%]",
          edge.start && edge.end
            ? "[mask-image:linear-gradient(to_right,transparent,#000_2.5rem,#000_calc(100%-2.5rem),transparent)]"
            : edge.end
              ? "[mask-image:linear-gradient(to_right,#000_calc(100%-2.5rem),transparent)]"
              : edge.start
                ? "[mask-image:linear-gradient(to_right,transparent,#000_2.5rem)]"
                : "",
        )}
      >
        <div
          ref={scrollerRef}
          id={scrollerId}
          role="group"
          aria-label={label}
          /* Débord jusqu'au bord de l'écran sur téléphone : la puce suivante
           * dépasse à peine, ce qui SIGNALE qu'on peut faire glisser. La
           * gouttière est reprise en négatif puis rendue à l'intérieur. */
          className={cn(
            "no-scrollbar -mx-[var(--gutter)] flex snap-x snap-proximity gap-2 overflow-x-auto scroll-px-[var(--gutter)] px-[var(--gutter)] py-1",
            "[overscroll-behavior-x:contain] sm:mx-0 sm:px-0 sm:scroll-px-0",
          )}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onPointerLeave={endDrag}
        >
          {children}
        </div>
      </div>

      {/* Flèches : uniquement là où le survol existe vraiment, et uniquement
       * s'il y a quelque chose à atteindre. `hidden` (display:none) plutôt que
       * `invisible` — un bouton inatteignable ne doit pas rester dans l'ordre
       * de tabulation. */}
      {edge.start && (
        <ScrollArrow
          direction="previous"
          label={previousLabel}
          controls={scrollerId}
          onClick={() => scrollByPage(-1)}
        />
      )}
      {edge.end && (
        <ScrollArrow
          direction="next"
          label={nextLabel}
          controls={scrollerId}
          onClick={() => scrollByPage(1)}
        />
      )}
    </div>
  );
}

/* Bouton de défilement : 40 px, rond, posé à cheval sur le bord. Il n'apparaît
 * qu'au pointeur fin — au doigt, le glissement est le geste naturel et une
 * flèche ne ferait qu'encombrer 40 px de puces. La largeur du masque est
 * identique (2,5 rem = 40 px), donc la flèche ne recouvre jamais une puce
 * encore lisible. */
function ScrollArrow({
  direction,
  label,
  controls,
  onClick,
}: {
  direction: "previous" | "next";
  label: string;
  controls: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-controls={controls}
      /* `flex` simple, refermé par la garde `hidden` ci-dessous : l'inverse
       * (`hidden` + `…:flex`) n'émettait qu'un seul des deux états, le bouton
       * restait `display: none`. Deux règles explicites valent mieux qu'une
       * variante à laquelle on demande deux choses. */
      className={cn(
        "absolute top-1/2 flex size-10 -translate-y-1/2 items-center justify-center rounded-full border border-lin-300 bg-white/95 text-ardoise-700 shadow-[var(--shadow-card)] backdrop-blur-sm transition-colors hover:border-ardoise-900 hover:text-ardoise-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700 [@media(hover:none),(pointer:coarse)]:hidden",
        /* La flèche se cale EXACTEMENT sur la zone estompée par le masque
         * (2,5 rem = 40 px = `size-10`) : elle ne recouvre jamais une puce
         * encore lisible. La déborder de 12 px, comme au premier jet, coupait
         * le libellé suivant en plein mot. */
        direction === "previous" ? "left-0" : "right-0",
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

/* Recentrage de la puce active — SANS `scrollIntoView`.
 *
 * `element.scrollIntoView({ block: "nearest" })` agit sur TOUS les ancêtres
 * défilables, page comprise : une restauration de position ou un lien profond
 * pouvait donc ramener la page en haut pour centrer une puce. On calcule ici le
 * seul déplacement horizontal du conteneur, et rien d'autre. */
const centerActiveChip = (scroller: HTMLElement, chip: HTMLElement) => {
  const chipBox = chip.getBoundingClientRect();
  const box = scroller.getBoundingClientRect();
  const target = scroller.scrollLeft + (chipBox.left - box.left) - (box.width - chipBox.width) / 2;
  const max = scroller.scrollWidth - scroller.clientWidth;
  scroller.scrollTo({
    left: Math.max(0, Math.min(target, max)),
    behavior: scrollBehavior(),
  });
};
