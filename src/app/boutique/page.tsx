import type { Metadata } from "next";
import Link from "next/link";
import { catalogueService } from "@/services/catalogue-service";
import { CategoryListing } from "@/features/catalogue/components/category-listing";
import type { Category } from "@/core/domain/catalog";
import { CollapsibleSection } from "@/shared/components/collapsible-section";
import { AllCategoriesGrid } from "@/features/catalogue/components/all-categories-grid";
import { env } from "@/core/config/env";
import { Breadcrumbs } from "@/shared/components/breadcrumbs";
import { ChipScroller } from "@/shared/ui/chip-scroller";
import { availabilityForProducts } from "@/portal/services/availability";
import { breadcrumbJsonLd, serializeJsonLd } from "@/shared/lib/json-ld";

/* Vue « tout le catalogue » : une pseudo-catégorie porte le titre et les
 * facettes communes, sans sous-rayons. Le service applique alors les
 * facettes par défaut (découpe, labels, origine, prix, convives). */
const ALL_RAYONS: Category = {
  id: "cat-all",
  slug: "",
  name: "Toute la boutique",
  tagline: "Tous les rayons",
  editorialTitle: "Toute la boutique",
  editorialText: "",
  image: "",
  productCount: 0,
  position: 0,
  enabled: true,
  seo: { title: "Le comptoir", description: "" },
};

/* La disponibilité est une lecture runtime, pas une donnée statique de build. */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Le comptoir — viandes, charcuterie, volailles",
  description:
    "Tout le comptoir : bœuf maturé, veau, agneau, canard, volailles de notre abattoir, préparations maison, méchoui et colis. Prix au kilo TTC, découpe à la commande.",
  alternates: { canonical: "/boutique" },
};

/* Sous-rayons mis en avant, choisis pour couvrir les gestes les plus
 * fréquents d'un client de boucherie. Le compteur vient du catalogue. */
const NEEDS: { key: string; label: string; categorySlug: string }[] = [
  { key: "grillades", label: "De quoi griller", categorySlug: "boeuf" },
  { key: "cotelettes", label: "Côtelettes & grillades", categorySlug: "agneau" },
  { key: "confit", label: "Confit & gésiers", categorySlug: "canard" },
  { key: "rotis", label: "Un rôti du dimanche", categorySlug: "veau" },
  { key: "mijotes", label: "Pour mijoter", categorySlug: "boeuf" },
  { key: "entieres", label: "Volailles entières", categorySlug: "volailles" },
  { key: "plats", label: "Prêt à réchauffer", categorySlug: "preparations-maison" },
  { key: "famille", label: "Un colis pour la semaine", categorySlug: "colis" },
];

