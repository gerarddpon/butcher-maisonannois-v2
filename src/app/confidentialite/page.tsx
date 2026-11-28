import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { contentService } from "@/services/content-service";
import { EditorialPage } from "@/features/content/editorial-page";

export const metadata: Metadata = {
  title: "Politique de confidentialité",
  description: "Données collectées, durées de conservation et exercice de vos droits.",
};

export default async function Page() {
  const page = await contentService.getPage("confidentialite");
  if (!page) notFound();
  return <EditorialPage page={page} />;
}
