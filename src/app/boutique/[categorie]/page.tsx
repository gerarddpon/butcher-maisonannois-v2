import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/shared/components/breadcrumbs";
import { catalogueService } from "@/services/catalogue-service";
import { SectionHeader } from "@/shared/ui";
import { CategoryListing } from "@/features/catalogue/components/category-listing";
import { availabilityForProducts } from "@/portal/services/availability";
import { breadcrumbJsonLd, categoryJsonLd, serializeJsonLd } from "@/shared/lib/json-ld";

type Params = { categorie: string };

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { categorie } = await params;
  const category = await catalogueService.getCategory(categorie);
  if (!category) return { title: "Rayon introuvable" };
  return {
    title: category.seo.title,
    description: category.seo.description,
    alternates: { canonical: `/boutique/${category.slug}` },
    openGraph: { title: category.seo.title, description: category.seo.description, images: [category.image] },
  };
}

export default async function CategoryPage({
  params,
  searchParams,
}: {
  params: Promise<Params>;
  searchParams: Promise<{ "sous-rayon"?: string }>;
}) {
  const [{ categorie }, requestedQuery] = await Promise.all([params, searchParams]);
  const [category, products] = await Promise.all([
    catalogueService.getCategory(categorie),
    catalogueService.getProducts({ categorySlug: categorie, pageSize: 60 }),
  ]);

  if (!category) notFound();
  const availabilityBySlug = await availabilityForProducts(products.items.map((product) => product.slug));

  const requested = requestedQuery["sous-rayon"];
  const initialSubcategory =
    requested && category.subcategories?.some((sub) => sub.slug === requested) ? requested : undefined;

  const breadcrumbs = breadcrumbJsonLd([
    { name: "Accueil", path: "/" },
    { name: "Le comptoir", path: "/boutique" },
    { name: category.name, path: `/boutique/${category.slug}` },
  ]);

  return (
    <div>
      <script type="application/ld+json">{serializeJsonLd(breadcrumbs)}</script>
      <script type="application/ld+json">{serializeJsonLd(categoryJsonLd(category, products.total))}</script>

      <Breadcrumbs
        className="shell pt-5"
        items={[{ label: "Accueil", href: "/" }, { label: "Le comptoir", href: "/boutique" }, { label: category.name }]}
      />

      <header className="shell pt-4">
        <div className="flex items-center gap-4 border-b border-lin-200 pb-4">
          <div className="relative hidden h-10 w-18 shrink-0 sm:block">
            <Image
              src={category.image}
              alt=""
              fill
              priority
              sizes="72px"
              className="object-contain"
            />
          </div>

          <div className="min-w-0 flex-1">
            <h1 className="font-serif text-h2 leading-tight text-ardoise-900">{category.name}</h1>
            <p className="measure mt-1 text-small leading-snug text-ardoise-600">{category.editorialTitle}</p>
          </div>

          <div className="shrink-0 text-right">
            <p className="text-small font-semibold tabular-nums text-ardoise-900">
              {products.total} produit{products.total > 1 ? "s" : ""}
            </p>
            <p className="mt-0.5 hidden text-caption text-ardoise-500 sm:block">
              Découpe à la commande · Retrait gratuit
            </p>
          </div>
        </div>
      </header>

      <div className="shell">
        <CategoryListing
          initialProducts={products.items}
          initialAvailabilityBySlug={availabilityBySlug}
          facets={products.facets}
          total={products.total}
          category={category}
          initialSubcategory={initialSubcategory}
        />
      </div>

      <section className="shell mt-14" aria-labelledby="mot-rayon">
        <div className="border-t border-lin-200 pt-6 lg:flex lg:gap-12">
          <div className="lg:w-64 lg:shrink-0">
            <SectionHeader overline="Le rayon" title="Le mot du boucher" anchor="mot-rayon" />
          </div>
          <p className="measure mt-3 text-small leading-relaxed text-ardoise-600 lg:mt-0">{category.editorialText}</p>
        </div>
      </section>

      <section className="section-y mt-16 bg-lin-100">
        <div className="shell grid gap-10 lg:grid-cols-2 lg:gap-16">
          <div>
            <SectionHeader overline="Le conseil du boucher" title="Comment choisir la quantité ?" />
            <p className="measure mt-4 text-small leading-relaxed text-ardoise-600">
              Comptez 200 à 250 g par personne pour une pièce à griller, 300 à 350 g avec os pour un gigot, 150 à 200 g
              pour les merguez et saucisses. Notre sélecteur de poids fait le calcul pour vous : indiquez le nombre de
              convives, nous vous proposons le grammage.
            </p>
          </div>
          <div className="border-t border-lin-400 pt-6 lg:border-l lg:border-t-0 lg:pl-16 lg:pt-0">
            <p className="overline">Prix &amp; tolérance</p>
            <p className="measure mt-3 text-small leading-relaxed text-ardoise-600">
              Tous nos prix sont affichés TTC, au kilo pour les pièces vendues au poids. Le poids réel d&apos;une pièce
              découpée à la main varie de ±5 % : le prix final est ajusté après pesée, et vous ne payez jamais plus de
              105 % du montant estimé.
            </p>
            <Link
              href="/livraison-retrait"
              className="mt-4 tap gap-1.5 text-small font-semibold text-bordeaux-700 hover:underline hover:underline-offset-4"
            >
              Comprendre la tolérance artisanale
              <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                <path d="M2.5 8h11M9 3.5 13.5 8 9 12.5" />
              </svg>
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
