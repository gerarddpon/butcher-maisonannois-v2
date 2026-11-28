import type { MetadataRoute } from "next";
import { catalogueService } from "@/services/catalogue-service";

/* Plan du site : les huit rayons, les quarante-huit fiches, les pages
 * éditoriales et les recettes. Il se construit à partir des services, donc il
 * suit le catalogue sans intervention. */
const BASE = "https://maison-annois.example";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [categories, products] = await Promise.all([
    catalogueService.getCategories(),
    catalogueService.getProducts({ pageSize: 100 }),
  ]);

  const fixed = [
    { url: "/", priority: 1 },
    { url: "/boutique", priority: 0.9 },
    { url: "/recettes", priority: 0.6 },
    { url: "/boutiques", priority: 0.6 },
    { url: "/notre-maison", priority: 0.5 },
    { url: "/faq", priority: 0.5 },
    { url: "/avis", priority: 0.4 },
    { url: "/conseiller-repas", priority: 0.5 },
    { url: "/livraison-retrait", priority: 0.4 },
    { url: "/allergenes-origines", priority: 0.4 },
    { url: "/professionnels", priority: 0.4 },
    { url: "/cgv", priority: 0.2 },
    { url: "/mentions-legales", priority: 0.2 },
    { url: "/confidentialite", priority: 0.2 },
    { url: "/cookies", priority: 0.2 },
  ].map((entry) => ({
    url: `${BASE}${entry.url}`,
    lastModified: new Date(),
    changeFrequency: "monthly" as const,
    priority: entry.priority,
  }));

  return [
    ...fixed,
    ...categories.map((category) => ({
      url: `${BASE}/boutique/${category.slug}`,
      lastModified: new Date(),
      changeFrequency: "weekly" as const,
      priority: 0.8,
    })),
    ...products.items.map((product) => ({
      url: `${BASE}/boutique/${product.categorySlug}/${product.slug}`,
      lastModified: new Date(),
      changeFrequency: "weekly" as const,
      priority: 0.7,
    })),
  ];
}
