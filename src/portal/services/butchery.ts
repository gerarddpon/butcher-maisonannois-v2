/**
 * F-16 · Préférences de boucherie et demandes particulières.
 * ────────────────────────────────────────────────────────────────────────────
 * Une préférence enregistrée n'est pas une note libre : c'est une **liste
 * fermée de gestes d'atelier** (épaisseur, parage, désossage, mouture, poids de
 * portion, ficelage, conditionnement, os pour fond). L'atelier peut l'appliquer
 * sans interpréter, et la fiche de découpe reste lisible.
 *
 * Deux limites volontaires, écrites noir sur blanc à l'écran :
 *   · un **commentaire de ligne** est plafonné à 280 caractères et ne doit pas
 *     contenir de données personnelles — c'est une consigne de travail, pas un
 *     dossier ;
 *   · les **notes d'allergie** sont informatives : elles ne remplacent jamais
 *     l'étiquetage réglementaire, et l'avertissement de contamination croisée
 *     est affiché là où elles sont saisies (R9).
 */

import type { ButcheryPreference } from "@/portal/data/store";
import { portalRepositories } from "@/portal/repositories/factory";

export const NOTE_MAX = 280;

export const CROSS_CONTACT_DISCLAIMER =
  "L'atelier manipule l'ensemble des allergènes de l'annexe II du règlement (UE) n° 1169/2011. Une note d'allergie est une consigne de " +
  "préparation : elle ne garantit pas l'absence de traces et ne remplace pas l'étiquetage du produit.";

export const TRIM_OPTIONS: ButcheryPreference["trim"][] = ["parée", "non parée", "sans gras", "avec gras"];
export const TYING_OPTIONS: ButcheryPreference["roastTying"][] = ["ficelée", "non ficelée", "en filet"];
export const PACKAGING_OPTIONS: ButcheryPreference["packaging"][] = ["sous-vide", "papier", "barquette"];
export const GRIND_OPTIONS = [4, 6, 8, 10];

export async function preferencesFor(customerId: string): Promise<ButcheryPreference[]> {
  const preferences = await portalRepositories().butchery.listForCustomer(customerId);
  return [...preferences].sort((left, right) => new Date(right.updatedAt).getTime() - new Date(left.updatedAt).getTime());
}

export async function preferenceFor(customerId: string, slug: string): Promise<ButcheryPreference | null> {
  return (await preferencesFor(customerId)).find((preference) => preference.slug === slug) ?? null;
}

/**
 * La famille d'une pièce, déduite de sa catégorie — jamais saisie.
 *
 * Le client choisit « Côte de bœuf » ; c'est au code de savoir que c'est du
 * bœuf. Demander la famille en plus du produit serait une seconde source de
 * vérité, et elles divergeraient.
 */
const FAMILY_BY_CATEGORY: Record<string, string> = {
  boeuf: "boeuf",
  /* « grillades » porte la côte de bœuf et l'entrecôte Wagyu — les pièces
   * que la référence met en avant. Sans cette entrée, la famille manquait
   * précisément là où elle sautait aux yeux. */
  grillades: "boeuf",
  rotis: "rotis",
  volailles: "volaille",
  canard: "volaille",
  magrets: "volaille",
  agneau: "agneau",
  veau: "agneau",
  mechoui: "agneau",
  entier: "agneau",
  entieres: "volaille",
  gigot: "agneau",
  "gigot-epaule": "agneau",
  terrines: "haches",
  colis: "haches",
  barbecue: "haches",
};

/** `null` quand la catégorie n'est pas une pièce d'atelier : pas d'invention. */
export const familyOf = (categorySlug: string): string | null => FAMILY_BY_CATEGORY[categorySlug] ?? null;

export type PreferenceInput = Omit<ButcheryPreference, "id" | "customerId" | "updatedAt">;

