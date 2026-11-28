/**
 * Vocabulaire des critères d'atelier — **aucun import serveur**.
 *
 * Le formulaire d'avis est un composant client ; il ne peut pas importer
 * `services/reviews`, qui lit le magasin. Les libellés vivent donc ici, et les
 * deux mondes les lisent.
 */
export type ReviewTag =
  | "cut_quality"
  | "freshness"
  | "maturity"
  | "preferences"
  | "cooking_advice"
  | "packaging";

/** Les six critères de la capture 6.3, dans son ordre. */
export const REVIEW_TAGS: { id: ReviewTag; label: string }[] = [
  { id: "cut_quality", label: "Qualité de la découpe" },
  { id: "freshness", label: "Fraîcheur & conservation" },
  { id: "maturity", label: "Tendre / Maturation" },
  { id: "preferences", label: "Préférences respectées" },
  { id: "cooking_advice", label: "Conseils de cuisson" },
  { id: "packaging", label: "Conditionnement" },
];

/**
 * Le barème de la capture 6.3, en un seul endroit : l'entête de la page, le
 * formulaire et le service le lisent. Il valait 20 dans le code et 15 dans la
 * référence — deux chiffres pour une même promesse.
 */
export const REVIEW_POINTS = 15;

export const isReviewTag = (value: string): value is ReviewTag =>
  REVIEW_TAGS.some((tag) => tag.id === value);
