/**
 * Disponibilité indicative par produit et boutique.
 *
 * Les états connus viennent de la source de stock. `unknown` est un état de
 * présentation produit par le service quand une ligne manque, est invalide ou
 * que le repository n'est pas qualifié ; il ne signifie jamais « épuisé ».
 */
export type AvailabilityState = "in_stock" | "low" | "out" | "unknown";

/** États que la source peut déclarer explicitement. */
export type SourceAvailabilityState = Exclude<AvailabilityState, "unknown">;

/** Enregistrement de lecture, non persistant côté portail. */
export type ProductStoreAvailabilityRecord = {
  slug: string;
  storeId: string;
  state: SourceAvailabilityState;
};

/** Répertoire provisoire d'affichage; ces noms/IDs ne décrivent aucun stock. */
export const AVAILABILITY_STORES = [
  { id: "store-sannois", name: "Sannois" },
  { id: "store-franconville", name: "Franconville" },
  { id: "store-ermont", name: "Ermont" },
] as const;

export type StoreAvailability = {
  storeId: string;
  storeName: string;
  state: AvailabilityState;
};

export const AVAILABILITY_LABEL: Record<AvailabilityState, string> = {
  in_stock: "Disponible",
  low: "Dernières pièces",
  out: "Épuisé",
  unknown: "Non vérifiée",
};
