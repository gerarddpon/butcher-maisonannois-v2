import type { MetadataRoute } from "next";
import { catalogueService } from "@/services/catalogue-service";
import { contentService } from "@/services/content-service";
import { siteOrigin } from "@/shared/lib/json-ld";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = siteOrigin();
  const [categories, products, recipes] = await Promise.all([
    catalogueService.getCategories(),
    catalogueService.getProducts({ pageSize: 500 }),
    contentService.getRecipes(),
  ]);

  const fixed = [
    { url: "/", priority: 1.0 },
    { url: "/boutique", priority: 0.9 },
    { url: "/recettes", priority: 0.7 },
    { url: "/boutiques", priority: 0.6 },
    { url: "/notre-maison", priority: 0.5 },
    { url: "/faq", priority: 0.5 },
    { url: "/avis", priority: 0.5 },
    { url: "/devis", priority: 0.5 },
    { url: "/conseiller-repas", priority: 0.5 },
    { url: "/livraison-retrait", priority: 0.4 },
    { url: "/allergenes-origines", priority: 0.4 },
    { url: "/professionnels", priority: 0.4 },
    { url: "/cgv", priority: 0.2 },
    { url: "/mentions-legales", priority: 0.2 },
    { url: "/confidentialite", priority: 0.2 },
    { url: "/cookies", priority: 0.2 },
    { url: "/legal/accessibility", priority: 0.2 },
    { url: "/legal/notices", priority: 0.2 },
  ].map((entry) => ({
    url: `${origin}${entry.url}`,
    lastModified: new Date(),
    changeFrequency: "monthly" as const,
    priority: entry.priority,
  }));

  return [
    ...fixed,
    ...categories.map((category) => ({
      url: `${origin}/boutique/${category.slug}`,
      lastModified: new Date(),
      changeFrequency: "weekly" as const,
      priority: 0.8,
    })),
    ...products.items.map((product) => ({
      url: `${origin}/boutique/${product.categorySlug}/${product.slug}`,
      lastModified: new Date(),
      changeFrequency: "weekly" as const,
      priority: 0.7,
    })),
    ...recipes.map((recipe) => ({
      url: `${origin}/recettes/${recipe.slug}`,
      lastModified: new Date(),
      changeFrequency: "monthly" as const,
      priority: 0.6,
    })),
  ];
}