export async function savePreference(
  customerId: string,
  input: PreferenceInput,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const repositories = portalRepositories();
  const product = await repositories.catalogue.findPlanningDataBySlug(input.slug);
  if (!product) return { ok: false, error: "Produit inconnu du catalogue." };
  if (input.thicknessMm !== null && (input.thicknessMm < 5 || input.thicknessMm > 60)) {
    return { ok: false, error: "Épaisseur attendue entre 5 et 60 mm." };
  }
  if (input.portionGrams !== null && (input.portionGrams < 80 || input.portionGrams > 2000)) {
    return { ok: false, error: "Poids de portion attendu entre 80 g et 2 kg." };
  }
  if (input.note.length > NOTE_MAX) return { ok: false, error: `${NOTE_MAX} caractères au maximum.` };
  if (!Number.isInteger(input.isothermalCrates) || input.isothermalCrates < 0 || input.isothermalCrates > MAX_CRATES) {
    return { ok: false, error: `Entre 0 et ${MAX_CRATES} bacs isothermes.` };
  }

  const now = new Date().toISOString();
  /* La famille vient des données du catalogue du même source, jamais du formulaire. */
  const family = familyOf(product.categorySlug) ?? undefined;
  await repositories.butchery.saveForCustomer(customerId, {
    ...input,
    family,
    note: input.note.slice(0, NOTE_MAX),
    updatedAt: now,
  });
  return { ok: true };
}

/**
 * Consigne des bacs isothermes (capture 8 : « 5,00 € remboursés au retour »).
 *
 * Le bac n'est pas vendu : il est prêté contre une avance remboursée quand il
 * revient. Un chiffre affiché sans ce calcul serait un prix déguisé.
 */
export const CRATE_DEPOSIT_CENTS = 500;
export const MAX_CRATES = 4;

export const crateDepositCents = (crates: number): number =>
  Math.max(0, Math.min(MAX_CRATES, Math.trunc(crates))) * CRATE_DEPOSIT_CENTS;

export async function deletePreference(customerId: string, slug: string): Promise<void> {
  await portalRepositories().butchery.deleteForCustomer(customerId, slug);
}

/** Résumé d'une ligne, tel que l'atelier le lira sur le bon de découpe. */
export function summary(preference: ButcheryPreference): string {
  const parts: string[] = [];
  if (preference.thicknessMm !== null) parts.push(`${preference.thicknessMm} mm`);
  parts.push(preference.trim);
  /* Les préparations cochées s'ajoutent à la fin, dans l'ordre du formulaire :
   * le bon de découpe se lit comme il a été rempli. */
  const preps = (preference.preparations ?? []).filter((id) => id !== "pared" && id !== "tied" && id !== "boneless");
  if (preference.boneless) parts.push("désossée");
  for (const id of preps) {
    const label = id === "barded" ? "bardée" : id === "salted" ? "salée au point" : null;
    if (label) parts.push(label);
  }
  if (preference.minceGrindMm !== null) parts.push(`mouture ${preference.minceGrindMm} mm`);
  if (preference.portionGrams !== null) parts.push(`portions de ${preference.portionGrams} g`);
  parts.push(preference.roastTying);
  parts.push(preference.packaging);
  /* La consigne se lit sur le bon : l'atelier doit sortir le nombre de bacs
   * demandé, et le comptoir savoir combien rembourser au retour. */
  /* `?? 0` et `!== false` : les préférences enregistrées avant l'ajout de ces
   * deux champs n'en ont pas. Sans ce garde-fou, une ancienne préférence
   * s'afficherait « étiquette simple » alors que personne ne l'a demandé. */
  const crates = preference.isothermalCrates ?? 0;
  if (crates > 0) {
    parts.push(`${crates} bac${crates > 1 ? "s" : ""} isotherme${crates > 1 ? "s" : ""} (consigne remboursée au retour)`);
  }
  if (preference.bonesForStock) parts.push("os pour fond");
  if (preference.detailedLabel === false) parts.push("étiquette simple");
  return parts.join(" · ");
}

/** Produits pour lesquels une préférence a un sens (rayons de boucherie). */
export const SUGGESTED_SLUGS = [
  "cote-de-boeuf-maturee-28-jours",
  "filet-de-boeuf-charolais",
  "entrecote-wagyu-bms-11",
  "roti-de-veau-fermier",
  "gigot-agneau-limousin",
  "poulet-fermier-label-rouge",
  "magret-canard-sud-ouest",
  "merguez-canard",
];
