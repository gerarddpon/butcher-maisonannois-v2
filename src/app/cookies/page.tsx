import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { contentService } from "@/services/content-service";
import { EditorialPage } from "@/features/content/editorial-page";

export const metadata: Metadata = {
  title: "Cookies et traceurs",
  description: "Traceurs strictement nécessaires, mesure d'audience et marketing : ce que nous utilisons et pourquoi.",
};

export default async function Page() {
  const page = await contentService.getPage("cookies");
  if (!page) notFound();
  return <EditorialPage page={page} />;
}
