import type { MetadataRoute } from "next";
import { siteOrigin } from "@/shared/lib/json-ld";

/* Le panier, le tunnel, le compte et le suivi privé sont exclus de l'indexation. */
export default function robots(): MetadataRoute.Robots {
  const origin = siteOrigin();
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/panier", "/commande", "/account", "/track", "/api"],
      },
    ],
    sitemap: `${origin}/sitemap.xml`,
    host: origin,
  };
}
