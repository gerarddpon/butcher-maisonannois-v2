import type { MetadataRoute } from "next";

/* Le panier et le compte ne sont pas indexables ; le reste l'est. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/panier", "/commande", "/account", "/track"],
      },
    ],
    sitemap: "https://maison-annois.example/sitemap.xml",
  };
}
