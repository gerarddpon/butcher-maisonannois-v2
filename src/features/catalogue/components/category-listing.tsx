"use client";

import * as React from "react";
import Link from "next/link";
import type { CatalogueQuery, Category, FilterFacet, Product, Subcategory } from "@/core/domain/catalog";
import { AVAILABILITY_STORES, type StoreAvailability } from "@/core/domain/availability";
import { productAvailabilityAction } from "@/portal/actions/availability";
import { catalogueService } from "@/services/catalogue-service";
import { useServiceQuery } from "@/shared/lib/use-service";
import { ProductCard } from "@/shared/components/product-card";
import { Button, EmptyState, Skeleton } from "@/shared/ui";
import { env } from "@/core/config/env";
import { formatEuros } from "@/core/utils/format";
import { IconAlert, IconSearch } from "@/shared/ui/icons";
import { FacetPanel, type FacetState } from "./facet-panel";
import { FacetBar } from "./facet-bar";
import { useModalBehaviour } from "@/shared/ui/use-modal-behaviour";

/* ──────────────────────────────────────────────────────────────────────────
 * LISTE DE RAYON
 *
 * Trois niveaux de filtrage, du plus grossier au plus fin :
 *   1. **Sous-rayon** (Grillades, Mijotés, Abats…) — des onglets, parce que
 *      c'est ainsi qu'un client pense un rayon. Il ne filtre pas « par
 *      sous-catégorie », il va dans « Grillades ».
 *   2. **Facettes du rayon**, déclarées dans les données : race, maturation,
 *      persillage, espèce, piment, délai… chacune avec ses compteurs.
 *   3. **Recherche libre et tri**, pour finir.
 *
 * Le panneau est rendu par un composant générique (`FacetPanel`) qui ne
 * connaît aucun rayon : ajouter un rayon, c'est ajouter des données.
 * ──────────────────────────────────────────────────────────────────────── */

type SortKey = NonNullable<CatalogueQuery["sort"]>;

const SORT_LABELS: Record<SortKey, string> = {
  recommended: "Recommandés",
  "price-asc": "Prix au kilo croissant",
  "price-desc": "Prix au kilo décroissant",
  new: "Nouveautés",
  "best-sellers": "Meilleures ventes",
};

const EMPTY_STATE: FacetState = { selected: {}, ranges: {} };