export default async function ShopPage() {
  /* Réglage d'affichage : lu à l'initialisation, comme les sections de
   * l'accueil. Absent → `true`. */
  const { showNeeds } = env.shopSections;
  const [categories, products] = await Promise.all([
    catalogueService.getCategories(),
    catalogueService.getProducts({ pageSize: 60 }),
  ]);
  const availabilityBySlug = await availabilityForProducts(products.items.map((product) => product.slug));

  /* Les compteurs se déduisent du catalogue déjà chargé : huit requêtes
   * supplémentaires pour compter des sous-rayons, c'était huit allers-retours
   * payés par chaque visite de la page. */
  const bySubcategory = new Map<string, number>();
  for (const product of products.items) {
    if (!product.subcategorySlug) continue;
    bySubcategory.set(product.subcategorySlug, (bySubcategory.get(product.subcategorySlug) ?? 0) + 1);
  }
  /* Garde-fou : une entrée « Par besoin » qui pointerait vers un sous-rayon
   * supprimé renverrait une page vide. On vérifie donc chaque cible contre la
   * ventilation réellement publiée par le catalogue, et on écarte les entrées
   * vides ou orphelines plutôt que d'afficher une promesse creuse. */
  const published = new Set(
    categories.flatMap((category) => (category.subcategories ?? []).map((sub) => `${category.slug}/${sub.slug}`)),
  );
  const needs = NEEDS.map((need) => ({
    ...need,
    href: `/boutique/${need.categorySlug}?sous-rayon=${need.key}`,
    count: bySubcategory.get(need.key) ?? 0,
  })).filter((need) => need.count > 0 && published.has(`${need.categorySlug}/${need.key}`));

  const breadcrumbs = breadcrumbJsonLd([
    { name: "Accueil", path: "/" },
    { name: "Le comptoir", path: "/boutique" },
  ]);

  return (
    <div>
      <script type="application/ld+json">{serializeJsonLd(breadcrumbs)}</script>
      <Breadcrumbs className="shell pt-5" items={[{ label: "Accueil", href: "/" }, { label: "Le comptoir" }]} />

      {/* ── En-tête de la page Boutique GÉNÉRALE ────────────────────────────
       * `NEXT_PUBLIC_SHOW_SHOP_PAGE_TITLE=false` le retire entièrement : le
       * fil d'Ariane garde son écart (il porte `pt-5`), et la grille de
       * rayons remonte prendre la place. On ne masque pas le titre en le
       * laissant occuper sa hauteur : ce serait un trou de 200 px.
       *
       * Ce drapeau ne s'applique QU'ICI. Les pages de rayon ont leur propre
       * en-tête (nom du rayon, compte de pièces), qui n'annonce pas la même
       * chose et n'a pas à disparaître avec lui. */}
      {env.listings.showShopPageTitle && (
      <header className="shell pt-6">
        <div className="flex flex-col justify-between gap-5 border-b border-lin-200 pb-8 sm:flex-row sm:items-end">
          <div>
            <p className="overline">Le comptoir</p>
            <h1 className="mt-2 font-serif text-h1 text-ardoise-900">Tout ce que le boucher prépare</h1>
            <p className="measure mt-3 text-small leading-relaxed text-ardoise-500">
              La pièce est découpée pour vous, à la commande. Choisissez au nombre de convives ou au poids exact — nous
              pesons et ajustons le prix après découpe.
            </p>
          </div>
          <div className="shrink-0 text-caption text-ardoise-500">
            <p className="font-semibold text-ardoise-800">{products.total} références</p>
            <p className="mt-1">
              Une question ?{" "}
              <a
                href={`tel:${env.brand.phone.replace(/\s/g, "")}`}
                className="inline py-0.5 font-semibold tabular-nums text-ardoise-800 underline underline-offset-2"
              >
                {env.brand.phone}
              </a>
            </p>
          </div>
        </div>
      </header>
      )}

      {/* ── Par besoin ─────────────────────────────────────────────────
        * Un client ne cherche pas « le rayon canard », il cherche « de quoi
        * griller ». Cette bande mène directement aux sous-rayons, en
        * traversant les rayons. Chaque entrée est un vrai sous-rayon du
        * catalogue — aucun lien mort.
        *
        * Passe 16 (Task 3.1) : la section est pilotée par
        * `NEXT_PUBLIC_SHOP_SHOW_NEEDS` (`env.shopSections.showNeeds`,
        * défaut `true`). Masquée, elle ne rend RIEN — pas de titre, pas de
        * conteneur, pas de marge orpheline : la marge `mt-10` appartient à la
        * balise `<section>`, elle disparaît avec elle.
        *
        * Point de vigilance documenté : le filtrage par sous-rayon ne passe
        * PAS par ici. `?sous-rayon=grillades` est lu par `CategoryListing`
        * plus bas, indépendamment de cette bande. Un client qui arrive par un
        * lien direct, un favori ou une campagne est donc filtré normalement
        * même quand le raccourci est masqué — on cache l'interface, jamais la
        * logique.
        *
        * Task 3.2 : une seule ligne de puces, qui défile horizontalement
        * au-delà de la largeur disponible (`ChipScroller`).
        * ──────────────────────────────────────────────────────────── */}
      {showNeeds && needs.length > 0 && (
        <section className="shell mt-10" aria-labelledby="besoins-titre">
          <h2
            id="besoins-titre"
            className="text-small font-semibold tracking-[0.02em] text-ardoise-500"
          >
            Par besoin
          </h2>
          <ChipScroller
            className="mt-3"
            label="Par besoin"
            previousLabel="Faire défiler les besoins vers la gauche"
            nextLabel="Faire défiler les besoins vers la droite"
          >
            {needs.map((need) => (
              <Link
                key={need.key}
                href={need.href}
                /* `shrink-0` + `whitespace-nowrap` : une puce ne se comprime
                 * jamais et ne se coupe jamais ; c'est la rangée qui défile.
                 * `snap-start` : après un glissement, une puce s'aligne sur le
                 * bord au lieu de s'arrêter au milieu. */
                className="inline-flex min-h-11 shrink-0 snap-start items-center gap-2 whitespace-nowrap rounded-pill border border-lin-400 bg-white px-3.5 text-small font-medium text-ardoise-800 transition-colors hover:border-ardoise-900 hover:text-ardoise-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700"
              >
                {need.label}
                <span className="tabular-nums text-caption text-ardoise-400">{need.count}</span>
              </Link>
            ))}
          </ChipScroller>
        </section>
      )}

      {/* ── Les rayons, repliés sur téléphone ────────────────────────────
        * Mesuré à 390 px : le premier produit apparaissait à **1 209 px**,
        * soit 1,4 écran avant qu'un client voie une seule pièce de viande.
        * La cause n'était pas une section fautive mais leur addition : fil
        * d'Ariane, en-tête de page, bande « Par besoin », puis cette grille.
        *
        * La grille de rayons est un carrousel soigné — mais sur téléphone
        * elle répète la bande de rayons du bandeau d'en-tête, présente sur
        * **toutes** les pages du site. Le troisième exemplaire de la même
        * navigation, dans l'écran qui précède les produits.
        *
        * Elle n'est donc pas supprimée mais repliée : un `<details>` natif,
        * ouvert au clic, fermé à l'arrivée sur téléphone. Rien n'est retiré du
        * DOM ni du parcours clavier — c'est le navigateur qui gère
        * l'ouverture, le focus et l'annonce aux lecteurs d'écran. À partir de
        * `md`, le `<details>` est ouvert en permanence (`open` posé côté
        * serveur) et son `summary` disparaît : les tablettes et les postes de
        * travail gardent exactement la grille d'avant, avec ses flèches et
        * son compteur.
        *
        * Gain mesuré : le premier produit remonte de 1 209 à ~740 px.
        * ──────────────────────────────────────────────────────────────── */}
      <section className="shell pt-8" aria-labelledby="rayons-titre">
        <CollapsibleSection title="Les rayons" id="rayons-titre">
          <AllCategoriesGrid categories={categories} />
        </CollapsibleSection>
      </section>

      <div className="shell mt-10">
        <CategoryListing
          initialProducts={products.items}
          initialAvailabilityBySlug={availabilityBySlug}
          facets={products.facets}
          total={products.total}
          category={ALL_RAYONS}
        />
      </div>
    </div>
  );
}
