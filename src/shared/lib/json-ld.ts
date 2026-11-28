import type { Category, Product } from "@/core/domain/catalog";
import type { Recipe } from "@/core/domain/orders";
import { env } from "@/core/config/env";

const DEFAULT_SITE_URL = "https://www.maison-annois.fr";

export function siteOrigin(): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (!configured) return DEFAULT_SITE_URL;
  return configured.replace(/\/$/, "");
}

/**
 * Sérialisation sûre pour `<script type="application/ld+json">`.
 * Neutralise `<`, `>`, `&` et séparateurs Unicode afin d'empêcher toute
 * fermeture prématurée de balise script même sur des champs issus d'API.
 */
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

export function organizationJsonLd() {
  const origin = siteOrigin();
  return {
    "@context": "https://schema.org",
    "@type": "Butcher",
    name: env.brand.name,
    url: origin,
    telephone: env.brand.phone,
    email: env.brand.email,
    foundingDate: env.brand.since,
    address: {
      "@type": "PostalAddress",
      addressLocality: "Sannois",
      postalCode: "95110",
      addressRegion: env.brand.department,
      addressCountry: "FR",
    },
    areaServed: ["Sannois", "Franconville", "Ermont", "Val-d'Oise", "Île-de-France"],
  };
}

export function websiteJsonLd() {
  const origin = siteOrigin();
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: env.brand.name,
    url: origin,
    potentialAction: {
      "@type": "SearchAction",
      target: `${origin}/recherche?q={search_term_string}`,
      "query-input": "required name=search_term_string",
    },
  };
}

export function breadcrumbJsonLd(items: { name: string; path: string }[]) {
  const origin = siteOrigin();
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: `${origin}${item.path}`,
    })),
  };
}

export function productJsonLd(product: Product) {
  const origin = siteOrigin();
  const canonical = `${origin}/boutique/${product.categorySlug}/${product.slug}`;
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: product.summary,
    url: canonical,
    image: product.media.map((m) => (m.src.startsWith("http") ? m.src : `${origin}${m.src}`)),
    brand: { "@type": "Brand", name: env.brand.name },
    sku: product.id,
    offers: {
      "@type": "Offer",
      url: canonical,
      priceCurrency: "EUR",
      price: (product.fromPriceCents ?? product.pricePerKgCents) / 100,
      priceSpecification: {
        "@type": "UnitPriceSpecification",
        price: product.pricePerKgCents / 100,
        priceCurrency: "EUR",
        unitCode: "KGM",
        referenceQuantity: { "@type": "QuantitativeValue", value: 1, unitCode: "KGM" },
      },
      availability: product.available ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      seller: { "@type": "Organization", name: env.brand.name },
    },
    aggregateRating: {
      "@type": "AggregateRating",
      ratingValue: product.ratings.average,
      reviewCount: product.ratings.count,
    },
  };
}

export function categoryJsonLd(category: Category, productCount: number) {
  const origin = siteOrigin();
  return {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: category.name,
    description: category.seo.description || category.editorialTitle,
    url: `${origin}/boutique/${category.slug}`,
    numberOfItems: productCount,
  };
}

export function recipeJsonLd(recipe: Recipe) {
  const origin = siteOrigin();
  return {
    "@context": "https://schema.org",
    "@type": "Recipe",
    name: recipe.title,
    description: recipe.subtitle,
    image: recipe.image.startsWith("http") ? recipe.image : `${origin}${recipe.image}`,
    prepTime: `PT${recipe.prepMinutes}M`,
    cookTime: `PT${recipe.cookMinutes}M`,
    totalTime: `PT${recipe.prepMinutes + recipe.cookMinutes}M`,
    recipeYield: `${recipe.servings} convives`,
    author: { "@type": "Organization", name: env.brand.name },
    recipeIngredient: recipe.ingredients.map((item) => `${item.quantity} ${item.label}`.trim()),
    recipeInstructions: recipe.steps.map((step, index) => ({
      "@type": "HowToStep",
      position: index + 1,
      text: step,
    })),
  };
}