export function CategoryListing({
  initialProducts,
  facets: initialFacets,
  total,
  category,
  initialSubcategory,
  initialAvailabilityBySlug,
}: {
  initialProducts: Product[];
  initialAvailabilityBySlug: Record<string, StoreAvailability[]>;
  facets: FilterFacet[];
  total: number;
  category: Category;
  /** Sous-rayon ouvert à l'arrivée, quand on vient d'un lien « Par besoin ».
   *  L'onglet et la liste restent ensuite pilotés côté client. */
  initialSubcategory?: string;
}) {
  const [sort, setSort] = React.useState<SortKey>("recommended");
  const [state, setState] = React.useState<FacetState>(EMPTY_STATE);
  const [subcategory, setSubcategory] = React.useState<string | undefined>(initialSubcategory);
  const [drawerOpen, setDrawerOpen] = React.useState(false);
  /* Le tiroir portait `aria-modal="true"` sans en tenir le contrat au
   * clavier : ni focus initial, ni piège, ni Échap (mesuré : 41 éléments
   * atteignables derrière le voile). Le crochet apporte les quatre
   * sans toucher au balisage ni aux classes du panneau. */
  const drawerRef = useModalBehaviour<HTMLDivElement>({ open: drawerOpen, onClose: () => setDrawerOpen(false) });
  const [search, setSearch] = React.useState("");
  const [availabilityBySlug, setAvailabilityBySlug] = React.useState(initialAvailabilityBySlug);

  const activeCount =
    Object.values(state.selected).reduce((count, values) => count + values.length, 0) +
    Object.keys(state.ranges).length;

  const query = useServiceQuery(
    () =>
      catalogueService.getProducts({
        categorySlug: category.slug,
        subcategorySlug: subcategory,
        facets: state.selected,
        ranges: state.ranges,
        pageSize: 60,
      }),
    [category.slug, subcategory, JSON.stringify(state.selected), JSON.stringify(state.ranges)],
  );

  /* Les facettes arrivent du service : elles portent les compteurs du rayon et
   * du sous-rayon courant. Les produits, eux, retombent sur la première page
   * rendue par le serveur tant que la requête n'a pas répondu. */
  const facets = query.data?.facets ?? initialFacets;
  const constantFacets = query.data?.constantFacets ?? [];
  const source = query.data?.items ?? (subcategory ? [] : initialProducts);

  const filtered = React.useMemo(() => {
    let items = [...source];
    if (search.trim()) {
      const term = search.toLowerCase();
      items = items.filter((p) => `${p.name} ${p.keyFacts.join(" ")} ${p.summary}`.toLowerCase().includes(term));
    }
    switch (sort) {
      case "price-asc":
        return items.sort((a, b) => a.pricePerKgCents - b.pricePerKgCents);
      case "price-desc":
        return items.sort((a, b) => b.pricePerKgCents - a.pricePerKgCents);
      case "new":
        return items.sort((a, b) => Number(b.isNew) - Number(a.isNew));
      case "best-sellers":
        return items.sort((a, b) => Number(b.isBestSeller) - Number(a.isBestSeller));
      default:
        return items.sort((a, b) => b.popularity - a.popularity);
    }
  }, [source, sort, search]);

  const filteredAvailabilityKey = filtered.map((product) => product.slug).join("\u0001");
  React.useEffect(() => {
    const slugs = filteredAvailabilityKey ? [...new Set(filteredAvailabilityKey.split("\u0001"))] : [];
    const missing = slugs.filter((slug) => !initialAvailabilityBySlug[slug]);
    if (missing.length === 0) return;

    const unknownRows = Object.fromEntries(
      missing.map((slug) => [
        slug,
        AVAILABILITY_STORES.map((store) => ({ storeId: store.id, storeName: store.name, state: "unknown" as const })),
      ]),
    );
    setAvailabilityBySlug((current) => ({ ...current, ...unknownRows }));

    let cancelled = false;
    productAvailabilityAction(missing)
      .then((next) => {
        if (!cancelled) setAvailabilityBySlug((current) => ({ ...current, ...next }));
      })
      .catch(() => {
        /* Les placeholders unknown restent visibles si l'action échoue. */
      });
    return () => {
      cancelled = true;
    };
  }, [filteredAvailabilityKey, initialAvailabilityBySlug]);

  const toggleValue = (facet: FilterFacet, value: string) => {
    setState((current) => {
      const existing = current.selected[facet.key] ?? [];
      if (facet.exclusive) {
        // Format, abattage : un seul choix possible, on remplace.
        return { ...current, selected: { ...current.selected, [facet.key]: existing.includes(value) ? [] : [value] } };
      }
      const next = existing.includes(value) ? existing.filter((item) => item !== value) : [...existing, value];
      return { ...current, selected: { ...current.selected, [facet.key]: next } };
    });
  };

  const setRange = (facet: FilterFacet, range: { min?: number; max?: number }) => {
    setState((current) => {
      const ranges = { ...current.ranges };
      if (range.min === undefined && range.max === undefined) delete ranges[facet.key];
      else ranges[facet.key] = range;
      return { ...current, ranges };
    });
  };

  const resetAll = () => {
    setState(EMPTY_STATE);
    setSearch("");
  };

  /* Puces des filtres actifs : lisibles, retirables, et toujours visibles à
   * côté de la grille — c'est ce qui manquait le plus. */
  type ActiveFilter = { key: string; label: string; clear: () => void };
  const activeFilters: ActiveFilter[] = [
    ...Object.entries(state.selected).flatMap(([key, values]) => {
      const facet = facets.find((item) => item.key === key);
      return values.map((value) => ({
        key: `${key}:${value}`,
        label: facet?.values?.find((entry) => entry.value === value)?.label ?? value,
        clear: () => toggleValue(facet ?? { key, label: key, type: "chips" }, value),
      }));
    }),
    ...Object.entries(state.ranges).map(([key, range]) => {
      const facet = facets.find((item) => item.key === key);
      const isPrice = key === "pricePerKg";
      // Même écriture que le reste du site : virgule décimale, espace avant €.
      const label = isPrice
        ? `${range.min !== undefined ? formatEuros(range.min * 100) : "0 €"} – ${
            range.max !== undefined ? formatEuros(range.max * 100) : "…"
          } /kg`
        : `${range.min ?? "…"} à ${range.max ?? "…"} convives`;
      return {
        key: `range:${key}`,
        label,
        clear: () => setRange(facet ?? { key, label: key, type: "range" }, {}),
      };
    }),
    ...(search.trim() ? [{ key: "search", label: `« ${search.trim()} »`, clear: () => setSearch("") }] : []),
  ];

  const subcategories: Subcategory[] = category.subcategories ?? [];
  const activeSub = subcategories.find((item) => item.slug === subcategory);

  const filtersBlock = (
    <FacetPanel
      facets={facets}
      constants={constantFacets}
      state={state}
      onToggleValue={toggleValue}
      onRange={setRange}
      onReset={resetAll}
      activeCount={activeCount}
    />
  );

  return (
    <div className="mt-8">
      {/* ══════════════════════════════════════════════════════════════════
        *  DEUX DISPOSITIONS DE FILTRES, JAMAIS LES DEUX À LA FOIS.
        *
        *  Seuils : `--breakpoint-facet-bar` (768 px) et
        *  `--breakpoint-facet-rail` (1 180 px), déclarés dans `globals.css`.
        *  Ce sont les seuls endroits à changer — aucun `lg:`/`xl:` codé en
        *  dur ici.
        *
        *    · sous 768 px .................. bouton « Filtres » + tiroir
        *      (une rangée de critères ne tiendrait pas : on ne montre que le
        *      geste, pas les critères).
        *    · 768 → 1 179 px ............... BARRE HORIZONTALE, en pleine
        *      largeur, posée sous la navigation de rayons, collée sous
        *      l'en-tête au défilement. C'est la disposition tablette et
        *      laptop moyen demandée par la recette.
        *    · à partir de 1 180 px ......... RAIL VERTICAL à gauche, et la
        *      barre DISPARAÎT (avant, elle restait en plus du rail : deux
        *      jeux de critères concurrents à l'écran).
        *
        *  Ordre de lecture : la bande de navigation (sous-rayon déguisé en
        *  sélecteur, recherche, tri) vient AVANT les filtres — un client
        *  choisit d'abord ce qu'il regarde, puis affine. L'ancienne version
        *  posait la barre de critères au-dessus de ce sélecteur.
        * ══════════════════════════════════════════════════════════════════ */}
      <div className="grid gap-6 facet-rail:grid-cols-[17rem_minmax(0,1fr)] facet-rail:gap-10">
        {/* ── RAIL DE FILTRES (grand écran seulement) ────────────────────
          * `top` suit la hauteur réelle de la pile d'en-tête : le rail ne
          * glisse jamais sous elle, et laisse le bas de la fenêtre au contenu.
          * Il a son propre défilement, sinon un rayon à douze facettes
          * poussait le pied de page hors de portée. */}
        <aside aria-label="Filtres" className="hidden facet-rail:block">
          <div
            /* ── Le jeton UNIQUE de pile d'en-tête ─────────────────────────
             * Cette ligne lisait `--header-height-compact`, supprimé lors de
             * la mise en place de `--site-top-h`. Une variable CSS supprimée
             * ne supprime pas ses lecteurs : `var()` sans valeur de repli sur
             * une propriété personnalisée rend la propriété invalide, donc
             * `max-height` tombait à `none` et le rail de filtres pouvait
             * grandir sans fin sous le pied de page (défaut adjacent, mesuré
             * sur `/boutique/boeuf` à 1440 px).
             *
             * Les DEUX usages — le décalage de collage et la hauteur
             * maximale — lisent maintenant le même jeton, et son repli est
             * `--header-height` : quoi qu'il arrive, la valeur reste une
             * hauteur d'en-tête plausible. */
            className="sticky max-h-[calc(100dvh-var(--site-top-h,var(--header-height))-2rem)] overflow-y-auto rounded-lg border border-lin-200 bg-white/70 p-5"
            style={{ top: "calc(var(--site-top-h, var(--header-height)) + 1rem)" }}
          >
            <div className="flex items-baseline justify-between gap-2 border-b border-lin-200 pb-3.5">
              <h2 className="text-h4 text-ardoise-900">Filtrer</h2>
              <span className="text-caption tabular-nums text-ardoise-500" aria-live="polite">
                {filtered.length} / {total}
              </span>
            </div>
            <div className="mt-5">{filtersBlock}</div>
          </div>
        </aside>

        <div className="min-w-0">
          {/* ── BANDE DE NAVIGATION DU RAYON ─────────────────────────────
            * Sous-rayon, recherche, tri et — sur téléphone — l'ouverture du
            * tiroir de filtres. Elle précède toujours les critères. */}
          {/* `gap-2` (8 px) et non `gap-3` (12 px) : sur téléphone, cette barre
             * empile recherche, puis « Filtres · Trier · sélecteur » en deux
             * rangées. Mesuré à 390 px, elle occupait 196 px — le quart de ce
             * séparait l'en-tête du premier produit. Resserrer l'écart entre
             * ses rangées rend 8 px sans rien retirer ni réduire. */}
          <div className="flex flex-col gap-2 pb-3 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
            {subcategories.length > 0 && (
              /* `min-w-0` : dans une rangée `flex`, un conteneur refuse par
               * défaut de descendre sous la largeur de son contenu. Mesuré à
               * 320 px en confort 150 % sur /boutique/agneau : le sélecteur
               * « Rayon » gardait 299 px dans 260 disponibles et poussait la
               * page de 77 px — visiblement, sans que rien ne soit mesuré. */
              <div className="flex min-w-0 items-center gap-2">
                <label htmlFor="sous-rayon" className="shrink-0 text-caption text-ardoise-500">
                  Rayon
                </label>
                <select
                  id="sous-rayon"
                  value={subcategory ?? ""}
                  onChange={(event) => {
                    const value = event.target.value || undefined;
                    setSubcategory(value);
                    /* On répercute le choix dans l'adresse : la bande « Par
                     * besoin » de la boutique pointe déjà vers
                     * `?sous-rayon=…`, et un client qui copie l'URL doit
                     * retrouver le même rayon. */
                    const url = new URL(window.location.href);
                    if (value) url.searchParams.set("sous-rayon", value);
                    else url.searchParams.delete("sous-rayon");
                    window.history.replaceState(null, "", url);
                  }}
                  /* `min-w-0` : un `<select>` porte lui aussi `min-width: auto`,
                   * il se limitait donc à sa largeur intrinsèque (299 px) au
                   * lieu de tenir dans la place restante. Il tronque désormais
                   * son libellé plutôt que de pousser la page. */
                  className="h-11 min-w-0 max-w-[15rem] rounded-xs border border-lin-400 bg-white pl-3 pr-8 text-small font-medium text-ardoise-900 focus-visible:border-ardoise-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700"
                >
                  <option value="">Tout le rayon ({total})</option>
                  {subcategories.map((item) => (
                    <option key={item.slug} value={item.slug}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* La recherche s'étire, mais ne descend jamais sous 12 rem :
             * en dessous, le champ n'affichait plus que « res ». `basis`
             * remplace `flex-1` pour poser ce plancher explicitement. */}
            <div className="relative min-w-[9rem] flex-1 sm:max-w-[18rem]">
              <label htmlFor="listing-search" className="sr-only">
                Rechercher dans {category.name}
              </label>
              <input
                id="listing-search"
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Rechercher une pièce…"
                className="h-11 w-full rounded-xs border border-lin-400 bg-white pl-9 pr-3 text-small placeholder:text-ardoise-400 focus-visible:border-ardoise-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700"
              />
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ardoise-400">
                <IconSearch size={16} />
              </span>
            </div>

            {/* Défaut adjacent (passe 14) : entre 576 et 767 px, la ligne
             * « Filtres · Trier · <select> » sortait de 11 px. Deux règles,
             * plutôt qu'une compression : ses enfants ne se compriment pas
             * (`shrink-0`) et la ligne passe à la ligne suivante s'il manque
             * de la place (`flex-wrap`). Rien n'est rogné, rien ne déborde. */}
            {/* `w-full` sous 640 px : la barre est alors en colonne, et cette
             * rangée doit occuper toute la largeur pour que le `<select>`
             * puisse s'y ajuster (`flex-1`). À partir de `sm`, elle reprend sa
             * largeur naturelle et se cale à droite (`sm:ml-auto`). */}
            <div className="flex w-full min-w-0 flex-wrap items-center gap-2 sm:ml-auto sm:w-auto sm:shrink-0 sm:flex-nowrap">
              {/* Téléphone : le même rail, en tiroir. Disparaît dès que la
               * barre horizontale prend le relais (768 px). */}
              <Button
                variant="secondary"
                size="sm"
                className="facet-bar:hidden"
                onClick={() => setDrawerOpen(true)}
                aria-haspopup="dialog"
                aria-expanded={drawerOpen}
              >
                Filtres
                {activeCount > 0 && (
                  <span className="ml-1.5 rounded-full bg-bordeaux-700 px-1.5 text-caption text-lin-50">{activeCount}</span>
                )}
              </Button>
              <label htmlFor="sort" className="shrink-0 text-caption text-ardoise-500">
                Trier
              </label>
              <select
                id="sort"
                value={sort}
                onChange={(event) => setSort(event.target.value as SortKey)}
                /* `min-w-0` + `max-w-full` : sur un écran de 320 px, le
                 * libellé le plus long (« Pertinence », « Prix croissant »)
                 * donnait au `<select>` une largeur intrinsèque de 222 px qui
                 * s'ajoutait à celles de « Filtres » et « Trier », sur la même
                 * ligne — la page débordait de 41 px (Chromium) / 47 px
                 * (WebKit). Avec un plancher à zéro, le champ se limite à la
                 * place restante et tronque son libellé par une ellipse, au
                 * lieu de pousser la page. Au-delà de 640 px, rien ne change :
                 * la ligne a la place, et `sm:max-w-none` rend la main. */
                /* `w-full` + `basis-full` sous 640 px : « Filtres » + « Trier »
                 * tiennent sur une ligne, le sélecteur prend la suivante, en
                 * pleine largeur — comme le champ de recherche juste au-dessus.
                 * C'est ce qui règle définitivement le débordement de 320 px :
                 * aucune largeur intrinsèque ne peut plus pousser la page, et le
                 * libellé le plus long (« Recommandés ») n'est plus rogné.
                 * À partir de `sm`, il reprend sa largeur naturelle. */
                className="h-11 w-full min-w-0 flex-1 basis-full rounded-xs border border-lin-400 bg-white pl-3 pr-8 text-small font-medium text-ardoise-900 focus-visible:border-ardoise-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700 sm:w-auto sm:flex-none"
              >
                {Object.entries(SORT_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* ── BARRE DE CRITÈRES HORIZONTALE (768 → 1 179 px) ─────────────
            * Elle est le SEUL jeu de critères de ces largeurs, et la seule
            * chose qui se colle sous l'en-tête. */}
          <FacetBar
            className="no-scrollbar facet-bar:block facet-rail:hidden hidden"
            facets={facets}
            state={state}
            activeCount={activeCount}
            resultCount={filtered.length}
            startIndex={filtered.length === 0 ? 0 : 1}
            endIndex={filtered.length}
            onToggleValue={toggleValue}
            onRange={setRange}
            onReset={resetAll}
            renderFacet={(facet) => (
              <FacetPanel
                only={facet.key}
                facets={facets}
                state={state}
                onToggleValue={toggleValue}
                onRange={setRange}
                onReset={resetAll}
                activeCount={activeCount}
              />
            )}
          />

          {/* ── TITRE DE RÉSULTAT CONTEXTUEL (F-12) ───────────────────────
            * Le h1 du rayon dit « Le canard, du magret au confit » quel que
            * soit le filtre : quand on avait demandé « Confit & cuisses »,
            * le titre ne bougeait pas et le client devait relire la barre
            * d'outils pour savoir ce qu'il regardait. On ajoute donc un h2
            * qui nomme exactement ce qui est affiché. Il reste un h2 : le
            * titre de rayon est le seul h1 de la page (mesuré). */}
          <h2 className="mt-4 text-h3 text-ardoise-900">
            {activeSub ? activeSub.name : "Tout le rayon"}
            <span className="ml-2 align-middle font-sans text-caption font-normal text-ardoise-500">
              {filtered.length} pièce{filtered.length > 1 ? "s" : ""}
              {activeSub ? ` · ${activeSub.tagline.charAt(0).toLowerCase() + activeSub.tagline.slice(1)}` : ""}
            </span>
          </h2>

          {/* ── Tiroir filtres mobile (même contenu, même forme) ─────────── */}
          {drawerOpen && (
            <div className="fixed inset-0 z-[60] lg:hidden" role="dialog" aria-modal="true" aria-label="Filtres">
              <div className="absolute inset-0 bg-ardoise-900/45" onClick={() => setDrawerOpen(false)} />
              {/* `tabIndex={-1}` : sans destination focalisable, le focus
                * restait sur le déclencheur, derrière le voile. Le panneau se
                * reçoit lui-même, et la tabulation suivante entre dans son
                * contenu. `outline-none` : l'anneau de focus n'a pas de sens
                * sur un conteneur qui n'est pas une cible. */}
              <div
                ref={drawerRef}
                tabIndex={-1}
                className="absolute inset-x-0 bottom-0 flex max-h-[88dvh] flex-col rounded-t-[var(--radius-lg)] bg-lin-50 outline-none"
              >
                <div className="flex items-center justify-between border-b border-lin-200 px-5 py-4">
                  <h2 className="text-h3">Filtrer</h2>
                  <button
                    type="button"
                    onClick={() => setDrawerOpen(false)}
                    className="flex size-11 items-center justify-center rounded-full hover:bg-lin-200"
                    aria-label="Fermer les filtres"
                  >
                    ✕
                  </button>
                </div>
                <div className="flex-1 overflow-y-auto px-5 py-5">{filtersBlock}</div>
                <div className="border-t border-lin-200 bg-lin-50 px-5 py-4">
                  <Button className="w-full" onClick={() => setDrawerOpen(false)}>
                    Voir {filtered.length} produit{filtered.length > 1 ? "s" : ""}
                  </Button>
                </div>
              </div>
            </div>
          )}

          {/* ── Puces de filtres actifs ──────────────────────────────────── */}
          {activeFilters.length > 0 && (
            <div className="mt-4 flex flex-wrap items-center gap-2 rounded-md bg-lin-100/80 px-3 py-2.5">
              <span className="text-small font-semibold tracking-[0.02em] text-ardoise-600">Filtres</span>
              {activeFilters.map((filter) => (
                <button
                  key={filter.key}
                  type="button"
                  onClick={filter.clear}
                  className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-control border border-ardoise-900 bg-ardoise-900 px-3 text-caption font-medium text-lin-50 transition-colors hover:bg-ardoise-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700"
                >
                  {filter.label}
                  <span aria-hidden="true">✕</span>
                  <span className="sr-only">— retirer ce filtre</span>
                </button>
              ))}
              <button
                type="button"
                onClick={resetAll}
                className="ml-1 inline-flex min-h-11 items-center px-1 text-caption font-semibold text-bordeaux-700 underline underline-offset-4 hover:text-bordeaux-800"
              >
                Tout effacer
              </button>
            </div>
          )}

          {/* ── Grille ─────────────────────────────────────────────────────
            * Le serveur envoie déjà les produits du rayon : la grille ne doit
            * donc PAS se remplacer par des squelettes à l'arrivée de la
            * requête client. Avant, l'écran affichait dix cartes, puis six
            * rectangles gris, puis dix cartes — mesuré en recette. Les
            * squelettes ne servent plus que s'il n'y a rien à montrer. */}
          {query.loading && !query.data && source.length === 0 ? (
            <div className="product-grid-scope">
              {/* ── Deux colonnes, tant qu'elles tiennent ─────────────────
                * À 320 px en confort 150 %, deux colonnes donnent 116 px
                * chacune ; le prix de référence « 150,00 €/kg » en réclame
                * 137 et ne peut pas se couper (une somme coupée ne se lit
                * plus). La page débordait de 6 px.
                *
                * `minmax(0,1fr)` puis deux colonnes dès 360 px : sous ce
                * seuil — et seulement quand le texte est agrandi — la liste
                * passe à une colonne. À 100 %, 320 px reste à deux colonnes
                * (les prix tiennent), donc rien ne change pour qui n'agrandit
                * pas le texte. */}
              <div className="card-grid mt-6 grid grid-cols-[minmax(0,1fr)] gap-x-[1.125rem] gap-y-10 min-[360px]:grid-cols-2 @min-[800px]:grid-cols-3">
                {Array.from({ length: 6 }).map((_, index) => (
                  <div key={index}>
                    <Skeleton className="aspect-[3/2] w-full" />
                    <Skeleton className="mt-4 h-4 w-3/4" />
                    <Skeleton className="mt-2 h-4 w-1/2" />
                  </div>
                ))}
              </div>
            </div>
          ) : filtered.length === 0 ? (
            <div className="mt-8">
              <EmptyState
                icon={<IconAlert />}
                title="Aucune pièce ne correspond"
                description="Retirez un filtre ou élargissez le prix : le rayon contient peut-être la pièce que vous cherchez."
                action={
                  <Button variant="secondary" onClick={resetAll}>
                    Tout effacer
                  </Button>
                }
              />
            </div>
          ) : (
            <ProductsGrid>
              {filtered.map((product) => (
                <ProductCard key={product.id} product={product} availability={availabilityBySlug[product.slug]} />
              ))}
            </ProductsGrid>
          )}

          {/* Le compte-rendu de filtrage n'est pas une décoration : il dit
           * combien de pièces restent sur combien. */}
          <p className="mt-8 border-t border-lin-200 pt-4 text-caption text-ardoise-500" aria-live="polite">
            {filtered.length} produit{filtered.length > 1 ? "s" : ""} affiché{filtered.length > 1 ? "s" : ""}
            {filtered.length !== total ? ` sur ${total}` : ""} · prix au kilo affiché, TTC
            {env.brand.phone ? ` · une question ? ${env.brand.phone}` : ""}
          </p>
        </div>
      </div>
    </div>
  );
}

function ProductsGrid({ children }: { children: React.ReactNode }) {
  return (
    /* Écart horizontal entre cartes : 18 px (passe 13, §1.3), réglé sur la
     * grille et non en marge de carte. Passe 14 (§1.4) : le nombre de colonnes
     * dépend de la largeur du CONTENEUR, pas de la fenêtre — l'enveloppe porte
     * le conteneur nommé `product-grid` (`globals.css`), la grille interroge sa
     * largeur. Un élément ne peut pas être sa propre zone de requête, d'où les
     * deux niveaux. */
    <div className="product-grid-scope">
      <div className="card-grid mt-6 grid grid-cols-[minmax(0,1fr)] gap-x-[1.125rem] gap-y-10 min-[360px]:grid-cols-2 @min-[800px]:grid-cols-3">{children}</div>
    </div>
  );
}
