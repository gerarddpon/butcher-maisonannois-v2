import { http, simulateLatency } from "./http/client";
import { isMock } from "@/core/config/env";
import type {
  Category,
  CatalogueQuery,
  CatalogueResult,
  FilterFacet,
  Product,
} from "@/core/domain/catalog";
import { mockCategories } from "@/mocks/data/categories";
import { mockProducts } from "@/mocks/data/products";
import { extraProducts } from "@/mocks/data/products-extra";
import { buildCategoryFacets, isDegenerateFacet, matchesFacets } from "@/mocks/facet-engine";
import { defaultFilters } from "@/mocks/data/facets";

/** Façade catalogue. Les composants ne connaissent que cette interface. */
export interface CatalogueService {
  getCategories(): Promise<Category[]>;
  getCategory(slug: string): Promise<Category | null>;
  getProducts(query?: CatalogueQuery): Promise<CatalogueResult>;
  getProduct(slug: string): Promise<Product | null>;
  getFeatured(limit?: number): Promise<Product[]>;
  getExceptional(): Promise<Product[]>;
  getBundles(): Promise<Product[]>;
  search(term: string): Promise<Product[]>;
  getFacets(): Promise<FilterFacet[]>;
}

/* Le catalogue complet : les fiches d'origine et les extensions. L'ordre de
 * `popularity` fait le tri par défaut, l'ordre du tableau n'importe pas. */
const ALL_PRODUCTS: Product[] = [...mockProducts, ...extraProducts];

/* ── Comparer des mots que le clavier ne sait pas taper ───────────────────
 *
 * Mesuré : taper « boeuf » renvoyait « Aucune pièce ne correspond », alors que
 * le catalogue vend six pièces de bœuf. Idem pour « cote » — le circonflexe de
 * « côte » n'est pas sur le clavier d'un client pressé, et « œ » n'a pas de
 * touche du tout sur un clavier AZERTY ordinaire.
 *
 * La recherche comparait des chaînes brutes (`toLowerCase().includes()`), donc
 * `boeuf` ≠ `bœuf` et `cote` ≠ `côte`. Deux corrections, dans cet ordre :
 *
 *   1. `normalize("NFD")` sépare les lettres de leurs accents, et la plage
 *      U+0300–U+036F retire les diacritiques : `côte` → `cote`, `pâté` → `pate`.
 *   2. La ligature `œ` n'est PAS décomposée par NFD (ce n'est pas une lettre
 *      accentuée, c'est une lettre à part entière) : on la remplace
 *      explicitement, ainsi que `æ`, avant la normalisation.
 *
 * On normalise les DEUX côtés — la requête et le contenu — pour que la
 * comparaison reste symétrique : « bœuf » tapé avec la ligature doit trouver
 * une fiche écrite « boeuf », si elle existait.
 *
 * La casse et les espaces multiples sont traités au passage : «  Côte  DE
 * bœuf » et « cote de boeuf » doivent donner le même résultat.
 */
const fold = (text: string): string =>
  text
    .replace(/œ/gi, "oe")
    .replace(/æ/gi, "ae")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

const matchesSearch = (product: Product, term: string): boolean => {
  const t = fold(term);
  if (!t) return true;
  return fold(
    [product.name, product.breed ?? "", product.summary, product.keyFacts.join(" ")].join(" "),
  ).includes(t);
};

const sortProducts = (items: Product[], sort: CatalogueQuery["sort"]): Product[] => {
  const copy = [...items];
  switch (sort) {
    case "price-asc":
      return copy.sort((a, b) => (a.pricePerKgCents || a.unitPriceCents || 0) - (b.pricePerKgCents || b.unitPriceCents || 0));
    case "price-desc":
      return copy.sort((a, b) => (b.pricePerKgCents || b.unitPriceCents || 0) - (a.pricePerKgCents || a.unitPriceCents || 0));
    case "new":
      return copy.sort((a, b) => Number(b.isNew) - Number(a.isNew) || b.popularity - a.popularity);
    case "best-sellers":
      return copy.sort((a, b) => Number(b.isBestSeller) - Number(a.isBestSeller) || b.popularity - a.popularity);
    default:
      return copy.sort((a, b) => b.popularity - a.popularity);
  }
};

