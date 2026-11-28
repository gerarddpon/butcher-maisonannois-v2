/**
 * Favoris — **une seule source de vérité : le serveur**. (Décision #5)
 *
 * ────────────────────────────────────────────────────────────────────────────
 * CE QUI A CHANGÉ, ET POURQUOI
 *
 * Jusqu'ici, deux carnets coexistaient :
 *
 *   · `src/features/favorites/favorites-store.ts` — une liste de slugs dans le
 *     `localStorage` du navigateur, créée avant l'authentification ;
 *   · `PortalDb.favourites` — le carnet du compte, côté serveur en Mock, désormais derrière le repository `favourites`.
 *
 * C'est l'origine exacte du constat « deux carnets » de l'audit : le premier
 * datait d'avant les comptes et n'a jamais été retiré. Un client pouvait avoir
 * trois favoris sur son ordinateur et zéro dans son compte, sans qu'aucun écran
 * ne le signale. Les deux listes étaient vraies, et l'ensemble était faux.
 *
 * Il n'en reste qu'une. Ce module est la seule porte d'entrée, et il sert les
 * deux états de session à travers le **même type de propriétaire** :
 *
 *   · `{ kind: "customer" }` — un compte ;
 *   · `{ kind: "visitor" }`  — un visiteur identifié par cookie `HttpOnly`
 *     (voir `portal/auth/visitor.ts`), dont les favoris vivent ici aussi.
 *
 * Aucun favori n'est jamais écrit dans le navigateur. Le cookie de visiteur ne
 * porte qu'un identifiant signé : il ne connaît pas les slugs.
 *
 * La persistance passe par le repository unique `favourites`. L'adaptateur Mock
 * utilise le magasin de démonstration; le composeur API laisse les favoris
 * volontairement non configurés (erreur repository status=503) tant que contrat,
 * environnement et auth ne sont pas qualifiés. Il ne retombe jamais sur le JSON
 * local. La projection catalogue/prix reste sur les fixtures actuelles ; la
 * disponibilité passe par son repository de lecture, avec fixtures Mock
 * explicites et état `unknown` en API tant qu'aucune source stock n'est
 * qualifiée. Cette passe ne revendique aucune vue catalogue API ni parité.
 *
 * ────────────────────────────────────────────────────────────────────────────
 * CE QUI N'A PAS CHANGÉ, ET QUI COMPTE
 *
 *   · on stocke des **slugs**, pas des fiches : un prix ou un libellé peut
 *     changer, l'identité de la pièce non ;
 *   · la disponibilité est relue via le repository dédié à chaque affichage,
 *     par boutique — une donnée absente devient `unknown`, un favori ne promet
 *     ni ne réserve du stock ;
 *   · aucun e-mail n'est envoyé à ce sujet : un favori n'est pas une relance
 *     commerciale déguisée.
 */

import { randomUUID } from "node:crypto";
import type { FavouriteOwner, FavouriteRecord } from "@/portal/data/store";
import { portalRepositories } from "@/portal/repositories/factory";
import { categoryRule } from "@/portal/config/market";
import { productBySlug } from "@/portal/data/catalogue";
import { availabilityForProducts, storeLabels, type StoreAvailability } from "./availability";

export const MAX_FAVOURITES = 200;

export type Owner = FavouriteOwner;

export const ownerOf = {
  customer: (id: string): Owner => ({ kind: "customer", id }),
  visitor: (id: string): Owner => ({ kind: "visitor", id }),
};

const recordsFor = (owner: Owner): Promise<FavouriteRecord[]> =>
  portalRepositories().favourites.listForOwner(owner);

export const favouritesFor = (owner: Owner): Promise<FavouriteRecord[]> => recordsFor(owner);

export const hasFavourite = async (owner: Owner, slug: string): Promise<boolean> =>
  (await recordsFor(owner)).some((favourite) => favourite.slug === slug);

export type FavouriteView = {
  slug: string;
  name: string;
  image: string;
  categorySlug: string;
  categoryLabel: string;
  priceLabel: string;
  availability: StoreAvailability[];
};

