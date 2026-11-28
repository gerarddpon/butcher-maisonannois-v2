/* ─────────────────────────────────────────────────────────────────────────
 * SERVICE D'AVIS — PRD-05
 *
 * Jusqu'ici, les avis d'une pièce se lisaient par `orderService.getReviews()`,
 * c'est-à-dire par le service des commandes : la fiche produit demandait au
 * même client de lui rendre le produit, sa catégorie, le glossaire et les six
 * commentaires. Ce n'est pas seulement un détail d'architecture : c'est ce qui
 * rendait impossible une distribution des notes.
 *
 * `ratings: { average, count }` vit sur le produit — c'est un résumé
 * dénormalisé, bon pour une carte de rayon, incapable de dire combien d'avis
 * portent 3 étoiles. La distribution, elle, se calcule sur les avis eux-mêmes,
 * et les avis ne sont pas dans le modèle produit : ils ont leur propre cycle
 * de vie (dépôt, modération, réponse de la maison). D'où une API séparée,
 * comme sur toute place de marché sérieuse : la fiche se charge vite sans les
 * avis, et le bloc d'avis se charge à part, avec sa propre latence.
 *
 * ── Ce que cette API garantit ────────────────────────────────────────────
 *   · **cohérence** — `summary.count`, la somme de la distribution et la
 *     longueur de `reviews` sortent du MÊME tableau. Il est donc impossible
 *     d'afficher « 312 avis » au-dessus d'une distribution qui en totalise 2.
 *     C'est la faute que PRD-05 devait empêcher, et elle est rendue
 *     structurellement impossible plutôt que corrigée à la main ;
 *   · **exhaustivité déclarée** — l'état dit si les avis rendus sont TOUS les
 *     avis ou seulement les plus récents. Un bloc qui affiche « 4,9 · 312
 *     avis » puis cinq commentaires doit dire qu'il en montre cinq sur 312 ;
 *   · **pagination** — `page`/`pageSize` pour la page complète, avec le
 *     total ; le résumé ne charge que la première page.
 * ───────────────────────────────────────────────────────────────────────── */

import type { Review } from "@/core/domain/orders";
import { mockReviews } from "@/mocks/data/content";
import { isMock } from "@/core/config/env";
import { http } from "./http/client";
import { simulateLatency } from "./http/client";

/* ── Types publics ───────────────────────────────────────────────────────── */

/** Répartition par étoiles. Index 0 = 1 étoile … index 4 = 5 étoiles. */
export type StarCounts = [number, number, number, number, number];

export type RatingDistribution = {
  /** Nombre d'avis par note, de 1 à 5 étoiles. */
  stars: StarCounts;
  /** Part de chaque note, en pourcentage arrondi — la somme vaut 100. */
  percents: StarCounts;
};

export type ReviewSummary = {
  /** Moyenne calculée SUR LES AVIS REÇUS, pas la valeur dénormalisée du produit. */
  average: number;
  /** Nombre total d'avis attachés à la pièce. */
  count: number;
  distribution: RatingDistribution;
  /** Nombre d'avis portant une réponse de la Maison — signal de sérieux. */
  withReply: number;
  /** Part des avis vérifiés, en pourcentage. */
  verifiedPercent: number;
};

export type ReviewPage = {
  summary: ReviewSummary;
  /** Avis de la page demandée. */
  reviews: Review[];
  /** Vrai si `reviews` contient TOUS les avis de la pièce. */
  complete: boolean;
  page: number;
  pageSize: number;
  totalPages: number;
};

export type ReviewQuery = {
  /** Page demandée, à partir de 1. */
  page?: number;
  /** Nombre d'avis par page. Plafonné à `MAX_PAGE_SIZE`. */
  pageSize?: number;
  /** Tri d'affichage. « useful » = les plus longs d'abord (proxy d'utilité,
   *  faute de compteur de votes dans le modèle — on ne l'invente pas). */
  sort?: "recent" | "oldest" | "highest" | "lowest" | "useful";
  /** Ne garder qu'une note. */
  stars?: 1 | 2 | 3 | 4 | 5;
};

export const MAX_PAGE_SIZE = 20;
export const DEFAULT_PAGE_SIZE = 6;

/* ── Calculs, exportés pour être testés et réutilisés ────────────────────── */

const emptyStars = (): StarCounts => [0, 0, 0, 0, 0];

/** Distribution d'un jeu d'avis. Toujours calculée sur les avis fournis. */
export function distributionOf(reviews: Review[]): RatingDistribution {
  const stars = emptyStars();
  for (const review of reviews) {
    const index = Math.min(5, Math.max(1, Math.round(review.rating))) - 1;
    stars[index] += 1;
  }
  const total = reviews.length;
  /* Arrondi au plus proche, puis correction sur la plus grande part : sans
   * cela, cinq pourcentages arrondis peuvent sommer à 99 ou 101, et une barre
   * de distribution qui ne fait pas 100 % est un défaut visible. */
  const percents = emptyStars();
  if (total > 0) {
    const bruts = stars.map((n) => (n / total) * 100);
    const arrondis = bruts.map((p) => Math.round(p));
    const ecart = 100 - arrondis.reduce((sum, p) => sum + p, 0);
    if (ecart !== 0) {
      const plusGrand = bruts.indexOf(Math.max(...bruts));
      arrondis[plusGrand] += ecart;
    }
    arrondis.forEach((p, index) => {
      percents[index] = p;
    });
  }
  return { stars, percents };
}

