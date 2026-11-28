import type { PortionRule, Product, SaleMode } from "@/core/domain/catalog";

/* ────────────────────────────────────────────────────────────────────────────
 * SMART WEIGHT SELECTOR — moteur de portion.
 * Le sélecteur ne devine rien : toutes les valeurs (grammage par personne,
 * bornes, pas, accroches) viennent de la PortionRule du produit, éditable
 * en back-office.
 * ──────────────────────────────────────────────────────────────────────── */

export type AppetiteKey = "small" | "normal" | "large";

export type AppetiteConfig = { key: AppetiteKey; label: string; multiplier: number; helper: string };

/** Valeurs par défaut — surchargées par les réglages du back-office. */
export const DEFAULT_APPETITES: AppetiteConfig[] = [
  { key: "small", label: "Petit appétit", multiplier: 0.8, helper: "−20 % : entrée + plat léger" },
  { key: "normal", label: "Normal", multiplier: 1, helper: "Portion conseillée par nos bouchers" },
  { key: "large", label: "Gros appétit", multiplier: 1.25, helper: "+25 % : repas unique, sportifs" },
];

export type WeightInput = {
  inputMode: "guests" | "weight" | "piece";
  guests?: number;
  appetite?: AppetiteKey;
  /** Nombre d'enfants comptés pour une demi-portion. */
  children?: number;
  grams?: number;
  quantity?: number;
  /** Pour les produits à la pièce / colis : nombre d'unités. */
  pieces?: number;
  /** Variante de format sélectionnée (colis, ½ agneau…). */
  variantId?: string;
  /** Poids porté par la variante choisie, en grammes. */
  variantGrams?: number;
};

export type WeightEstimate = {
  grams: number;
  quantity: number;
  estimatedGuests: number;
  priceCents: number;
  pricePerKgCents: number;
  tolerance: { minCents: number; maxCents: number; minGrams: number; maxGrams: number };
  /** Messages contextuels à afficher sous le sélecteur. */
  notices: { tone: "info" | "warning"; text: string }[];
};

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

const roundToStep = (value: number, step: number): number => Math.round(value / step) * step;

/** Grammage conseillé pour un nombre de convives donné. */
export const gramsForGuests = (
  rule: PortionRule,
  guests: number,
  appetite: AppetiteKey = "normal",
  children = 0,
  appetites: AppetiteConfig[] = DEFAULT_APPETITES,
): number => {
  const multiplier = appetites.find((a) => a.key === appetite)?.multiplier ?? 1;
  const adultEquivalent = Math.max(0, guests - children) + children * 0.5;
  const raw = adultEquivalent * rule.gramsPerPerson * multiplier;
  return clamp(roundToStep(raw, rule.step), rule.minGrams, rule.maxGrams);
};

/** Combien de convives pour ce poids ? (arrondi bas, jamais 0) */
export const guestsForGrams = (
  rule: PortionRule,
  grams: number,
  appetite: AppetiteKey = "normal",
  appetites: AppetiteConfig[] = DEFAULT_APPETITES,
): number => {
  const multiplier = appetites.find((a) => a.key === appetite)?.multiplier ?? 1;
  const perPerson = rule.gramsPerPerson * multiplier;
  return Math.max(1, Math.floor(grams / perPerson));
};

/** Fourchette de convives (« ≈ 4–5 pers. ») */
export const guestRange = (
  rule: PortionRule,
  grams: number,
  appetite: AppetiteKey = "normal",
  appetites: AppetiteConfig[] = DEFAULT_APPETITES,
): { min: number; max: number } => {
  const multiplier = appetites.find((a) => a.key === appetite)?.multiplier ?? 1;
  const perPerson = rule.gramsPerPerson * multiplier;
  return {
    min: Math.max(1, Math.floor(grams / (perPerson * 1.15))),
    max: Math.max(1, Math.round(grams / (perPerson * 0.9))),
  };
};

export type EstimateContext = {
  product: Pick<Product, "saleMode" | "pricePerKgCents" | "unitPriceCents" | "depositClass" | "leadTimeHours" | "portion">;
  tolerancePercent: number;
  appetites?: AppetiteConfig[];
  /** Un produit « grosse pièce » (méchoui, agneau entier) applique ses propres notices. */
};

export function estimateWeight(input: WeightInput, ctx: EstimateContext): WeightEstimate {
  const { product, tolerancePercent } = ctx;
  const appetites = ctx.appetites ?? DEFAULT_APPETITES;
  const rule = product.portion;
  const quantity = Math.max(1, input.quantity ?? 1);
  const notices: WeightEstimate["notices"] = [];

  let grams = 0;
  if (product.saleMode === "weight") {
    if (input.inputMode === "guests") {
      grams = gramsForGuests(rule, input.guests ?? rule.defaultGuests, input.appetite, input.children ?? 0, appetites);
    } else {
      grams = clamp(roundToStep(input.grams ?? rule.defaultGrams, rule.step), rule.minGrams, rule.maxGrams);
    }
  }

  const estimatedGuests = guestsForGrams(rule, Math.max(grams, rule.minGrams), input.appetite, appetites);

  const priceCents =
    product.saleMode === "weight"
      ? Math.round((product.pricePerKgCents * grams) / 1000) * quantity
      : (product.unitPriceCents ?? 0) * (input.pieces ?? quantity);

  if (grams > rule.heavyGrams) {
    notices.push({
      tone: "warning",
      text: "Grosse pièce : préparation sur commande (+24 h) et arrhes demandées à la réservation.",
    });
  }
  if (product.depositClass === "exception") {
    notices.push({
      tone: "info",
      text: "Pièce d'exception : un arrhes de 50 % est demandé en ligne pour réserver votre découpe.",
    });
  }
  if (product.saleMode === "weight" && input.inputMode === "weight" && grams === rule.minGrams) {
    notices.push({ tone: "info", text: `Quantité minimale de découpe : ${rule.minGrams} g.` });
  }

  return {
    grams,
    quantity,
    estimatedGuests,
    priceCents,
    pricePerKgCents: product.pricePerKgCents,
    tolerance: {
      minCents: Math.floor(priceCents * (1 - tolerancePercent / 100)),
      maxCents: Math.ceil(priceCents * (1 + tolerancePercent / 100)),
      minGrams: Math.round(grams * (1 - tolerancePercent / 100)),
      maxGrams: Math.round(grams * (1 + tolerancePercent / 100)),
    },
    notices,
  };
}

/** Conversion d'un produit à la pièce vers un équivalent « personnes » lisible. */
export const guestsFromPiece = (rule: PortionRule, pieces: number): number =>
  Math.max(1, Math.round((rule.gramsPerPerson * pieces) / rule.gramsPerPerson));

/** Le mode de saisie par défaut selon le type de vente. */
export const defaultInputMode = (saleMode: SaleMode): WeightInput["inputMode"] =>
  saleMode === "weight" ? "guests" : "piece";

/** Valeur de « référence » d'une ligne de panier, pour l'affichage compact. */
export const lineWeightLabel = (line: { saleMode: SaleMode; estimatedGrams: number; quantity: number }): string =>
  line.saleMode === "weight" ? `≈ ${(line.estimatedGrams * line.quantity / 1000).toFixed(2).replace(".", ",")} kg` : `${line.quantity} ×`;
