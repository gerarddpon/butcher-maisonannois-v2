import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { contentService } from "@/services/content-service";
import { catalogueService } from "@/services/catalogue-service";
import { RecipeDetail } from "@/features/content/recipes";
import { breadcrumbJsonLd, recipeJsonLd, serializeJsonLd } from "@/shared/lib/json-ld";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const recipe = await contentService.getRecipe(slug);
  if (!recipe) return { title: "Recette introuvable" };
  return {
    title: recipe.title,
    description: recipe.subtitle,
    alternates: { canonical: `/recettes/${recipe.slug}` },
    openGraph: {
      title: recipe.title,
      description: recipe.subtitle,
      images: [{ url: recipe.image, alt: recipe.title }],
    },
  };
}

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [recipe, catalogue] = await Promise.all([
    contentService.getRecipe(slug),
    catalogueService.getProducts({ pageSize: 100 }),
  ]);
  if (!recipe) notFound();

  const breadcrumbs = breadcrumbJsonLd([
    { name: "Accueil", path: "/" },
    { name: "Recettes", path: "/recettes" },
    { name: recipe.title, path: `/recettes/${recipe.slug}` },
  ]);

  return (
    <>
      <script type="application/ld+json">{serializeJsonLd(breadcrumbs)}</script>
      <script type="application/ld+json">{serializeJsonLd(recipeJsonLd(recipe))}</script>
      <RecipeDetail recipe={recipe} products={catalogue.items} />
    </>
  );
}
