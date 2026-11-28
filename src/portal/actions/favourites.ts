"use server";

/**
 * Server Actions — favoris (F-15).
 * ────────────────────────────────────────────────────────────────────────────
 * Depuis la Décision #5, les favoris n'existent plus dans le navigateur : le
 * carnet d'un visiteur vit au serveur, sous une identité de visiteur (cookie
 * `HttpOnly`). L'action d'import reste, mais elle sert désormais à reprendre un
 * carnet de visiteur quand la réaffectation automatique n'a pas eu lieu — par
 * exemple un client qui s'authentifie depuis un autre appareil. Elle est
 * **additive** et le compte rendu dit ce qui a été ignoré.
 */

import { revalidatePath } from "next/cache";
import { requireCustomer } from "@/portal/auth/guard";
import { addFavourite, importFromDevice, ownerOf, removeFavourite } from "@/portal/services/favourite";
import { done, fail, str } from "./forms";

const PATH = "/account/favourites";

export async function importFavouritesAction(data: FormData): Promise<void> {
  const customer = await requireCustomer(PATH);
  /* La vitrine poste les slugs séparés par des virgules — format lisible, sans
   * JSON à parser côté serveur, donc sans surface d'attaque inutile. */
  const slugs = str(data, "slugs", 4000)
    .split(/[,\n]/)
    .map((slug) => slug.trim())
    .filter(Boolean);
  if (slugs.length === 0) fail(PATH, "aucun-favori");

  const result = await importFromDevice(customer.id, slugs);
  revalidatePath(PATH);
  done(PATH, result.imported > 0 ? "favoris-importes" : "favoris-deja-la", {
    nombre: String(result.imported),
  });
}

export async function addFavouriteAction(data: FormData): Promise<void> {
  const customer = await requireCustomer(PATH);
  const result = await addFavourite(ownerOf.customer(customer.id), str(data, "slug", 120));
  if (!result.ok) fail(PATH, "produit-inconnu");
  revalidatePath(PATH);
  done(PATH, "favori-ajoute");
}

export async function removeFavouriteAction(data: FormData): Promise<void> {
  const customer = await requireCustomer(PATH);
  await removeFavourite(ownerOf.customer(customer.id), str(data, "slug", 120));
  revalidatePath(PATH);
  done(PATH, "favori-retire");
}
