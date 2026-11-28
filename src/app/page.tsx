import type { Metadata } from "next";
import Link from "next/link";
import { catalogueService } from "@/services/catalogue-service";
import { fulfilmentService } from "@/services/fulfilment-service";
import { orderService } from "@/services/order-service";
import { ProductCard } from "@/shared/components/product-card";
import { SectionHeader } from "@/shared/ui";
import { env } from "@/core/config/env";
import { NextSlotNotice } from "@/features/catalogue/components/next-slot-notice";
import { availabilityForProducts } from "@/portal/services/availability";
import { FeaturedRail } from "@/features/catalogue/components/featured-rail";
import {
  HomeHero,
  CategoryRail,
  EventBand,
  StepsExplainer,
  MaisonBand,
  ReviewStrip,
  StoreStrip,
  ExceptionalRow,
  RecipeRow,
  ClosingBand,
} from "@/features/catalogue/components/home-sections";

/* Le statut stock est relu par requête ; il ne doit pas être figé dans le HTML de build. */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: `${env.brand.name} — boucherie artisanale depuis ${env.brand.since}`,
  description:
    "Boucherie-charcuterie artisanale à Sannois, Franconville et Ermont. Viandes maturées sur os, volailles abattues sur place. Retrait Click & Collect ou livraison réfrigérée 24/48 h.",
  alternates: { canonical: "/" },
};

/* Page d'accueil — 7 bandes, un seul rythme vertical.
 * Ordre : promesse · rayons · sélection · grandes tables · méthode · maison ·
 * avis · boutiques · recettes. Chaque bande a UN rôle : on ne répète pas. */

