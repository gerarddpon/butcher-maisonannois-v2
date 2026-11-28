import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { contentService } from "@/services/content-service";
import { fulfilmentService } from "@/services/fulfilment-service";
import { FaqPage } from "@/features/content/faq-page";
import { openingSentence } from "@/core/rules/hours";
import { breadcrumbJsonLd, serializeJsonLd } from "@/shared/lib/json-ld";

export const metadata: Metadata = {
  title: "Questions fréquentes",
  description: "Commande, poids et prix, arrhes, retrait et livraison : les réponses de la Maison Annois.",
  alternates: { canonical: "/faq" },
};

export default async function Page() {
  const [page, stores, entries] = await Promise.all([
    contentService.getPage("faq"),
    fulfilmentService.getStores(),
    contentService.getFaq(),
  ]);
  if (!page) notFound();

  const faqJsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: entries.map((entry) => ({
      "@type": "Question",
      name: entry.question,
      acceptedAnswer: { "@type": "Answer", text: entry.answer },
    })),
  };

  const breadcrumbs = breadcrumbJsonLd([
    { name: "Accueil", path: "/" },
    { name: "Questions fréquentes", path: "/faq" },
  ]);

  return (
    <>
      <script type="application/ld+json">{serializeJsonLd(breadcrumbs)}</script>
      <script type="application/ld+json">{serializeJsonLd(faqJsonLd)}</script>
      <FaqPage page={page} hoursLabel={openingSentence(stores)} entries={entries} />
    </>
  );
}
