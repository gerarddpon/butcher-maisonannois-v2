"use client";

import * as React from "react";
import type { Category } from "@/core/domain/catalog";
import Link from "next/link";
import { cn } from "@/shared/lib/cn";
import { env } from "@/core/config/env";
import { scrollBehavior } from "@/features/preferences/reduced-motion";
import { CategoryCard } from "./category-card";

/* ──────────────────────────────────────────────────────────────────────────
 * GRILLE DE RAYONS DU COMPTOIR — **une seule implémentation**
 * ────────────────────────────────────────────────────────────────────────
 * Elle était écrite deux fois : dans `CategoryRail` (accueil) et dans
 * `AllCategoriesGrid` (boutique). Deux jeux de classes, deux paliers, et une
 * divergence qui a fini par se voir — l'accueil à huit colonnes, la boutique à
 * quatre. Un palier de grille est une décision de **mise en page**, pas une
 * décision de route : le dupliquer garantit qu'il divergera de nouveau. Il vit
 * donc ici, et les deux pages le consomment, avec le même contenu (nom +
 * nombre de pièces, texte centré, une ligne + ellipse).
 *
 * ── PALIERS, DÉDUITS DES NOMS ET NON D'UN NOMBRE ROND ────────────────────
 *
 * Mesure de référence : à 1 440 px, une tuile à huit colonnes fait 129 px
 * utiles et le nom le plus long (« Volailles de notre abattoir ») en demande
 * 193. On ne peut donc pas descendre sous ~150 px sans que l'ellipse mange le
 * mot distinctif. Les paliers suivent cette contrainte, pas des seuils ronds :
 *
 *   < 768 px    CARROUSEL. Rail horizontal assumé, une rangée, flèches et
 *               compteur de position. Deux tuiles et demie visibles : la
 *               troisième, entamée, est l'affordance qui manquait avant.
 *   ≥ 768 px    4 colonnes, deux rangées — **inchangé**, c'est le palier
 *               tablette d'avant la révision.
 *   ≥ 1 280 px  8 colonnes — le palier historique de l'accueil, inchangé.
 *
 * Le repli sur deux rangées au-delà de 768 px n'est pas un pis-aller : à huit
 * rayons, quatre colonnes donnent exactement deux rangées pleines, sans
 * orphelin. C'était déjà le comportement avant cette passe, et il est
 * conservé tel quel — seule la plage mobile change ici.
 *
 * ── LE CARROUSEL EST UN VRAI CARROUSEL, PAS UN RAIL MUET ─────────────────
 *
 * Avant : une rangée qu'on pouvait faire glisser, sans le moindre indice.
 * Mesuré à 390 px, 2 tuiles visibles sur 8 et 790 px de contenu caché — rien
 * ne disait qu'il y avait une suite. Trois apports, tous accessibles :
 *
 *   · deux FLÈCHES de 44 px (cible tactile), présentes au doigt comme au
 *     curseur — contrairement au `ChipScroller` où elles sont réservées au
 *     pointeur fin, ici le rail est la seule navigation vers les rayons sur
 *     téléphone : les masquer au doigt retirerait le seul repère visible.
 *     Elles se désactivent (`disabled`, donc hors du parcours de tabulation
 *     utile) aux deux extrémités, et n'apparaissent pas du tout quand tout
 *     tient à l'écran ;
 *   · un COMPTEUR « 1–3 sur 8 » en texte, `aria-live="polite"`, qui dit la
 *     même chose que les flèches pour qui ne les voit pas. Les points de
 *     pagination ont été écartés : huit points pour un défilement continu
 *     promettent une pagination qui n'existe pas ;
 *   · un BORD ESTOMPÉ à droite (`mask-image`), qui montre qu'il y a une suite
 *     sans mentir quand on est arrivé au bout — le masque ne s'affiche que du
 *     côté où il reste du contenu, comme dans `ChipScroller`.
 *
 * Rien de tout cela n'est dessiné au-dessus de 768 px : les flèches et le
 * compteur sortent du DOM (`matchMedia`, pas `hidden`), sinon ils resteraient
 * dans l'ordre de tabulation d'une grille qui n'a rien à faire défiler.
 *
 * ── ACCESSIBILITÉ ────────────────────────────────────────────────────────
 * Défilement natif (`overflow-x: auto` + `overscroll-behavior-x: contain`) :
 * molette horizontale, trackpad, glissement inertiel et **Tab** fonctionnent
 * sans une ligne de JS. Les flèches ne sont qu'un raccourci ; le focus clavier
 * continue de parcourir les huit liens, et le navigateur les amène à l'écran
 * (`scroll-padding-inline` cale alors la tuile sous la gouttière). Aucun
 * `role="listbox"`, aucun piège de focus : la rangée reste une liste.
 * ──────────────────────────────────────────────────────────────────────── */

