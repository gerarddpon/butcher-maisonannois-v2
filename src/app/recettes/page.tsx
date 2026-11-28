import type { Metadata } from "next";
import { RecipesIndex } from "@/features/content/recipes";

export const metadata: Metadata = {
  title: "Recettes de la Maison",
  description: "Les recettes de nos bouchers, écrites pour les découpes que nous vendons.",
};

export default function Page() {
  return <RecipesIndex />;
}
