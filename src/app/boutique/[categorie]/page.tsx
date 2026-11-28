import type { Metadata } from "next";
import Link from "next/link";
import { Breadcrumbs } from "@/shared/components/breadcrumbs";
import { notFound } from "next/navigation";
import { catalogueService } from "@/services/catalogue-service";
import { SectionHeader } from "@/shared/ui";
import { CategoryListing } from "@/features/catalogue/components/category-listing";
import { availabilityForProducts } from "@/portal/services/availability";

/* Le segment s'appelle [categorie] : c'est la clé fournie par Next. */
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
  /** `?sous-rayon=grillades` : arrivée depuis la bande « Par besoin » de la
   *  boutique. On valide le slug contre les sous-rayons publiés du rayon. */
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

  return (
    <div>
      {/* ── Fil d'Ariane ────────────────────────────────────────────────── */}
      <Breadcrumbs
        className="shell pt-5"
        items={[{ label: "Accueil", href: "/" }, { label: "Le comptoir", href: "/boutique" }, { label: category.name }]}
      />

      {/* ── En-tête de rayon — RÉSUMÉ, PAS UN ÉDITORIAL ───────────────────
       * Objectif de la recette (point 3.2) : atteindre le catalogue vite,
       * sans défilement inutile. L'ancien en-tête occupait 368 px et posait
       * comme titre le slogan du rayon (« L'agneau du dimanche et des
       * grandes tablées ») : le visiteur devait lire une accroche pour
       * savoir dans quel rayon il était, et la première pièce tombait sous
       * la ligne de flottaison.
       *
       * Désormais :
       *   · le titre est le nom du rayon, un mot : « Agneau » ;
       *   · l'ancienne accroche descend d'un cran et devient la description ;
       *   · le compteur et les deux garanties tiennent sur la même ligne ;
       *   · le packshot passe de 160 px à 56 px, aligné à droite.
       * Hauteur mesurée : 368 px → ~120 px. Le texte éditorial complet n'est
       * pas perdu : il vit en fin de rayon, dans « Le mot du boucher ».
       *
       * Point 3.3 : la bande « rayons » globale n'apparaît plus ici (elle
       * n'a jamais de sens après avoir choisi un rayon). Elle reste sur la
       * page comptoir `/boutique`, après « Par besoin ». */}
      <header className="shell pt-4">
        <div className="flex items-center gap-4 border-b border-lin-200 pb-4">
          {/* Visuel détouré 16:9 : le cadre suit le ratio du fichier, sinon le
            * PNG flottait dans un carré de 64 px avec deux bandes vides. */}
          <div className="relative hidden h-10 w-[72px] shrink-0 sm:block">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={category.image}
              alt=""
              className="absolute inset-0 size-full object-contain"
              fetchPriority="high"
            />
          </div>

          <div className="min-w-0 flex-1">
            {/* L'eyebrow (« Gigot, côtelette, mouflon, méchoui ») est retiré
             * sur la page rayon (recette §3.2) : au-dessus d'un titre qui dit
             * déjà « Agneau », il répétait une énumération de découpes sans
             * aider à se repérer. Il reste porté par les données du rayon —
             * c'est la page qui choisit de ne pas l'afficher, pas une règle
             * CSS qui le masque. Le nom du rayon est le seul titre. */}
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

      {/* ── Le mot du rayon : texte éditorial complet, déplacé ici ─────────
        * Il vivait dans l'en-tête, où il repoussait le catalogue de 200 px. En
        * fin de rayon il joue son vrai rôle : après les pièces, il explique ce
        * qu'on vient de voir. Rien n'est retiré à la copie. */}
      <section className="shell mt-14" aria-labelledby="mot-rayon">
        <div className="border-t border-lin-200 pt-6 lg:flex lg:gap-12">
          <div className="lg:w-64 lg:shrink-0">
            <SectionHeader overline="Le rayon" title="Le mot du boucher" anchor="mot-rayon" />
          </div>
          <p className="measure mt-3 text-small leading-relaxed text-ardoise-600 lg:mt-0">{category.editorialText}</p>
        </div>
      </section>

      {/* ── Bloc pédagogique : 2 colonnes sobres, sans encadré lourd ─────── */}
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
            <p className="overline">Prix & tolérance</p>
            <p className="measure mt-3 text-small leading-relaxed text-ardoise-600">
              Tous nos prix sont affichés TTC, au kilo pour les pièces vendues au poids. Le poids réel d'une pièce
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
