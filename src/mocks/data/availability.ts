import type { ProductStoreAvailabilityRecord } from "@/core/domain/availability";

/**
 * Fixtures de démonstration explicites — valeurs fictives, sans autorité sur le
 * stock réel. Elles ne sont consommées que par le repository Mock. Une paire
 * produit/boutique absente reste `unknown` ; aucun état n'est dérivé du slug.
 */
export const mockAvailabilityRecords: ProductStoreAvailabilityRecord[] = [
  { slug: "magret-canard-sud-ouest", storeId: "store-sannois", state: "in_stock" },
  { slug: "magret-canard-sud-ouest", storeId: "store-franconville", state: "low" },
  { slug: "magret-canard-sud-ouest", storeId: "store-ermont", state: "out" },
  { slug: "poulet-fermier-label-rouge", storeId: "store-sannois", state: "low" },
  { slug: "poulet-fermier-label-rouge", storeId: "store-franconville", state: "out" },
];
