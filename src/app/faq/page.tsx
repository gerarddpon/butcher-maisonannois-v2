import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { contentService } from "@/services/content-service";
import { fulfilmentService } from "@/services/fulfilment-service";
import { FaqPage } from "@/features/content/faq-page";
import { openingSentence } from "@/core/rules/hours";

export const metadata: Metadata = {
  title: "Questions fréquentes",
  description: "Commande, poids et prix, arrhes, retrait et livraison : les réponses de la Maison Annois.",
};

export default async function Page() {
  const [page, stores, entries] = await Promise.all([
    contentService.getPage("faq"),
    fulfilmentService.getStores(),
    contentService.getFaq(),
  ]);
  if (!page) notFound();

  /* Données structurées FAQPage : mêmes questions que l'accordéon, donc jamais
   * de divergence entre ce que lit un moteur et ce que lit un client. */
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: entries.map((entry) => ({
      "@type": "Question",
      name: entry.question,
      acceptedAnswer: { "@type": "Answer", text: entry.answer },
    })),
  };

  return (
    <>
      <script
        type="application/ld+json"
        /* eslint-disable-next-line react/no-danger */
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <FaqPage page={page} hoursLabel={openingSentence(stores)} />
    </>
  );
}
