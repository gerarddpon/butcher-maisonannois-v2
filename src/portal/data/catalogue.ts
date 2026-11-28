/**
 * Index rayon ← produit.
 * ────────────────────────────────────────────────────────────────────────────
 * Les lignes de commande portent le *slug* du produit, pas son rayon. Or la
 * règle applicable (TVA, périssabilité, droit de rétractation, délai de
 * réclamation) est **par rayon**. Cette projection est donc la seule passerelle
 * autorisée entre une ligne et une règle de marché.
 *
 * Elle est centralisée ici parce que trois modules en dépendent (statuts,
 * habilitations, documents) et qu'une divergence entre eux serait une erreur de
 * conformité silencieuse.
 *
 * En production, l'index vient du service catalogue ; en démonstration, il est
 * bâti une fois depuis les données de la boutique.
 */

import { mockProducts } from "@/mocks/data/products";
import { getMarketConfig } from "@/portal/config/market";

/** Rayon de repli : ce qui n'est pas identifié est traité comme préparé maison
 *  (périssable, non rétractable) — le choix prudent. */
export const FALLBACK_CATEGORY = "preparations-maison";

const categoryBySlug = new Map(mockProducts.map((product) => [product.slug, product.categorySlug]));

/** Rayons connus de la règle de marché, y compris ceux qu'aucun produit du
 *  catalogue ne porte encore (accessoires, cartes cadeaux). */
const configuredCategories = new Set(Object.keys(getMarketConfig().categoryRules));

export function categorySlugOf(productSlug: string): string {
  /* Certaines lignes de commande portent « rayon/produit » : on accepte les
   * deux formes pour ne pas dépendre d'un détail de sérialisation. */
  const direct = categoryBySlug.get(productSlug);
  if (direct) return direct;
  const head = productSlug.split("/")[0];
  if (categoryBySlug.has(head)) return categoryBySlug.get(head) as string;
  if (configuredCategories.has(head)) return head;
  if (mockProducts.some((product) => product.categorySlug === head)) return head;
  return FALLBACK_CATEGORY;
}

export const productBySlug = (productSlug: string) =>
  mockProducts.find((product) => product.slug === productSlug) ?? null;