/* Facettes d'un rayon : déclarées par le rayon lui-même (voir
 * `mocks/data/facets.ts`), calculées sur ses fiches. Sans rayon, on retombe
 * sur les facettes communes. */
/* Libellés humains des valeurs techniques : slugs de rayon et de sous-rayon.
 * Une facette ne doit jamais afficher « saucisses » quand le comptoir dit
 * « Saucisses & merguez ». */
const CATEGORY_NAMES: Record<string, string> = Object.fromEntries(
  mockCategories.flatMap((category) => [
    [category.slug, category.name] as const,
    ...(category.subcategories ?? []).map((sub) => [sub.slug, sub.name] as const),
  ]),
);

const facetsOf = (categorySlug: string | undefined, items: Product[]): FilterFacet[] => {
  const category = categorySlug ? mockCategories.find((c) => c.slug === categorySlug) ?? null : null;
  const declarations = category?.filters ?? defaultFilters;
  return buildCategoryFacets(items, declarations, CATEGORY_NAMES);
};

/* Facettes inutiles à filtrer : elles n'offrent aucun choix dans le périmètre
 * courant. On ne les jette pas — on les sort du panneau et on les rend au
 * composant, qui les affiche en une ligne de constat (« Toutes nos pièces de
 * veau sont désossées »). Une information, pas un filtre mort. */
const splitFacets = (facets: FilterFacet[], scopeSize: number) => {
  const usable: FilterFacet[] = [];
  const constants: FilterFacet[] = [];
  // Sur une ou deux fiches, « identique pour toutes les pièces » ne dit rien
  // de plus que la fiche elle-même : on n'encombre pas le panneau.
  if (scopeSize < 3) return { usable: facets, constants };
  for (const facet of facets) {
    if (isDegenerateFacet(facet, scopeSize)) constants.push(facet);
    else usable.push(facet);
  }
  return { usable, constants };
};

/** Filtre générique piloté par les déclarations du rayon. */
const filterByFacets = (
  items: Product[],
  categorySlug: string | undefined,
  query: CatalogueQuery,
): Product[] => {
  const category = categorySlug ? mockCategories.find((c) => c.slug === categorySlug) ?? null : null;
  const declarations = category?.filters ?? defaultFilters;
  if (!query.facets && !query.ranges) return items;
  return items.filter((product) => matchesFacets(product, declarations, query.facets ?? {}, query.ranges ?? {}));
};

