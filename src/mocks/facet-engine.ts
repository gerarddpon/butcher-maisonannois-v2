import type {
  Category,
  FacetDeclaration,
  FilterFacet,
  Product,
  ProductAttributeValue,
} from "@/core/domain/catalog";

/**
 * Une facette sans alternative n'est pas un filtre, c'est une ligne de fiche.
 * Si toutes les pièces du rayon partagent la même valeur (« Désossée » sur
 * cinq veaux sur cinq), le panneau se remplit de critères décoratifs et les
 * vraies distinctions se noient. On masque donc ces facettes — et on rend la
 * main au composant, qui peut les afficher à part comme constat de rayon.
 */
export function isDegenerateFacet(facet: FilterFacet, scopeSize: number): boolean {
  if (facet.type === "range" || facet.type === "slider" || facet.type === "toggle") return false;
  const values = facet.values ?? [];
  if (values.length === 0) return true;
  if (values.length > 1) return false;
  return (values[0]?.count ?? 0) >= scopeSize;
}

/* ──────────────────────────────────────────────────────────────────────────
 * MOTEUR DE FACETTES
 *
 * Une facette déclarée par un rayon (`Category.filters`) est transformée ici en
 * facette affichable : valeurs réellement présentes, libellés, compteurs.
 *
 * Deux principes :
 *   · **Compteurs contextuels.** Le compteur d'une valeur est calculé sur les
 *     fiches du rayon *avant* application des autres facettes de la même
 *     famille, mais *après* le sous-rayon : « Bœuf — Grillades (4) » veut dire
 *     « 4 pièces à griller dans cette sous-catégorie ». Un compteur qui
 *     tomberait à zéro parce qu'on a déjà coché trois autres filtres ferait
 *     disparaître des choix légitimes — le défaut classique des listes à
 *     facettes naïves.
 *   · **Aucune valeur fantôme.** Une puce n'apparaît que si au moins une fiche
 *     la porte. Une déclaration peut donc être plus large que les données :
 *     elle ne produira que ce qui existe.
 * ──────────────────────────────────────────────────────────────────────── */

const labelFor = (declaration: FacetDeclaration, value: string): string =>
  declaration.valueLabels?.[value] ?? value;

const sortValues = (declaration: FacetDeclaration, values: { value: string; label: string; count: number }[]) => {
  const order = declaration.valueOrder;
  if (!order?.length) return values.sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, "fr"));
  return values.sort((a, b) => {
    const ia = order.indexOf(a.value);
    const ib = order.indexOf(b.value);
    if (ia === -1 && ib === -1) return b.count - a.count;
    if (ia === -1) return 1;
    if (ib === -1) return -1;
    return ia - ib;
  });
};

/** Valeurs brutes portées par une fiche pour une déclaration donnée. */
export function rawValuesOf(product: Product, declaration: FacetDeclaration): string[] {
  const source = declaration.source;

  switch (source.kind) {
    case "labels":
      return product.labels.map((label) => label.shortLabel);

    case "badges":
      return product.badges;
    case "madeInHouse":
      return product.madeInHouse ? ["oui"] : [];

    case "cookingMethods":
      return product.cookingGuides.map((guide) => guide.method);

    case "cutFamilies": {
      // La famille de découpe se déduit de la méthode de cuisson principale :
      // c'est une lecture, pas une donnée inventée.
      const methods = product.cookingGuides.map((guide) => guide.method);
      const families = new Set<string>();
      if (methods.includes("grill")) families.add("a-griller");
      if (methods.includes("roast")) families.add("a-rotir");
      if (methods.includes("stew")) families.add("a-mijoter");
      if (methods.includes("braise")) families.add("a-braiser");
      if (methods.includes("poach")) families.add("a-pocher");
      if (product.saleMode !== "weight" && product.bundle) families.add("a-cuire-entier");
      return [...families];
    }

    case "subcategory":
      return product.subcategorySlug ? [product.subcategorySlug] : [];

    case "category":
      return [product.categorySlug];

    case "nutrition":
      return product.nutrition ? [String(product.nutrition[source.metric] ?? "")] : [];

    case "property": {
      const value = product[source.path];
      if (value && typeof value === "object" && "country" in (value as object)) {
        const origin = value as Product["origin"];
        // Le filtre d'origine parle au client : pays, et région quand elle
        // change quelque chose (un agneau des Pyrénées n'est pas un agneau
        // d'Irlande).
        return [origin.region ? `${origin.country} · ${origin.region}` : origin.country];
      }
      if (value === undefined || value === null) return [];
      if (Array.isArray(value)) return value.map((item) => String(item));
      return [String(value)];
    }

    case "array": {
      const value = product[source.path];
      if (!Array.isArray(value)) return [];
      return value.map((item) => {
        if (item && typeof item === "object" && "key" in (item as object)) {
          return String((item as { key: unknown }).key);
        }
        return String(item);
      });
    }

    case "attributes": {
      const attributes = product.attributes;
      if (!attributes) return [];
      const entry = attributes[declaration.attribute ?? declaration.key];
      if (entry === undefined || entry === null) return [];
      if (typeof entry === "boolean") return entry ? ["oui"] : [];
      if (Array.isArray(entry)) return entry.map((item) => String(item));
      return [String(entry)];
    }

    case "range":
      // Les facettes chiffrées ne produisent pas de puces : elles produisent
      // des bornes (voir `numericBoundsOf`).
      return [];

    default:
      return [];
  }
}

