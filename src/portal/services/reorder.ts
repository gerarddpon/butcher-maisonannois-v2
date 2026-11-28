/**
 * F-15 · Recommander — et le prix « barré ».
 * ────────────────────────────────────────────────────────────────────────────
 * Deux pièges, tous deux juridiques :
 *
 *  1. **Aucun prix périmé ne doit atteindre le paiement.** La reprise est donc
 *     recalculée au prix courant du catalogue, et l'écart est montré *avant*
 *     le passage au panier, ligne par ligne. La commande source sert de
 *     référence, jamais de tarif.
 *  2. **Pas de « prix barré » sur une denrée périssable.** La règle des trente
 *     jours (R10) compare au prix le plus bas pratiqué dans la fenêtre ; elle
 *     est exclue pour les périssables, par configuration et par rayon. Un
 *     réassort de viande fraîche n'affiche donc **aucune** économie annoncée.
 *
 * Le portail ne fabrique pas la commande : il prépare un panier et le remet à la
 * vitrine, qui porte l'obligation de payer (R5) et le tunnel existant.
 */

import type { Order, OrderLine } from "@/core/domain/orders";
import { getMarketConfig, categoryRule, type MarketConfig } from "@/portal/config/market";
import { categorySlugOf, productBySlug } from "@/portal/data/catalogue";
import type { Product } from "@/core/domain/catalog";

export type ReorderLine = {
  slug: string;
  name: string;
  image: string;
  /** Prix payé la dernière fois (centimes). */
  previousCents: number;
  /** Prix courant du catalogue (centimes). */
  currentCents: number;
  deltaCents: number;
  /** Variation en pourcentage, arrondie à une décimale. */
  deltaPercent: number;
  grams: number | null;
  quantity: number;
  available: boolean;
  availabilityNote: string | null;
  /** Prix de référence « barré » — null si la règle ne s'applique pas. */
  priorPriceCents: number | null;
  categoryLabel: string;
  withdrawable: boolean;
};

export type ReorderPlan = {
  orderRef: string;
  lines: ReorderLine[];
  previousTotalCents: number;
  currentTotalCents: number;
  deltaCents: number;
  /** Lignes indisponibles écartées du panier préparé. */
  unavailableCount: number;
  /** Aucune revendication d'économie n'est possible sur ce panier. */
  priorPriceAllowed: boolean;
  priorPriceNote: string;
  warnings: string[];
};

const currentPriceFor = (product: Product, line: OrderLine): number => {
  if (product.saleMode === "weight") {
    const grams = line.realGrams ?? line.estimatedGrams ?? 0;
    return Math.round((product.pricePerKgCents * grams) / 1000) * line.quantity;
  }
  return (product.unitPriceCents ?? product.fromPriceCents ?? product.pricePerKgCents) * line.quantity;
};

export function buildReorderPlan(order: Order, config: MarketConfig = getMarketConfig()): ReorderPlan {
  const warnings: string[] = [];

  const lines: ReorderLine[] = order.lines.map((line) => {
    const product = productBySlug(line.slug);
    const categorySlug = categorySlugOf(line.slug);
    const rule = categoryRule(categorySlug, config);
    const previous = line.finalTotalCents ?? line.estimatedTotalCents;

    if (!product) {
      return {
        slug: line.slug,
        name: line.name,
        image: line.image,
        previousCents: previous,
        currentCents: 0,
        deltaCents: 0,
        deltaPercent: 0,
        grams: line.realGrams ?? line.estimatedGrams,
        quantity: line.quantity,
        available: false,
        availabilityNote: "Ce produit n'est plus au catalogue.",
        priorPriceCents: null,
        categoryLabel: rule.label,
        withdrawable: rule.withdrawable,
      };
    }

    const current = currentPriceFor(product, line);
    const delta = current - previous;
    /* R10 : la fenêtre de référence n'a de sens que sur un prix stable. Sur une
     * denrée périssable, le prix suit l'arrivage — aucune comparaison n'est
     * loyale, la règle est donc désactivée par configuration. */
    const priorAllowed = rule.priorPriceRule && !rule.perishable && config.priceReduction.referenceWindowDays > 0;

    return {
      slug: line.slug,
      name: line.name,
      image: line.image,
      previousCents: previous,
      currentCents: current,
      deltaCents: delta,
      deltaPercent: previous === 0 ? 0 : Number(((delta / previous) * 100).toFixed(1)),
      grams: line.realGrams ?? line.estimatedGrams,
      quantity: line.quantity,
      available: true,
      availabilityNote: null,
      priorPriceCents: priorAllowed && delta < 0 ? previous : null,
      categoryLabel: rule.label,
      withdrawable: rule.withdrawable,
    };
  });

  const available = lines.filter((line) => line.available);
  const previousTotal = lines.reduce((sum, line) => sum + line.previousCents, 0);
  const currentTotal = available.reduce((sum, line) => sum + line.currentCents, 0);

  if (lines.some((line) => !line.available)) {
    warnings.push(
      `${lines.filter((line) => !line.available).length} article(s) ne sont plus disponibles et ne seront pas ajoutés au panier. Aucun substitut n'est choisi à votre place.`,
    );
  }
  if (lines.some((line) => line.deltaCents > 0)) {
    warnings.push("Certains prix ont augmenté depuis votre commande : le total affiché est celui du catalogue actuel.");
  }

  const priorPriceAllowed = lines.some((line) => line.priorPriceCents !== null);
  return {
    orderRef: order.reference,
    lines,
    previousTotalCents: previousTotal,
    currentTotalCents: currentTotal,
    deltaCents: currentTotal - previousTotal,
    unavailableCount: lines.filter((line) => !line.available).length,
    priorPriceAllowed,
    priorPriceNote: priorPriceAllowed
      ? `Comparaison avec le prix le plus bas des ${config.priceReduction.referenceWindowDays} derniers jours, hors promotions cumulées.`
      : "Aucune référence de prix antérieur n'est affichée : les denrées périssables en sont exclues (R10).",
    warnings,
  };
}

/** Charge utile du panier, réduite à ce qui est réellement disponible. */
export function basketPayload(plan: ReorderPlan): { slug: string; grams: number | null; quantity: number }[] {
  return plan.lines
    .filter((line) => line.available)
    .map((line) => ({ slug: line.slug, grams: line.grams, quantity: line.quantity }));
}
