"use server";

/**
 * Server Actions — avis vérifiés (F-21).
 * ────────────────────────────────────────────────────────────────────────────
 * L'action ne fait qu'une chose : transmettre au service. C'est le service qui
 * vérifie que la commande est **remise** et que la ligne existe — sans quoi un
 * formulaire posté à la main pourrait fabriquer un avis sur un produit jamais
 * acheté. La soumission crée un avis en attente; les points ne sont crédités
 * que par le service de modération au moment de la publication.
 */

import { revalidatePath } from "next/cache";
import { requireCustomer } from "@/portal/auth/guard";
import { deleteReview, submitReview, updateReview } from "@/portal/services/reviews";
import { bool, done, fail, list, str } from "./forms";

const PATH = "/account/reviews";

export async function submitReviewAction(data: FormData): Promise<void> {
  const customer = await requireCustomer(PATH);
  const result = await submitReview({
    customerId: customer.id,
    email: customer.email,
    orderRef: str(data, "orderRef", 40),
    slug: str(data, "slug", 120),
    rating: Number.parseInt(str(data, "rating", 2) || "0", 10),
    title: str(data, "title", 90),
    body: str(data, "body", 1500),
    /* `getAll` : les critères arrivent en plusieurs entrées de même nom. Un
     * `get` n'en ramènerait qu'un, et cinq cases cochées deviendraient une. */
    tags: data.getAll("tags").map(String),
    anonymous: data.get("anonymous") === "true",
  });

  if (!result.ok) {
    fail(
      PATH,
      /déjà donné/.test(result.error)
        ? "avis-deja-depose"
        : /après la remise/.test(result.error)
          ? "avis-avant-remise"
          : /20 caractères|1500/.test(result.error)
            ? "avis-trop-court"
            : /note/.test(result.error)
              ? "note-requise"
              : "avis-non-verifie",
    );
  }

  revalidatePath(PATH);
  done(PATH, "avis-enregistre");
}

/* ── Modification et retrait — gestes du CLIENT sur son propre avis ────────
 * L'identité vient de la session, jamais d'un champ du formulaire : un
 * `reviewId` posté à la main ne prouve rien. Le service revérifie en plus que
 * l'avis appartient à ce client, parce qu'une action n'est pas un garde.
 */
export async function updateReviewAction(data: FormData): Promise<void> {
  const customer = await requireCustomer(PATH);
  const result = updateReview({
    reviewId: str(data, "reviewId", 60),
    customerId: customer.id,
    rating: Number.parseInt(str(data, "rating", 2) || "0", 10),
    title: str(data, "title", 90),
    body: str(data, "body", 1500),
    tags: list(data, "tags"),
    anonymous: data.get("anonymous") === "true",
  });

  if (!result.ok) {
    if (/introuvable/.test(result.error)) fail(PATH, "avis-introuvable");
    if (/appartient/.test(result.error)) fail(PATH, "acces-refuse");
    fail(PATH, /20 caractères|1500/.test(result.error) ? "avis-trop-court" : "avis-non-modifiable");
  }

  revalidatePath(PATH);
  done(PATH, "avis-modifie");
}

export async function deleteReviewAction(data: FormData): Promise<void> {
  const customer = await requireCustomer(PATH);
  const result = deleteReview(str(data, "reviewId", 60), customer.id);

  if (!result.ok) {
    if (/introuvable/.test(result.error)) fail(PATH, "avis-introuvable");
    fail(PATH, "acces-refuse");
  }

  revalidatePath(PATH);
  done(PATH, "avis-supprime");
}