export async function viewsFor(owner: Owner): Promise<FavouriteView[]> {
  const records = await recordsFor(owner);
  const products = records.flatMap((favourite) => {
    const product = productBySlug(favourite.slug);
    /* Un favori dont la pièce a quitté le catalogue disparaît de lui-même : on
     * ne montre pas une fiche fantôme, et on ne supprime pas la ligne non plus
     * — la Maison peut remettre la pièce en vente. */
    return product ? [product] : [];
  });
  const availabilityBySlug = await availabilityForProducts(products.map((product) => product.slug));

  return products.map((product) => ({
    slug: product.slug,
    name: product.name,
    image: product.media[0]?.src ?? "",
    categorySlug: product.categorySlug,
    categoryLabel: categoryRule(product.categorySlug).label,
    priceLabel:
      product.saleMode === "weight"
        ? `${(product.pricePerKgCents / 100).toFixed(2).replace(".", ",")} €/kg`
        : `${((product.unitPriceCents ?? 0) / 100).toFixed(2).replace(".", ",")} €`,
    availability: availabilityBySlug[product.slug] ?? [],
  }));
}

/** Les slugs seuls — ce que consomme le cœur d'une carte produit. */
export const slugsFor = async (owner: Owner): Promise<string[]> =>
  (await recordsFor(owner)).map((favourite) => favourite.slug);

export type MutationResult =
  | { ok: true; added?: boolean; removed?: boolean }
  | { ok: false; error: string; code: "UNKNOWN_PRODUCT" | "LIMIT" };

export async function addFavourite(owner: Owner, slug: string): Promise<MutationResult> {
  const result = await portalRepositories().favourites.addIfBelowLimit(
    { id: randomUUID(), owner, slug, createdAt: new Date().toISOString() },
    MAX_FAVOURITES,
  );
  if (result === "unknown-product") {
    return { ok: false, error: "Cette pièce n'est pas au catalogue.", code: "UNKNOWN_PRODUCT" };
  }
  if (result === "limit") {
    return {
      ok: false,
      error: `Au-delà de ${MAX_FAVOURITES} favoris, contactez-nous : nous vous aidons à faire le tri.`,
      code: "LIMIT",
    };
  }
  return { ok: true, added: result === "added" };
}

export async function removeFavourite(owner: Owner, slug: string): Promise<MutationResult> {
  const removed = await portalRepositories().favourites.remove(owner, slug);
  return { ok: true, removed };
}

/**
 * Bascule — ce que fait le cœur quand on clique dessus.
 *
 * La décision est atomique dans le repository : deux onglets ouverts sur la
 * même fiche ne peuvent pas lire un état ancien puis écrire des décisions
 * opposées à partir de cette même lecture.
 */
export async function toggleFavourite(owner: Owner, slug: string): Promise<MutationResult> {
  const result = await portalRepositories().favourites.toggle(
    owner,
    { id: randomUUID(), owner, slug, createdAt: new Date().toISOString() },
    MAX_FAVOURITES,
  );
  if (result === "unknown-product") {
    return { ok: false, error: "Cette pièce n'est pas au catalogue.", code: "UNKNOWN_PRODUCT" };
  }
  if (result === "limit") {
    return {
      ok: false,
      error: `Au-delà de ${MAX_FAVOURITES} favoris, contactez-nous : nous vous aidons à faire le tri.`,
      code: "LIMIT",
    };
  }
  return result === "added" ? { ok: true, added: true } : { ok: true, removed: true };
}

export async function clearFavourites(owner: Owner): Promise<number> {
  return portalRepositories().favourites.clear(owner);
}

/**
 * Reprise des favoris d'un visiteur par un compte qui vient d'être ouvert.
 *
 * C'est **le seul « import » qui reste** : il ne lit rien dans le navigateur, il
 * déplace des lignes d'un propriétaire à un autre dans le même magasin. Aucune
 * donnée ne peut donc diverger, et l'opération est idempotente (rejouer ne
 * duplique pas un favori déjà présent).
 */
export async function claimVisitorFavourites(visitorId: string, customerId: string): Promise<number> {
  if (!visitorId || !customerId) return 0;
  return portalRepositories().favourites.claimVisitor(visitorId, customerId);
}

/**
 * Import depuis une liste de slugs — **conservé pour l'écran d'import du
 * portail**, qui reste affiché le temps que les visiteurs existants prennent
 * leurs marques. Il n'est plus alimenté par `localStorage` : la liste vient du
 * carnet de visiteur du même appareil, lu côté serveur. Le nom et la signature
 * ne changent pas, l'écran non plus.
 */
export async function importFromDevice(
  customerId: string,
  slugs: string[],
): Promise<{ ok: true; imported: number; ignored: string[] }> {
  const owner = ownerOf.customer(customerId);
  const unique = [...new Set(slugs.map((slug) => slug.trim()).filter(Boolean))];
  const result = await portalRepositories().favourites.importForOwner(owner, unique, MAX_FAVOURITES);
  return { ok: true, ...result };
}

export { storeLabels };
