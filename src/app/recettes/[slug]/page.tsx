import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { contentService } from "@/services/content-service";
import { RecipeDetail } from "@/features/content/recipes";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const recipe = await contentService.getRecipe(slug);
  if (!recipe) return { title: "Recette introuvable" };
  return { title: recipe.title, description: recipe.subtitle };
}

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const recipe = await contentService.getRecipe(slug);
  if (!recipe) notFound();
  return <RecipeDetail slug={slug} />;
}