const mockCatalogueService: CatalogueService = {
  async getCategories() {
    await simulateLatency(120);
    return mockCategories.filter((c) => c.enabled).sort((a, b) => a.position - b.position);
  },
  async getCategory(slug) {
    await simulateLatency(80);
    return mockCategories.find((c) => c.slug === slug) ?? null;
  },
  async getProducts(query = {}) {
    await simulateLatency(180);
    let items = ALL_PRODUCTS.filter((p) => p.available);
    if (query.categorySlug) items = items.filter((p) => p.categorySlug === query.categorySlug);
    if (query.subcategorySlug) items = items.filter((p) => p.subcategorySlug === query.subcategorySlug);
    if (query.search) items = items.filter((p) => matchesSearch(p, query.search!));
    if (query.labels?.length) {
      items = items.filter((p) => query.labels!.every((l) => p.labels.some((pl) => pl.shortLabel === l)));
    }
    if (query.origins?.length) items = items.filter((p) => query.origins!.includes(p.origin.country));
    if (query.maxPricePerKgCents) items = items.filter((p) => p.pricePerKgCents <= query.maxPricePerKgCents!);
    if (query.guests) {
      items = items.filter((p) => {
        const capacity = Math.floor(p.portion.maxGrams / p.portion.gramsPerPerson);
        return capacity >= query.guests!;
      });
    }
    if (query.homemadeOnly) items = items.filter((p) => p.madeInHouse === true);
    if (query.maturationDays?.length) {
      items = items.filter((p) => p.maturation && query.maturationDays!.includes(p.maturation.days));
    }

    /* Le périmètre, c'est le rayon et le sous-rayon : c'est dessus que se
     * lisent les facettes et leurs compteurs. */
    const facetScope = ALL_PRODUCTS.filter(
      (p) =>
        p.available &&
        (!query.categorySlug || p.categorySlug === query.categorySlug) &&
        (!query.subcategorySlug || p.subcategorySlug === query.subcategorySlug),
    );

    const filtered = filterByFacets(items, query.categorySlug, query);
    const sorted = sortProducts(filtered, query.sort);
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 24;

    /* Les compteurs se calculent sur l'ensemble du périmètre, **jamais** sur
     * le résultat filtré : sinon, cocher une puce ferait tomber toutes les
     * autres à zéro et l'on ne pourrait plus jamais ajouter un second
     * critère. Le panneau reste donc stable pendant qu'on le manipule.
     * En revanche, on n'affiche pas une valeur qui ne mènerait à rien :
     * elle est grisée (voir `FacetPanel`) parce qu'elle existe dans le rayon.
     *
     * Nuance ajoutée à la recette : le compteur dit le périmètre (« 7 pièces à
     * cuire dans le rayon »), mais un second compteur dit ce que la valeur
     * donnerait **avec les filtres déjà posés**. Sans lui, « 7 » restait
     * affiché après avoir coché un filtre qui ne laisse que 9 pièces sur 10 —
     * la promesse du nombre n'était plus tenue au clic. Recommandation Baymard
     * sur les listes filtrées : ne jamais montrer un compte qu'on ne tiendra
     * pas. */
    const { usable, constants } = splitFacets(facetsOf(query.categorySlug, facetScope), facetScope.length);
    const liveFacets = usable.map((facet) => ({
      ...facet,
      values: (facet.values ?? []).map((value) => {
        const alreadyOn =
          (query.facets?.[facet.key] ?? []).includes(value.value) ||
          (query.ranges?.[facet.key] !== undefined && facet.type === "range");
        if (alreadyOn) return { ...value, liveCount: value.count };
        const tentatively = filterByFacets(items, query.categorySlug, {
          ...query,
          facets:
            facet.type === "range"
              ? query.facets
              : {
                  ...(query.facets ?? {}),
                  [facet.key]: [...(query.facets?.[facet.key] ?? []), value.value],
                },
          ranges: query.ranges,
        });
        return { ...value, liveCount: tentatively.length };
      }),
    }));
    return {
      items: sorted.slice((page - 1) * pageSize, page * pageSize),
      total: sorted.length,
      facets: liveFacets,
      constantFacets: constants,
      page,
      pageSize,
    };
  },
  async getProduct(slug) {
    await simulateLatency(120);
    return ALL_PRODUCTS.find((p) => p.slug === slug) ?? null;
  },
  async getFeatured(limit = 8) {
    await simulateLatency(100);
    return sortProducts(ALL_PRODUCTS.filter((p) => p.available), "recommended").slice(0, limit);
  },
  async getExceptional() {
    await simulateLatency(100);
    return ALL_PRODUCTS.filter((p) => p.persillage && p.persillage.bms >= 5);
  },
  async getBundles() {
    await simulateLatency(100);
    return ALL_PRODUCTS.filter((p) => p.saleMode === "bundle");
  },
  async search(term) {
    await simulateLatency(140);
    return sortProducts(ALL_PRODUCTS.filter((p) => matchesSearch(p, term)), "recommended").slice(0, 6);
  },
  async getFacets() {
    await simulateLatency(60);
    return facetsOf(undefined, ALL_PRODUCTS);
  },
};

const apiCatalogueService: CatalogueService = {
  getCategories: () => http<Category[]>("/categories"),
  getCategory: (slug) => http<Category>(`/categories/${slug}`),
  getProducts: (query = {}) =>
    http<CatalogueResult>(`/products?${new URLSearchParams(query as Record<string, string>).toString()}`),
  getProduct: (slug) => http<Product>(`/products/${slug}`),
  getFeatured: (limit = 8) => http<Product[]>(`/products?featured=1&limit=${limit}`),
  getExceptional: () => http<Product[]>("/products?exceptional=1"),
  getBundles: () => http<Product[]>("/products?type=bundle"),
  search: (term) => http<Product[]>(`/products/search?q=${encodeURIComponent(term)}`),
  getFacets: () => http<FilterFacet[]>("/products/facets"),
};

export const catalogueService: CatalogueService = isMock ? mockCatalogueService : apiCatalogueService;
