/**
 * Disponibilité par boutique — lecture seule et sans cache local.
 *
 * La source de stock réelle n'est pas encore choisie ni qualifiée. Les statuts
 * connus passent donc par le repository ; une ligne absente, invalide, ambiguë
 * ou une erreur de lecture devient `unknown`, jamais `out` et jamais une valeur
 * calculée à partir du slug. L'adaptateur API non qualifié ne fait aucun appel.
 */

import {
  AVAILABILITY_STORES,
  type AvailabilityState,
  type SourceAvailabilityState,
  type StoreAvailability,
} from "@/core/domain/availability";
import type { PortalAvailabilityRepository } from "@/portal/repositories/contracts";
import { portalRepositories } from "@/portal/repositories/factory";

/** Répertoire d'affichage provisoire; les états de stock ne viennent pas d'ici. */
export const STORES = AVAILABILITY_STORES;
export const storeLabels = STORES;
export type { StoreAvailability };

const KNOWN_STATES = new Set<SourceAvailabilityState>(["in_stock", "low", "out"]);
const STORE_IDS = new Set<string>(STORES.map((store) => store.id));
const pairKey = (slug: string, storeId: string) => `${slug}\u0000${storeId}`;

/**
 * Lit un lot de produits en un seul passage repository et projette toutes les
 * boutiques connues. L'injection permet de tester les cas d'erreur sans
 * configurer de singleton ni contacter un service externe.
 */
export async function availabilityForProducts(
  slugs: string[],
  repository?: PortalAvailabilityRepository,
): Promise<Record<string, StoreAvailability[]>> {
  const requested = [...new Set(slugs.map((slug) => slug.trim()).filter(Boolean))];
  if (requested.length === 0) return {};

  let records: unknown = [];
  try {
    const source = repository ?? portalRepositories().availability;
    records = await source.listForProducts(requested);
  } catch {
    /* Fail closed : le reste de la fiche peut se rendre, le stock devient inconnu. */
  }

  const requestedSet = new Set(requested);
  const states = new Map<string, SourceAvailabilityState>();
  const seen = new Set<string>();
  const ambiguous = new Set<string>();
  if (Array.isArray(records)) {
    for (const value of records) {
      if (typeof value !== "object" || value === null) continue;
      const record = value as { slug?: unknown; storeId?: unknown; state?: unknown };
      if (
        typeof record.slug !== "string" ||
        !requestedSet.has(record.slug) ||
        typeof record.storeId !== "string" ||
        !STORE_IDS.has(record.storeId) ||
        typeof record.state !== "string" ||
        !KNOWN_STATES.has(record.state as SourceAvailabilityState)
      ) {
        continue;
      }

      const key = pairKey(record.slug, record.storeId);
      if (seen.has(key)) {
        ambiguous.add(key);
        continue;
      }
      seen.add(key);
      states.set(key, record.state as SourceAvailabilityState);
    }
  }

  return Object.fromEntries(
    requested.map((slug) => [
      slug,
      STORES.map((store) => {
        const key = pairKey(slug, store.id);
        const state: AvailabilityState = ambiguous.has(key) ? "unknown" : states.get(key) ?? "unknown";
        return { storeId: store.id, storeName: store.name, state };
      }),
    ]),
  );
}

export async function productAvailability(slug: string): Promise<StoreAvailability[]> {
  return (await availabilityForProducts([slug]))[slug] ?? [];
}
