import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { contentService } from "@/services/content-service";
import { EditorialPage } from "@/features/content/editorial-page";

export const metadata: Metadata = {
  title: "Conditions générales de vente",
  description: "Prix au kilo, arrhes, annulation, retrait, livraison et médiation : le cadre contractuel de vos commandes.",
};

export default async function Page() {
  const page = await contentService.getPage("cgv");
  if (!page) notFound();
  return <EditorialPage page={page} />;
}
