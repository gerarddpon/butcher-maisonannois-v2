import type { Metadata } from "next";
import Link from "next/link";
import { Breadcrumbs } from "@/shared/components/breadcrumbs";
import { notFound, redirect } from "next/navigation";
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

type Params = { categorie: string; produit: string };

/* La fiche vit sous `/boutique/<rayon>/<pièce>` — c'est ce que le fil
 * d'Ariane, le plan du site et le référencement attendent. Une URL dont le
 * rayon ne correspond pas à la pièce est renvoyée vers l'adresse canonique
 * (voir plus bas) au lieu d'afficher deux pages concurrentes. */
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
      title: `${product.name} · Maison Annois`,
      description: product.summary,
      images: [{ url: product.media[0]?.src ?? "", alt: product.media[0]?.alt ?? product.name }],
    },
  };
}

export default async function ProductPage({ params }: { params: Promise<Params> }) {
  const { produit } = await params;
  /* ── PRD-05 · deux sources, deux rythmes ──────────────────────────────
   * Le produit et sa catégorie d'un côté, les avis de l'autre. Les avis ne
   * sont plus demandés au service des commandes : ils ont leur propre API
   * (`reviewService`), qui calcule la distribution et la moyenne sur les avis
   * eux-mêmes. Deux appels plutôt qu'un, mais chacun porte sa vérité — et si
   * le service d'avis tombe, la fiche reste vendable (`catch` plus bas).
   *
   * L'aperçu ne charge que les six premiers commentaires ; la synthèse, elle,
   * porte sur TOUS les avis de la pièce. C'est cette séparation qui rend
   * l'affichage « 4,9 · 6 commentaires sur 312 notes » honnête. */
  const [product, category, reviewPage, ratingSummary, glossary] = await Promise.all([
    catalogueService.getProduct(produit),
    catalogueService.getCategory((await params).categorie),
    reviewService
      /* ── Le nombre d'avis montrés sur la fiche suit la CONFIGURATION ─────
       * `NEXT_PUBLIC_PDP_REVIEWS_MAX` (4 par défaut, borné 0..8). Six était
       * un choix de mise en page : sur une fiche à deux colonnes, six avis
       * poussaient le bloc dans une zone où il se lit mal, et « Voir les
       * 312 avis » juste au-dessus rendait les six superflus.
       *
       * `?? 1` n'est pas un détail : la borne basse de `pageSize` côté API
       * est 1, or la valeur 0 est LÉGITIME ici (aucun avis sur la fiche, le
       * lien vers la page complète suffit). On demande donc au moins un avis
       * au service et on laisse l'affichage en montrer zéro. */
      .getProductReviews(produit, { page: 1, pageSize: Math.max(1, env.product.pdpReviewsMax), sort: "recent" })
      /* Un avis indisponible ne doit pas fermer la boutique : la fiche se
       * rend sans son bloc d'avis plutôt que de rendre une page d'erreur. */
      .catch(() => ({ reviews: [], summary: null })),
    reviewService.getRatingSummary(produit).catch(() => null),
    orderService.getGlossary(),
  ]);
  const reviews = reviewPage.reviews;

  if (!product) notFound();
  if ((await params).categorie !== product.categorySlug) {
    redirect(`/boutique/${product.categorySlug}/${product.slug}`);
  }

  const [crossSell, recipeList, availabilityBySlug] = await Promise.all([
    Promise.all(product.crossSellSlugs.map((slug) => catalogueService.getProduct(slug))),
    orderService.getRecipes(),
    availabilityForProducts([product.slug, ...product.crossSellSlugs]),
  ]);
  const crossSellProducts = crossSell.filter((item): item is NonNullable<typeof item> => Boolean(item));

  /* F-16 : une préférence d'atelier enregistrée pré-remplit la ligne. La lecture
   * est faite ici, côté serveur, parce qu'elle dépend de la session : la fiche
   * reste une page publique, et un visiteur sans compte ne reçoit rien. */
  /* Le magasin de démonstration s'initialise au premier écran du portail ; la
   * fiche produit, elle, est publique et peut être la première page visitée
   * d'une installation neuve. Sans cet appel, l'avis de rappel n'apparaissait
   * qu'après un détour par l'espace client — un rappel qui dépend de l'ordre
   * des visites n'est pas un rappel. Idempotent et silencieux. */
  ensureSeeded();
  const viewer = await currentCustomer();
  const preference = viewer ? await preferenceFor(viewer.id, product.slug) : null;

  /* Sécurité alimentaire, sur la fiche publique : un rappel publié n'attend pas
   * que le client se connecte. La fiche ne dit pas qui est concerné — elle dit
   * qu'il existe un rappel sur cette pièce et où lire le détail. */
  const recalls = recallsForProduct(product.slug, product.name);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: product.summary,
    image: product.media.map((m) => m.src),
    brand: { "@type": "Brand", name: "Maison Annois" },
    sku: product.id,
    offers: {
      "@type": "Offer",
      priceCurrency: "EUR",
      price: (product.fromPriceCents ?? product.pricePerKgCents) / 100,
      priceSpecification: {
        "@type": "UnitPriceSpecification",
        price: product.pricePerKgCents / 100,
        priceCurrency: "EUR",
        unitCode: "KGM",
        referenceQuantity: { "@type": "QuantitativeValue", value: 1, unitCode: "KGM" },
      },
      availability: product.available ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      seller: { "@type": "Organization", name: "Maison Annois" },
    },
    aggregateRating: {
      "@type": "AggregateRating",
      ratingValue: product.ratings.average,
      reviewCount: product.ratings.count,
    },
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <div className="shell pb-24">
        <Breadcrumbs
          className="pt-5 pb-6"
          items={[
            { label: "Accueil", href: "/" },
            { label: "Le comptoir", href: "/boutique" },
            { label: category?.name ?? product.categorySlug, href: `/boutique/${product.categorySlug}` },
            /* Le fil d'Ariane nommait `shortName` — « Côte de bœuf maturée »
             * pour une pièce dont le nom est « Côte de bœuf maturée sur os ».
             * Rien n'était tronqué : c'est le champ qui est court. Mais un fil
             * d'Ariane n'est pas une vignette, c'est un repère d'orientation —
             * il doit nommer la page où l'on est, avec son nom réel. Dès que
             * deux pièces d'un même rayon partagent un `shortName`, le dernier
             * maillon cesse d'identifier quoi que ce soit.
             *
             * `shortName` reste employé là où il a un sens : les cartes, le
             * panier, les libellés d'action — des endroits où la place est
             * comptée. Ici, elle ne l'est pas. */
            { label: product.name },
          ]}
        />

        {recalls.length > 0 && (
          <section
            aria-labelledby="rappel-produit"
            className="mb-6 rounded-lg border-2 border-bordeaux-700 bg-bordeaux-50 p-5"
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
          reviews={reviews}
          ratingSummary={ratingSummary ?? reviewPage.summary ?? { average: 0, count: 0, distribution: { stars: [0,0,0,0,0], percents: [0,0,0,0,0] }, withReply: 0, verifiedPercent: 0 }}
          crossSell={crossSellProducts}
          availability={availabilityBySlug[product.slug] ?? []}
          crossSellAvailability={availabilityBySlug}
          glossary={glossary}
          recipes={recipeList.filter((recipe) => recipe.recommendedCutSlugs.includes(product.slug))}
          preference={preference ? { summary: preferenceSummary(preference), note: preference.note, thicknessMm: preference.thicknessMm } : null}
          /* Le rappel descend jusqu'au bouton d'achat. Le bandeau du haut dit
           * « ne pas consommer » ; sans cette prop, les quatre boutons de la
           * page continuaient de proposer la pièce, actifs. */
          recall={recalls[0] ? { lotCode: recalls[0].lotCode } : null}
        />
      </div>
    </>
  );
}
