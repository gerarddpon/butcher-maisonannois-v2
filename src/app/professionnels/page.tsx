import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { contentService } from "@/services/content-service";
import { EditorialPage } from "@/features/content/editorial-page";

export const metadata: Metadata = {
  title: "Espace professionnel",
  description:
    "Restaurateurs, collectivités et comités : mêmes pièces, mêmes prix au kilo, facturation mensuelle et interlocuteur unique chez Maison Annois.",
};

export default async function Page() {
  const page = await contentService.getPage("professionnels");
  if (!page) notFound();
  return <EditorialPage page={page} />;
}
