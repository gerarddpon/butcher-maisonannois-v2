/**
 * F-05 · Référentiel des allergènes.
 * ────────────────────────────────────────────────────────────────────────────
 * Les 14 allergènes de l'annexe II du règlement (UE) n° 1169/2011, plus les
 * familles que la maison utilise en atelier. La liste est **fermée** : un client
 * coche, il ne saisit pas de texte libre — une déclaration d'allergie doit
 * rester exploitable par l'atelier, pas seulement jolie à l'écran.
 *
 * Le champ libre existe, mais à côté : `allergyNotes`, pour le contexte
 * (« réaction sévère », « avis médical joint »).
 */

export type AllergenOption = {
  key: string;
  label: string;
  /** Aide affichée sous la case — évite les confusions (lactose ≠ lait). */
  hint?: string;
  /** Allergène réglementaire (annexe II) ou restriction maison. */
  regulatory: boolean;
};

export const ALLERGENS: AllergenOption[] = [
  { key: "gluten", label: "Gluten", hint: "Blé, épeautre, seigle, orge, avoine", regulatory: true },
  { key: "crustaces", label: "Crustacés", regulatory: true },
  { key: "oeufs", label: "Œufs", regulatory: true },
  { key: "poisson", label: "Poisson", regulatory: true },
  { key: "arachides", label: "Arachides", regulatory: true },
  { key: "soja", label: "Soja", regulatory: true },
  { key: "lait", label: "Lait", hint: "Y compris lactose et dérivés", regulatory: true },
  { key: "fruits-a-coque", label: "Fruits à coque", hint: "Amande, noisette, noix, cajou, pistache", regulatory: true },
  { key: "celeri", label: "Céleri", regulatory: true },
  { key: "moutarde", label: "Moutarde", regulatory: true },
  { key: "sesame", label: "Sésame", regulatory: true },
  { key: "sulfites", label: "Sulfites", hint: "Anhydride sulfureux > 10 mg/kg", regulatory: true },
  { key: "lupin", label: "Lupin", regulatory: true },
  { key: "mollusques", label: "Mollusques", regulatory: true },
  { key: "viande-rouge", label: "Viande rouge", hint: "Allergie aux protéines de mammifère", regulatory: false },
  { key: "porc", label: "Porc", hint: "Restauration confessionnelle", regulatory: false },
  { key: "alcool", label: "Alcool", hint: "Cuisson au vin, marinades", regulatory: false },
];

export const allergenLabel = (key: string): string => ALLERGENS.find((option) => option.key === key)?.label ?? key;

export const ALLERGEN_KEYS = new Set(ALLERGENS.map((option) => option.key));