/* ══════════════════════════════════════════════════════════════════════════
 * RAYONS — UNE SEULE RANGÉE, TOUJOURS, QUEL QUE SOIT LE NOMBRE
 * ════════════════════════════════════════════════════════════════════════
 * L'ancienne version décidait du mode par une requête de média (768 px) :
 * sous 768 px un carrousel, au-dessus une grille qui repliait sur deux
 * rangées. Trois défauts en découlaient, et le troisième était le pire :
 *
 *   1. À 1 200 px, huit rayons ne tenaient pas sur une ligne et passaient à
 *      deux — c'est-à-dire un demi-écran de vide à droite sur la seconde.
 *   2. Le mode suivait la LARGEUR DE L'ÉCRAN, pas la place réellement
 *      disponible : dans une colonne étroite, la grille repliait sans que
 *      rien ne le signale.
 *   3. Ajouter un rayon au catalogue pouvait faire passer la section en
 *      carrousel ou en grille selon un seuil invisible.
 *
 * Le mode est donc décidé par une MESURE, et par elle seule :
 *
 *   largeur disponible ≥ n × minItemWidth + (n − 1) × gap   →  FIT, une
 *                                                               rangée, tuiles
 *                                                               centrées ;
 *   sinon                                                   →  CARROUSEL, une
 *                                                               rangée, défilement.
 *
 * `minItemWidth` est dérivé du contrat « au moins N tuiles à ~1 200 px » :
 *   min = (1200 − (N − 1) × gap) / N
 * ce qui donne 122 px avec les valeurs par défaut (9 tuiles, 12 px
 * d'espacement). La largeur n'est jamais recalculée depuis un nombre écrit
 * en dur : changer `categoryMinColumns1200` déplace le contrat ET la mesure.
 *
 * ── LE CTA « VOIR TOUT » N'EXISTE QU'EN CARROUSEL ────────────────────────
 * Il est ajouté APRÈS la décision de mode, et jamais compté dans le nombre de
 * rayons : sinon il provoquerait le débordement qu'il est censé résoudre.
 * En mode FIT, il n'apparaît pas — le lien « Tout le catalogue » au-dessus de
 * la section fait déjà ce travail, et deux fois la même action à vingt pixels
 * d'écart, c'est une hésitation, pas une affordance.
 * ──────────────────────────────────────────────────────────────────────── */

/** Seuil de bascule : on ne mesure qu'à partir de cette largeur utile.
 *  En dessous, la tuile serait trop petite pour que son nom tienne — le
 *  carrousel est alors le bon mode, sans avoir à le calculer. */
const MIN_FIT_WIDTH = 640;