/** Bornes réelles d'une facette chiffrée, arrondies à un pas lisible. */
export function numericBoundsOf(products: Product[], declaration: FacetDeclaration) {
  const source = declaration.source;
  if (source.kind !== "range") return declaration.numericBounds;

  const metric = declaration.key === "guests" ? "guests" : "price";
  const values = products.map((product) => {
    if (metric === "guests") {
      const { maxGrams, gramsPerPerson } = product.portion;
      return Math.max(1, Math.floor(maxGrams / Math.max(1, gramsPerPerson)));
    }
    const cents = product.pricePerKgCents || product.unitPriceCents || product.fromPriceCents || 0;
    return Math.round(cents / 100);
  });

  if (!values.length) return declaration.numericBounds;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const step = declaration.numericBounds?.step ?? (metric === "guests" ? 1 : 5);
  return {
    min: Math.floor(min / step) * step,
    max: Math.ceil(max / step) * step,
    step,
  };
}

/**
 * Construit les facettes affichables d'un rayon.
 * @param products  fiches du rayon (sous-rayon déjà appliqué)
 * @param declarations facettes déclarées par le rayon
 */
export function buildCategoryFacets(
  products: Product[],
  declarations: FacetDeclaration[],
  /** Libellés lisibles pour les valeurs techniques (slug de rayon, de
   *  sous-rayon). Une valeur sans correspondance garde sa forme brute plutôt
   *  que d'afficher une clé technique à un client. */
  valueNames: Record<string, string> = {},
): FilterFacet[] {
  return declarations.map((declaration) => {
    const facet: FilterFacet = {
      key: declaration.key,
      label: declaration.label,
      type: declaration.type,
      helpText: declaration.helpText,
      unit: declaration.unit,
      exclusive: declaration.exclusive,
      collapsedValues: declaration.collapsedValues,
    };

    if (declaration.type === "range" || declaration.type === "slider") {
      const bounds = numericBoundsOf(products, declaration);
      if (bounds) {
        facet.values = [
          { value: String(bounds.min), label: String(bounds.min), count: 0 },
          { value: String(bounds.max), label: String(bounds.max), count: 0 },
        ];
      }
      return facet;
    }

    if (declaration.type === "toggle") {
      const matching = products.filter((product) => rawValuesOf(product, declaration).length > 0).length;
      if (matching === 0) return { ...facet, values: [] };
      return { ...facet, values: [{ value: "oui", label: labelFor(declaration, "oui"), count: matching }] };
    }

    const counts = new Map<string, number>();
    for (const product of products) {
      const seen = new Set<string>();
      for (const raw of rawValuesOf(product, declaration)) {
        if (!raw || seen.has(raw)) continue;
        seen.add(raw);
        counts.set(raw, (counts.get(raw) ?? 0) + 1);
      }
    }

    // Une facette « sans allergène » est une absence : on n'affiche que les
    // allergènes que le rayon contient réellement, sous forme de « je veux
    // exclure ». Les compteurs donnent le nombre de fiches qui resteraient.
    const isExclusion = declaration.key === "allergenes";
    if (isExclusion) {
      const values = [...counts.entries()]
        .map(([value, count]) => ({
          value,
          label: `Sans ${labelFor(declaration, value).toLowerCase()}`,
          count: products.length - count,
        }))
        .filter((entry) => entry.count > 0 && entry.count < products.length);
      return { ...facet, values: sortValues(declaration, values) };
    }

    const values = [...counts.entries()].map(([value, count]) => ({
      value,
      label: labelFor(declaration, valueNames[value] ?? value),
      count,
    }));

    return { ...facet, values: sortValues(declaration, values) };
  });
}

/** Applique un critère « OU à l'intérieur d'une clé, ET entre les clés ». */
export function matchesFacets(
  product: Product,
  declarations: FacetDeclaration[],
  selected: Record<string, string[]>,
  ranges: Record<string, { min?: number; max?: number }> = {},
): boolean {
  /* Les bornes chiffrées vivent dans `ranges`, pas dans `selected` : on
   * parcourt donc les deux cartes. (Bug corrigé : un rayon n'était filtré
   * que si une puce était cochée en même temps.) */
  const rangeKeys = new Set([...Object.keys(ranges), ...Object.keys(selected)]);
  for (const key of rangeKeys) {
    const declaration = declarations.find((entry) => entry.key === key);
    if (!declaration) continue;

    if (declaration.type === "range" || declaration.type === "slider") {
      const bounds = ranges[key];
      if (!bounds) continue;
      const numeric =
        key === "guests"
          ? Math.floor(product.portion.maxGrams / Math.max(1, product.portion.gramsPerPerson))
          : Math.round((product.pricePerKgCents || product.unitPriceCents || product.fromPriceCents || 0) / 100);
      if (bounds.min !== undefined && numeric < bounds.min) return false;
      if (bounds.max !== undefined && numeric > bounds.max) return false;
      continue;
    }

    const values = selected[key] ?? [];
    if (!values.length) continue;

    if (declaration.type === "toggle") {
      if (values.includes("oui") && rawValuesOf(product, declaration).length === 0) return false;
      continue;
    }

    const productValues = rawValuesOf(product, declaration);
    const isExclusion = key === "allergenes";

    if (isExclusion) {
      // « Sans gluten » = la fiche ne porte pas l'allergène (ni en contient,
      // ni en traces — on ne plaisante pas avec ça).
      if (values.some((value) => productValues.includes(value))) return false;
      continue;
    }

    const matches = values.some((value) => productValues.includes(value));
    if (!matches) return false;
  }
  return true;
}

/** Facettes d'un rayon, prêtes à l'affichage — ou facettes communes. */
export function facetsForCategory(category: Category | null, products: Product[]): FilterFacet[] {
  const declarations = category?.filters ?? [];
  return buildCategoryFacets(products, declarations);
}

/** Attribut brut, typé, pour les usages internes. */
export const attributeOf = (
  product: Product,
  attribute: string,
): ProductAttributeValue | undefined => product.attributes?.[attribute];
