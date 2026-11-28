import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { contentService } from "@/services/content-service";
import { EditorialPage } from "@/features/content/editorial-page";

export const metadata: Metadata = {
  title: "Livraison et retrait",
  description: "Click & Collect en boutique sous 24 h, livraison Chronofresh 24/48 h, chaîne du froid garantie.",
};

export default async function Page() {
  const page = await contentService.getPage("livraison-retrait");
  if (!page) notFound();
  return <EditorialPage page={page} />;
}
