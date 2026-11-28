import type { Metadata } from "next";
import { contentService } from "@/services/content-service";
import { RecipesIndex } from "@/features/content/recipes";
import { breadcrumbJsonLd, serializeJsonLd } from "@/shared/lib/json-ld";

export const metadata: Metadata = {
  title: "Recettes de la Maison",
  description: "Les recettes de nos bouchers, écrites pour les découpes que nous vendons.",
  alternates: { canonical: "/recettes" },
};

export default async function Page() {
  const recipes = await contentService.getRecipes();
  const breadcrumbs = breadcrumbJsonLd([
    { name: "Accueil", path: "/" },
    { name: "Recettes", path: "/recettes" },
  ]);

  return (
    <>
      <script type="application/ld+json">{serializeJsonLd(breadcrumbs)}</script>
      <RecipesIndex recipes={recipes} />
    </>
  );
}
