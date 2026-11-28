/**
 * Vocabulaire du message à l'atelier — **aucun import serveur**.
 *
 * La modale est un composant client : elle ne peut pas importer `atelier.ts`,
 * qui lit le magasin sur le disque. Les libellés vivent donc ici, et le
 * service les ré-exporte : une seule liste, deux mondes qui la lisent.
 */

export type AtelierSubject = "cut_change" | "packaging" | "allergy_unrelated" | "other";

/** Les quatre sujets de la capture 3.3, dans son ordre. */
export const ATELIER_SUBJECTS: { id: AtelierSubject; label: string; help: string }[] = [
  {
    id: "cut_change",
    label: "Modification de découpe",
    help: "Épaisseur, parage, ficelage : ce que le boucher doit changer par rapport à la fiche.",
  },
  {
    id: "packaging",
    label: "Conditionnement spécifique",
    help: "Sous-vide, papier, barquette, sac : la façon dont la pièce doit vous être remise.",
  },
  {
    id: "allergy_unrelated",
    label: "Allergie non liée pesée",
    help: "Une allergie qui ne concerne pas le poids mais la manipulation : gants, planche, contact.",
  },
  {
    id: "other",
    label: "Autre demande particulière",
    help: "Tout le reste : cuisson, maturation, mise à part d'un morceau.",
  },
];

export const ATELIER_MAX_BYTES = 5 * 1024 * 1024;