/** Résumé cohérent : moyenne, compte et distribution du MÊME tableau. */
export function summaryOf(reviews: Review[]): ReviewSummary {
  const count = reviews.length;
  const distribution = distributionOf(reviews);
  /* Moyenne pondérée par la distribution, et non par addition flottante :
   * même résultat, mais la source est la même que celle des barres, donc les
   * deux ne peuvent pas diverger. */
  const sommeEtoiles = distribution.stars.reduce((sum, n, index) => sum + n * (index + 1), 0);
  const average = count === 0 ? 0 : Math.round((sommeEtoiles / count) * 10) / 10;
  const withReply = reviews.filter((review) => review.staffReply).length;
  const verified = reviews.filter((review) => review.verified).length;
  const verifiedPercent = count === 0 ? 0 : Math.round((verified / count) * 100);
  return { average, count, distribution, withReply, verifiedPercent };
}

function trier(reviews: Review[], sort: ReviewQuery["sort"]): Review[] {
  const copy = [...reviews];
  switch (sort) {
    case "oldest":
      return copy.sort((a, b) => +new Date(a.createdAt) - +new Date(b.createdAt));
    case "highest":
      return copy.sort((a, b) => b.rating - a.rating || +new Date(b.createdAt) - +new Date(a.createdAt));
    case "lowest":
      return copy.sort((a, b) => a.rating - b.rating || +new Date(b.createdAt) - +new Date(a.createdAt));
    case "useful":
      /* Pas de compteur de votes dans le modèle : la longueur du commentaire
       * est le seul signal d'utilité disponible. On l'assume — le tri
       * s'appelle « les plus détaillés » dans l'interface, pas « les plus
       * utiles », pour ne pas promettre un classement qu'on ne sait pas faire. */
      return copy.sort((a, b) => b.body.length - a.body.length);
    default:
      return copy.sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));
  }
}

/* ── Interface ───────────────────────────────────────────────────────────── */

export type ReviewService = {
  /** Résumé seul — ce que la fiche affiche en tête de bloc, sans commentaires. */
  getRatingSummary(productSlug: string): Promise<ReviewSummary>;
  /** Une page d'avis + le résumé. `reviews` peut être vide. */
  getProductReviews(productSlug: string, query?: ReviewQuery): Promise<ReviewPage>;
};

/* ── Implémentation de démonstration ─────────────────────────────────────── */

const mockReviewService: ReviewService = {
  async getRatingSummary(productSlug) {
    await simulateLatency(120);
    return summaryOf(mockReviews.filter((review) => review.productSlug === productSlug));
  },

  async getProductReviews(productSlug, query = {}) {
    await simulateLatency(160);
    const tous = mockReviews.filter((review) => review.productSlug === productSlug);
    const filtre = query.stars ? tous.filter((review) => Math.round(review.rating) === query.stars) : tous;
    const pageSize = Math.min(MAX_PAGE_SIZE, Math.max(1, query.pageSize ?? DEFAULT_PAGE_SIZE));
    const totalPages = Math.max(1, Math.ceil(filtre.length / pageSize));
    const page = Math.min(Math.max(1, query.page ?? 1), totalPages);
    const triees = trier(filtre, query.sort);
    const reviews = triees.slice((page - 1) * pageSize, page * pageSize);

    return {
      /* Le résumé porte sur TOUS les avis de la pièce, jamais sur le filtre :
       * une distribution qui changerait quand on filtre par note serait un
       * contresens — c'est justement le filtre qui a besoin du total. */
      summary: summaryOf(tous),
      reviews,
      complete: reviews.length === tous.length,
      page,
      pageSize,
      totalPages,
    };
  },
};

/* ── Implémentation HTTP (API réelle, à brancher) ────────────────────────── */

const apiReviewService: ReviewService = {
  getRatingSummary: (slug) => http<ReviewSummary>(`/products/${slug}/rating-summary`),
  getProductReviews: (slug, query = {}) => {
    const params = new URLSearchParams();
    if (query.page) params.set("page", String(query.page));
    if (query.pageSize) params.set("pageSize", String(query.pageSize));
    if (query.sort) params.set("sort", query.sort);
    if (query.stars) params.set("stars", String(query.stars));
    const suffixe = params.size > 0 ? `?${params.toString()}` : "";
    return http<ReviewPage>(`/products/${slug}/reviews${suffixe}`);
  },
};

export const reviewService: ReviewService = isMock ? mockReviewService : apiReviewService;
