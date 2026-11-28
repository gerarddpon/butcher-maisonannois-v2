import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { contentService } from "@/services/content-service";
import { EditorialPage } from "@/features/content/editorial-page";

export const metadata: Metadata = {
  title: "Allergènes et origines",
  description: "Origine des viandes, allergènes de nos préparations et traçabilité des lots.",
};

export default async function Page() {
  const page = await contentService.getPage("allergenes-origines");
  if (!page) notFound();
  return <EditorialPage page={page} />;
}
