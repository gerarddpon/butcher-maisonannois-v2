import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { contentService } from "@/services/content-service";
import { ReviewsPage } from "@/features/content/reviews-page";

export const metadata: Metadata = {
  title: "Avis clients",
  description: "Les avis vérifiés de nos clients, collectés après le retrait en boutique.",
};

export default async function Page() {
  const [page, reviews] = await Promise.all([contentService.getPage("avis"), contentService.getReviews()]);
  if (!page) notFound();
  return <ReviewsPage page={page} reviews={reviews} />;
}
