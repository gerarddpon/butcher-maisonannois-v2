/**
 * Le vocabulaire du formulaire de consigne (capture 8.2) — **aucun import
 * serveur**.
 *
 * Le formulaire est un composant client ; il ne peut pas lire `services/butchery`,
 * qui ouvre le magasin. Libellés et bornes vivent donc ici, et les deux mondes
 * les lisent : l'écran ne peut pas proposer une épaisseur que le service refuse.
 */

/** Les cinq familles de la capture 8.2, avec leur pictogramme. */
export type ButcheryFamily = "boeuf" | "rotis" | "volaille" | "agneau" | "haches";

export const BUTCHERY_FAMILIES: { id: ButcheryFamily; label: string; icon: string; description: string }[] = [
  { id: "boeuf", label: "Bœuf / Steaks", icon: "steak", description: "Côtes, entrecôtes, filets" },
  { id: "rotis", label: "Rôtis", icon: "roast", description: "Pièces à cuire au four" },
  { id: "volaille", label: "Volaille", icon: "poultry", description: "Poulet, canard, magret" },
  { id: "agneau", label: "Agneau / Veau", icon: "lamb", description: "Gigot, épaule, rôti" },
  { id: "haches", label: "Hachés", icon: "mince", description: "Merguez, farces, steak haché" },
];

/**
 * Les épaisseurs proposées, en millimètres.
 *
 * `null` = « laissé à l'atelier ». Le presets porte la valeur numérique, pas un
 * texte : c'est le même entier qui part au service et qui s'affiche.
 */
export const CUT_PRESETS: { label: string; thicknessMm: number | null }[] = [
  { label: "Fine (10 mm)", thicknessMm: 10 },
  { label: "Moyenne (20 mm)", thicknessMm: 20 },
  { label: "Épaisse (25-30 mm)", thicknessMm: 30 },
  { label: "Haché au couteau", thicknessMm: null },
];

/**
 * Préparation et finition (capture 8.2). Deux groupes, parce qu'ils ne se
 * contredisent pas de la même façon : on peut être parée ET ficelée, on ne
 * peut pas être désossée ET bardée sur l'os.
 */
export const PREPARATION_OPTIONS: { id: string; label: string; group: "surface" | "montage" }[] = [
  { id: "pared", label: "Parée (sans excès de gras)", group: "surface" },
  { id: "barded", label: "Bardée", group: "surface" },
  { id: "salted", label: "Salée au point à fond", group: "surface" },
  { id: "tied", label: "Ficelée", group: "montage" },
  { id: "boneless", label: "Désossée", group: "montage" },
];

export const NOTE_MAX_CHARS = 280;