export function CategoryGrid({
  categories,
  endHref = "/boutique",
  endLabel = "Voir tout",
}: {
  categories: Category[];
  /** Destination de la tuile terminale, en mode carrousel uniquement.
   *  Par défaut la même que le lien « Tout le catalogue » de la section. */
  endHref?: string;
  endLabel?: string;
}) {
  const railRef = React.useRef<HTMLUListElement>(null);
  const [mode, setMode] = React.useState<"fit" | "carousel">("fit");
  const [edge, setEdge] = React.useState({ start: false, end: false });
  const [range, setRange] = React.useState({ from: 1, to: 1 });

  const total = categories.length;
  const { categoryMinColumns1200: cols, categoryGapPx: gap } = env.listings;
  const minItem = Math.floor((1200 - (cols - 1) * gap) / cols);

  /* ── La décision de mode ────────────────────────────────────────────────
   * Elle se prend sur la largeur du CONTENEUR, pas de la fenêtre : c'est le
   * conteneur qui décide si les tuiles tiennent. `ResizeObserver` plutôt
   * qu'un écouteur de `resize`, parce qu'une barre latérale qui s'ouvre ne
   * change pas la fenêtre mais change la place.
   *
   * On attend aussi `document.fonts.ready` : la largeur des noms change
   * quand la police arrive, et décider avant, c'est décider sur du faux. */
  React.useEffect(() => {
    const el = railRef.current;
    if (!el) return;
    let frame = 0;

    const decide = () => {
      if (frame) cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        frame = 0;
        const available = el.clientWidth;
        /* En dessous du seuil, aucune mesure n'est nécessaire : le carrousel
         * est le seul mode où une tuile reste lisible. */
        if (available < MIN_FIT_WIDTH) {
          setMode("carousel");
          return;
        }
        const needed = total * minItem + (total - 1) * gap;
        setMode(available >= needed ? "fit" : "carousel");
      });
    };

    decide();
    const observer = new ResizeObserver(decide);
    observer.observe(el);
    void document.fonts?.ready.then(decide);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      observer.disconnect();
      el.removeEventListener("scroll", decide);
    };
  }, [total, minItem, gap]);

  /* ── Les bords, en carrousel seulement ───────────────────────────────── */
  const measureEdges = React.useCallback(() => {
    const el = railRef.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    setEdge({ start: el.scrollLeft > 1, end: max > 1 && el.scrollLeft < max - 1 });

    const box = el.getBoundingClientRect();
    const items = Array.from(el.children) as HTMLElement[];
    let first = 0;
    let last = 0;
    items.forEach((item, index) => {
      const r = item.getBoundingClientRect();
      const visible = Math.min(r.right, box.right) - Math.max(r.left, box.left);
      if (visible >= r.width * 0.6) {
        if (!first) first = index + 1;
        last = index + 1;
      }
    });
    setRange({ from: first || 1, to: last || 1 });
  }, []);

  React.useEffect(() => {
    if (mode !== "carousel") return;
    const el = railRef.current;
    if (!el) return;
    let frame = 0;
    const schedule = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        measureEdges();
      });
    };
    el.addEventListener("scroll", schedule, { passive: true });
    const observer = new ResizeObserver(schedule);
    observer.observe(el);
    for (const child of Array.from(el.children)) observer.observe(child);
    measureEdges();
    return () => {
      if (frame) cancelAnimationFrame(frame);
      el.removeEventListener("scroll", schedule);
      observer.disconnect();
    };
  }, [mode, measureEdges, total]);

  /* Amener la tuile focalisée entièrement à l'écran, au clavier. */
  const centerFocused = React.useCallback((target: HTMLElement) => {
    const el = railRef.current;
    if (!el) return;
    const item = target.closest("li");
    if (!item) return;
    const box = el.getBoundingClientRect();
    const r = item.getBoundingClientRect();
    if (r.left >= box.left - 1 && r.right <= box.right + 1) return;
    const delta = r.left - box.left - (box.width - r.width) / 2;
    el.scrollTo({ left: el.scrollLeft + delta, behavior: scrollBehavior() });
  }, []);

  const scrollByPage = (direction: -1 | 1) => {
    const el = railRef.current;
    if (!el) return;
    el.scrollBy({ left: direction * el.clientWidth * 0.8, behavior: scrollBehavior() });
  };

  const carousel = mode === "carousel";
  const showControls = carousel && total > 1;
  /* Le CTA terminal compte dans le compteur affiché : il fait partie de ce
   * qu'on fait défiler. Il n'est jamais compté dans `total`, qui reste le
   * nombre de RAYONS (la décision de mode et le libellé le lisent). */
  const trackCount = carousel ? total + 1 : total;

  if (total === 0) {
    return (
      <div className="rounded-lg border border-dashed border-lin-400 bg-lin-50 px-6 py-10 text-center">
        <p className="text-small font-semibold text-ardoise-900">Les rayons arrivent.</p>
        <p className="mx-auto mt-1 max-w-[46ch] text-small leading-relaxed text-ardoise-600">
          Le catalogue est en cours de mise en ligne. En attendant, le comptoir répond au téléphone et prépare les
          pièces à la demande.
        </p>
      </div>
    );
  }

  return (
    <div className="relative">
      <ul
        ref={railRef}
        role="list"
        onFocus={(event) => {
          if (carousel && (event.target as HTMLElement).matches(":focus-visible")) {
            centerFocused(event.target as HTMLElement);
          }
        }}
        className={cn(
          /* ── FIT : une rangée, tuiles centrées, jamais repliées ──────────
           * `auto-fit` + `minmax(0, 1fr)` : les tuiles se partagent la
           * largeur à parts égales. `justify-items` centre le contenu de
           * chaque tuile ; `justify-content: center` centre la rangée
           * elle-même quand elle est plus étroite que le conteneur (peu de
           * rayons), sans colonnes fantômes. */
          "grid grid-flow-col items-start justify-items-center gap-3",
          /* ── CARROUSEL : une rangée, défilement horizontal confiné ──────
           * La gouttière est reprise en négatif puis rendue à l'intérieur,
           * pour que la première tuile reste alignée sur le titre et que la
           * dernière tuile entamée signale la suite. */
          carousel
            ? "-mx-[var(--gutter)] flex snap-x snap-mandatory overflow-x-auto scroll-px-[var(--gutter)] px-[var(--gutter)] py-1 no-scrollbar [overscroll-behavior-x:contain]"
            : "",
        )}
        style={
          carousel
            ? undefined
            : { gridAutoColumns: `minmax(${minItem}px, 1fr)`, justifyContent: "center" }
        }
      >
        {categories
          .slice(0, 40)
          .map((category) => (
            <li
              key={category.slug}
              className={cn("min-w-0", carousel ? "w-[40%] max-w-[176px] shrink-0 snap-start" : "w-full")}
            >
              <CategoryCard category={category} align="center" tone="cream" variant="home" lines={1} />
            </li>
          ))}

        {/* ── La tuile terminale, en carrousel seulement ─────────────────── */}
        {carousel && (
          <li className="w-[40%] max-w-[176px] shrink-0 snap-start">
            <Link
              href={endHref}
              className="group flex h-full flex-col items-center justify-center gap-2 rounded-lg border border-ardoise-900 bg-ardoise-900 px-3 py-6 text-center text-lin-50 transition-colors hover:bg-ardoise-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700"
            >
              <span className="flex size-9 items-center justify-center rounded-full border border-lin-50/30 transition-transform group-hover:translate-x-0.5">
                <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                  <path d="M2.5 8h11M9 3.5 13.5 8 9 12.5" />
                </svg>
              </span>
              <span className="text-small font-semibold">{endLabel}</span>
              <span className="text-caption text-lin-300">Tout le catalogue</span>
            </Link>
          </li>
        )}
      </ul>

      {showControls && (
        <p className="absolute bottom-1 left-1 text-[0.75rem] tabular-nums text-ardoise-500 bg-lin-50/80 px-2 py-0.5 rounded backdrop-blur-sm" aria-live="polite" aria-atomic="true">
          <span className="sr-only">Rayons visibles : </span>
          {range.from}–{range.to} sur {trackCount}
        </p>
      )}

      {/* Flèches absolument positionnées sur la grille : centrées verticalement sur
       * les tuiles, sans hauteur supplémentaire. Masque de bordure du côté où
       * il reste du contenu. */}
      {showControls && edge.start && (
        <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-0 w-12 bg-gradient-to-r from-lin-50 to-transparent" />
      )}
      {showControls && edge.end && (
        <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 w-12 bg-gradient-to-l from-lin-50 to-transparent" />
      )}
      {showControls && (
        <RailArrow
          direction="previous"
          label="Rayons précédents"
          disabled={!edge.start}
          onClick={() => scrollByPage(-1)}
          className="absolute top-1/2 -translate-y-1/2 left-0"
        />
      )}
      {showControls && (
        <RailArrow
          direction="next"
          label="Rayons suivants"
          disabled={!edge.end}
          onClick={() => scrollByPage(1)}
          className="absolute top-1/2 -translate-y-1/2 right-0"
        />
      )}
    </div>
  );
}

/* Flèche du rail : 44 px — la cible tactile demandée par la maison, et non les
 * 40 px du `ChipScroller`, parce qu'ici le bouton est une commande principale
 * de la rangée et non un appoint de pointeur fin. Posée en absolu sur le rail,
 * centrée verticalement sur les tuiles, sans hauteur supplémentaire. Désactivée
 * en bout de course, elle reste visible (le rail ne « saute » pas d'un état à
 * l'autre) mais sort du parcours de tabulation, et son opacité dit l'état sans
 * le texte. */
function RailArrow({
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
      className={cn(
        "absolute top-1/2 flex size-11 -translate-y-1/2 items-center justify-center rounded-full border border-lin-400 bg-white text-ardoise-800 shadow-[0_1px_2px_rgba(18,19,22,0.06)] transition-[color,border-color,opacity] duration-200",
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
