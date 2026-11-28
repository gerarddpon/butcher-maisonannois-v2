import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Breadcrumbs } from "@/shared/components/breadcrumbs";
import { catalogueService } from "@/services/catalogue-service";
import { orderService } from "@/services/order-service";
import { reviewService } from "@/services/review-service";
import { formatEuros } from "@/core/utils/format";
import { env } from "@/core/config/env";
import { ProductDetail } from "@/features/catalogue/components/product-detail";
import { currentCustomer } from "@/portal/auth/session";
import { ensureSeeded } from "@/portal/data/seed";
import { preferenceFor, summary as preferenceSummary } from "@/portal/services/butchery";
import { recallsForProduct } from "@/portal/services/recalls";
import { availabilityForProducts } from "@/portal/services/availability";
import { breadcrumbJsonLd, productJsonLd, serializeJsonLd } from "@/shared/lib/json-ld";

type Params = { categorie: string; produit: string };

export const dynamicParams = true;

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { produit } = await params;
  const product = await catalogueService.getProduct(produit);
  if (!product) return { title: "Produit introuvable" };
  return {
    title: `${product.name} — ${formatEuros(product.pricePerKgCents)}/kg`,
    description: product.summary,
    alternates: { canonical: `/boutique/${product.categorySlug}/${product.slug}` },
    openGraph: {
      type: "website",
      title: `${product.name} · ${env.brand.name}`,
      description: product.summary,
      images: [{ url: product.media[0]?.src ?? "", alt: product.media[0]?.alt ?? product.name }],
    },
  };
}

export default async function ProductPage({ params }: { params: Promise<Params> }) {
  const { categorie, produit } = await params;

  const [product, category, reviewPage, ratingSummary, glossary] = await Promise.all([
    catalogueService.getProduct(produit),
    catalogueService.getCategory(categorie),
    reviewService
      .getProductReviews(produit, { page: 1, pageSize: Math.max(1, env.product.pdpReviewsMax), sort: "recent" })
      .catch(() => ({ reviews: [], summary: null })),
    reviewService.getRatingSummary(produit).catch(() => null),
    orderService.getGlossary(),
  ]);

  if (!product) notFound();
  if (categorie !== product.categorySlug) {
    redirect(`/boutique/${product.categorySlug}/${product.slug}`);
  }

  const [crossSell, recipeList, availabilityBySlug] = await Promise.all([
    Promise.all(product.crossSellSlugs.map((slug) => catalogueService.getProduct(slug))),
    orderService.getRecipes(),
    availabilityForProducts([product.slug, ...product.crossSellSlugs]),
  ]);
  const crossSellProducts = crossSell.filter((item): item is NonNullable<typeof item> => Boolean(item));

  ensureSeeded();
  const viewer = await currentCustomer();
  const preference = viewer ? await preferenceFor(viewer.id, product.slug) : null;
  const recalls = recallsForProduct(product.slug, product.name);

  const breadcrumbs = breadcrumbJsonLd([
    { name: "Accueil", path: "/" },
    { name: "Le comptoir", path: "/boutique" },
    { name: category?.name ?? product.categorySlug, path: `/boutique/${product.categorySlug}` },
    { name: product.name, path: `/boutique/${product.categorySlug}/${product.slug}` },
  ]);

  return (
    <>
      <script type="application/ld+json">{serializeJsonLd(breadcrumbs)}</script>
      <script type="application/ld+json">{serializeJsonLd(productJsonLd(product))}</script>
      <div className="shell pb-24">
        <Breadcrumbs
          className="pt-5 pb-6"
          items={[
            { label: "Accueil", href: "/" },
            { label: "Le comptoir", href: "/boutique" },
            { label: category?.name ?? product.categorySlug, href: `/boutique/${product.categorySlug}` },
            { label: product.name },
          ]}
        />

        {recalls.length > 0 && (
          <section
            aria-labelledby="rappel-produit"
            className="mb-6 rounded-lg border-2 border-bordeaux-700 bg-bordeaux-100 p-5"
          >
            <p className="overline text-bordeaux-800">Avis de rappel en cours</p>
            <h2 id="rappel-produit" className="mt-1 text-h4 leading-snug text-ardoise-900">
              {recalls.length > 1 ? `${recalls.length} rappels concernent cette pièce` : "Cette pièce fait l'objet d'un rappel"}
            </h2>
            <ul className="mt-2 space-y-1.5">
              {recalls.map((recall) => (
                <li key={recall.id} className="text-small leading-relaxed text-ardoise-700">
                  Lot <strong className="tabular-nums">{recall.lotCode}</strong> — {recall.reason}{" "}
                  <span className="whitespace-nowrap text-caption text-ardoise-500">
                    (publié le {new Date(recall.publishedAt).toLocaleDateString("fr-FR")})
                  </span>
                </li>
              ))}
            </ul>
            <p className="measure mt-2 text-caption leading-relaxed text-ardoise-600">
              Si vous détenez un colis de ce lot, ne le consommez pas. Le détail du rappel, la conduite à tenir et le
              remboursement sont sur la fiche de rappel ; nous appelons également les clients concernés, y compris ceux qui
              ont refusé les communications commerciales.
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1">
              <Link href="/account/safety" className="link-action inline-flex min-h-11 items-center text-small font-semibold text-bordeaux-800">
                Voir la fiche de rappel <span aria-hidden="true">→</span>
              </Link>
              <a
                href={`tel:${env.brand.phone.replace(/\s/g, "")}`}
                className="inline-flex min-h-11 items-center text-small font-medium tabular-nums text-ardoise-800 underline underline-offset-2"
              >
                {env.brand.phone}
              </a>
            </div>
          </section>
        )}

        <ProductDetail
          product={product}
          reviews={reviewPage.reviews}
          ratingSummary={
            ratingSummary ??
            reviewPage.summary ?? {
              average: 0,
              count: 0,
              distribution: { stars: [0, 0, 0, 0, 0], percents: [0, 0, 0, 0, 0] },
              withReply: 0,
              verifiedPercent: 0,
            }
          }
          crossSell={crossSellProducts}
          availability={availabilityBySlug[product.slug] ?? []}
          crossSellAvailability={availabilityBySlug}
          glossary={glossary}
          recipes={recipeList.filter((recipe) => recipe.recommendedCutSlugs.includes(product.slug))}
          preference={
            preference
              ? { summary: preferenceSummary(preference), note: preference.note, thicknessMm: preference.thicknessMm }
              : null
          }
          recall={recalls[0] ? { lotCode: recalls[0].lotCode } : null}
        />
      </div>
    </>
  );
}