export default async function HomePage() {
  const [categories, featured, exceptional, stores, reviews, recipes, heritage] = await Promise.all([
    catalogueService.getCategories(),
    /* La sélection de la semaine suit `NEXT_PUBLIC_FEATURED_PRODUCTS_MAX`
     * (12 par défaut) et non plus quatre en dur : quatre était un choix de
     * mise en page devenu une contrainte de contenu. */
    catalogueService.getFeatured(env.home.featuredProductsMax),
    catalogueService.getExceptional(),
    fulfilmentService.getStores(),
    orderService.getReviews(),
    orderService.getRecipes(),
    orderService.getHeritage(),
  ]);
  const availabilityBySlug = await availabilityForProducts(featured.map((product) => product.slug));

  const spotlight = featured[0];
  const sections = env.homepageSections;

  return (
    <>
      <HomeHero spotlight={spotlight} />

      {/* Rayons — rail compact, 8 entrées sur une seule ligne desktop.
        * `pt` réduit (et non le plein intervalle) : c'est la première bande
        * après le hero, dont le fond lin-50 est déjà le sien. Le critère de
        * recette demande que le titre des rayons ET le premier tiers de
        * l'imagerie soient visibles sur un laptop moyen (1 280 × 800) ; avec
        * 88 px d'écart en haut, le titre tombait 5 px sous la ligne. */}
      <section className="pb-[var(--section-y)] pt-5 sm:pt-6" aria-labelledby="rayons-titre">
        <div className="shell">
          {/* La phrase « Huit familles, une seule exigence… » est retirée :
            * elle annonçait ce que la grille montre, et repoussait le premier
            * rayon sous la ligne de flottaison d'un laptop (critère 3). Le
            * titre et le lien suffisent à porter la bande. */}
          <SectionHeader anchor="rayons-titre"
            overline="Le comptoir"
            title="Le comptoir, par famille"
            action={
              <Link href="/boutique" className="link-action text-small font-medium text-ardoise-900 focus-visible:underline">
                Tout le catalogue
                <span aria-hidden="true">→</span>
              </Link>
            }
          />
          <div className="mt-8">
            <CategoryRail categories={categories} />
          </div>
        </div>
      </section>

      {/* Sélection du boucher — un rail, jusqu'à 12 pièces */}
      <section className="zone-band section-y" aria-labelledby="selection-titre">
        <div className="shell">
          <SectionHeader anchor="selection-titre"
            overline="Cette semaine"
            title="Les pièces qu'on nous demande"
            description="Les classiques de la maison, à commander toute la semaine."
            action={
              <Link href="/boutique" className="link-action text-small font-medium text-ardoise-900 focus-visible:underline">
                Tout voir
                <span aria-hidden="true">→</span>
              </Link>
            }
          />
          {/* DIS-03 — l'échéance réelle, sous le titre de la bande.
            * `NEXT_PUBLIC_SHOW_FEATURED_COUNTDOWN=false` la retire AVEC son
            * espace : c'est ce qui fait reprendre aux cartes leur hauteur,
            * puisque la bande auto ne réserve rien quand l'élément n'existe
            * pas. */}
          {env.home.showFeaturedCountdown ? <NextSlotNotice /> : null}
          {/* Rail : une rangée, jusqu'à douze pièces, défilement confiné.
            * La grille de quatre laissait trois pièces de la sélection hors
            * de l'accueil sans que personne ne le sache. */}
          <FeaturedRail count={featured.length}>
            {featured.map((product) => (
              <ProductCard key={product.slug} product={product} surface="tint" availability={availabilityBySlug[product.slug]} />
            ))}
          </FeaturedRail>
        </div>
      </section>

      {/* Grandes tables */}

      {/* Méthode — le fond lin reprend, sans filet de séparation.
       * `section-y-compact` : ce bandeau et « Races & exceptions » forment un
       * seul sujet (la méthode). Le demi-intervalle supérieur donne 163 px
       * d'écart optique, comme les autres bandes, au lieu d'un trou de 166 px. */}
      <section id="etapes" className="section-y-compact scroll-mt-24" aria-labelledby="etapes-titre">
        <div className="shell">
          <SectionHeader anchor="etapes-titre"
            overline="Comment ça marche"
            title="De votre panier au billot"
            description="Quatre étapes, aucune surprise : le poids, le prix et l'heure sont annoncés avant que vous ne payiez."
          />
          <div className="mt-8">
            <StepsExplainer />
          </div>
        </div>
      </section>

      {/* Races & exceptions — format liste compacte, pas de cartes hautes.
       * Liste compacte, pas de cartes hautes. Aucun `pt-0` : l'ancien
       * demi-rythme (83 px d'écart optique) collait cette bande à la méthode
       * alors que le sujet est différent ; le plein intervalle la remet à
       * 166 px, comme les autres. */}
      {sections.showRacesExceptions && (
      <section className="section-y" aria-labelledby="exception-titre">
        <div className="shell">
          <SectionHeader anchor="exception-titre"
            overline="Races & exceptions"
            title="Ce qui fait la différence dans l'assiette"
            description="Origine, note de persillé, durée de maturation : trois informations affichées pour chaque pièce."
          />
          <div className="mt-6">
            <ExceptionalRow products={exceptional} />
          </div>
        </div>
      </section>
      )}

      {/* Maison */}
      {sections.showNotreMaison && <MaisonBand heritage={heritage} />}

      {/* Avis */}
      {sections.showIlsReviennent && (
      <section className="section-y" aria-labelledby="avis-titre">
        <div className="shell">
          <SectionHeader anchor="avis-titre"
            overline="Ils reviennent"
            title="Ce que le comptoir entend"
            description={
              /* CNT-02 : le chiffre est une promesse. Il mène à la page qui
               * montre les avis, dit comment ils sont collectés et depuis
               * quand. Il y a déjà « Lire tous les avis » à droite de cette
               * bande : deux liens vers la même page, à 30 px l'un de
               * l'autre, c'est un de trop — le chiffre reste donc du texte. */
              <>4,8 sur 5 · 1 240 avis vérifiés, collectés après retrait ou livraison.</>
            }
            action={
              <Link href="/avis" className="link-action text-small font-medium text-ardoise-900 focus-visible:underline">
                Lire tous les avis
                <span aria-hidden="true">→</span>
              </Link>
            }
          />
          <div className="mt-8">
            <ReviewStrip reviews={reviews.slice(0, 3)} />
          </div>
        </div>
      </section>
      )}

      {/* Boutiques */}
      {/* DIS-04 — la bande méchoui descend sous les bandes transactionnelles.
        * Elle n'est pas un rayon : c'est une offre sur devis. La placer après
        * « Ils reviennent » et avant « Nous trouver » la range du côté du
        * service, pas de l'achat courant — et le plan le demande. */}
      {sections.showGrandesTables && <EventBand />}

      {sections.showNousTrouver && (
      <section className="zone-band section-y" aria-labelledby="boutiques-titre">
        <div className="shell">
          <SectionHeader anchor="boutiques-titre"
            overline="Nous trouver"
            title="Trois comptoirs, un atelier"
            description="Le même atelier, les mêmes bouchers, les mêmes horaires de retrait."
            action={
              <Link href="/boutiques" className="link-action text-small font-medium text-ardoise-900 focus-visible:underline">
                Toutes les adresses
                <span aria-hidden="true">→</span>
              </Link>
            }
          />
          <div className="mt-8">
            <StoreStrip stores={stores} />
          </div>
        </div>
      </section>
      )}

      {/* Recettes */}
      {sections.showRecettesComptoir && (
      <section className="section-y" aria-labelledby="recettes-titre">
        <div className="shell">
          <SectionHeader anchor="recettes-titre"
            overline="Cuisiner"
            title="Les recettes du comptoir"
            description="Les cuissons que nos bouchers recommandent, avec les temps et les températures à cœur."
            action={
              <Link href="/recettes" className="link-action text-small font-medium text-ardoise-900 focus-visible:underline">
                Toutes les recettes
                <span aria-hidden="true">→</span>
              </Link>
            }
          />
          <div className="mt-8">
            <RecipeRow recipes={recipes} />
          </div>
        </div>
      </section>
      )}

      <ClosingBand />
    </>
  );
}
