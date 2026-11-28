import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { contentService } from "@/services/content-service";
import { EditorialPage } from "@/features/content/editorial-page";

export const metadata: Metadata = {
  title: "Mentions légales",
  description: "Éditeur, hébergement et propriété intellectuelle du site Maison Annois.",
};

export default async function Page() {
  const page = await contentService.getPage("mentions-legales");
  if (!page) notFound();
  return <EditorialPage page={page} />;
}
