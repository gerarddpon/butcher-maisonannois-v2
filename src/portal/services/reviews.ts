/**
 * F-21 · Avis vérifiés.
 * ────────────────────────────────────────────────────────────────────────────
 * Trois règles, et aucune n'est négociable :
 *
 *  1. **Seul un acheteur vérifié peut déposer un avis.** La vérification n'est
 *     pas une case cochée : elle est recalculée à la soumission à partir d'une
 *     commande remise contenant le produit.
 *  2. **Récompense transparente.** Un avis vérifié publié ouvre droit à 15
 *     points, quel que soit le nombre d'étoiles. La soumission en attente ne
 *     crédite rien; le crédit intervient dans la même mutation que la publication.
 *  3. **La méthode de collecte est publiée.** Les clients savent d'où viennent
 *     les avis, à quels motifs la relecture se limite, et quand les points sont
 *     crédités.
 *
 * La modération est humaine : un avis négatif n'est pas un avis à refuser. Seuls
 * les cas de modération prévus (données personnelles, propos illicites, hors
 * sujet) sont écartés, avec un motif écrit.
 */

import { randomUUID } from "node:crypto";
import type { Order } from "@/core/domain/orders";
import { mutateDb, readDb, type Review } from "@/portal/data/store";
import { ordersForEmail, productShotOf } from "./orders";
import { REVIEW_POINTS, isReviewTag } from "./reviews-tags";
import { awardPoints, awardPointsInDb } from "./wallet";

export const RATING_LABELS: Record<number, string> = {
  1: "Très décevant",
  2: "Décevant",
  3: "Correct",
  4: "Très bien",
  5: "Excellent",
};

export const COLLECTION_METHOD =
  "Les avis sont recueillis auprès des clients ayant réellement retiré ou reçu le produit : la commande est vérifiée au dépôt, " +
  "et un avis par produit et par commande est accepté. Après relecture humaine, chaque avis vérifié qui est publié donne lieu à un crédit " +
  `de ${REVIEW_POINTS} points de fidélité, quel que soit le nombre d'étoiles; un avis non publié ne donne pas lieu à ce crédit. ` +
  "La relecture se limite aux motifs légaux (données personnelles, propos illicites, contenu sans rapport avec le produit) : un avis négatif " +
  "n'est jamais écarté en raison de sa note.";

export type ReviewableItem = {
  orderRef: string;
  orderCreatedAt: string;
  slug: string;
  productName: string;
  lotCode: string | null;
  alreadyReviewed: boolean;
  /**
   * Ce que la vue a besoin de dessiner pour ancrer la ligne : la photo, le
   * poids et la date de remise. La vue ne sait rien du catalogue ni du
   * calendrier de retrait — elle reçoit, elle affiche.
   *
   * `image` peut être `null` (carte cadeau, article libre) : la vue dessine
   * alors un médaillon, jamais un carré vide.
   */
  image: string | null;
  /** « 1,2 kg » ou « 800 g » — le poids réellement remis quand il existe. */
  weightLabel: string | null;
  /** Date de remise, ISO. */
  collectedAt: string | null;
};

/** Produits effectivement achetés et remis, donc éligibles à un avis. */
export async function reviewableItems(customerId: string, email: string): Promise<ReviewableItem[]> {
  const reviews = readDb().reviews.filter((review) => review.customerId === customerId);
  const orders = (await ordersForEmail(email)).filter((order) => ["collected", "closed"].includes(order.status));
  return Promise.all(
    orders.flatMap((order) =>
      order.lines.map(async (line) => ({
        orderRef: order.reference,
        orderCreatedAt: order.createdAt,
        slug: line.slug,
        productName: line.name,
        lotCode: null,
        alreadyReviewed: reviews.some((review) => review.orderRef === order.reference && review.slug === line.slug),
        image: await productShotOf(line.slug, line.image),
        weightLabel: weightLabelOf(line.realGrams ?? line.estimatedGrams),
        collectedAt: collectedAtOf(order),
      })),
    ),
  );
}

function weightLabelOf(grams: number | null): string | null {
  if (!grams || grams <= 0) return null;
  return grams >= 1000 ? `${(grams / 1000).toFixed(grams % 1000 === 0 ? 0 : 1).replace(".", ",")} kg` : `${grams} g`;
}

/** La date de remise réelle, à défaut la date prévue du créneau. */
function collectedAtOf(order: Order): string | null {
  if (!["collected", "closed"].includes(order.status)) return null;
  return order.collectedAt ?? order.slotDate ?? order.createdAt;
}

export type SubmitInput = {
  customerId: string;
  email: string;
  orderRef: string;
  slug: string;
  rating: number;
  title: string;
  body: string;
  /** Critères cochés ; inconnus ignorés plutôt que rejetés. */
  tags?: string[];
  anonymous?: boolean;
};

export type SubmitResult =
  | { ok: true; review: Review; pointsAwarded: 0 }
  | { ok: false; error: string };

export async function submitReview(input: SubmitInput): Promise<SubmitResult> {
  const order = (await ordersForEmail(input.email)).find((candidate) => candidate.reference === input.orderRef);
  if (!order) return { ok: false, error: "Commande introuvable." };
  if (!["collected", "closed"].includes(order.status)) {
    return { ok: false, error: "Un avis ne peut être déposé qu'après la remise de la commande." };
  }
  const line = order.lines.find((candidate) => candidate.slug === input.slug);
  if (!line) return { ok: false, error: "Ce produit ne figure pas dans cette commande : l'avis ne pourrait pas être vérifié." };

  const rating = Math.round(input.rating);
  if (rating < 1 || rating > 5) return { ok: false, error: "Choisissez une note de 1 à 5." };
  if (input.body.trim().length < 20) return { ok: false, error: "Quelques mots de plus (20 caractères) aident les autres clients." };
  if (input.body.length > 1500) return { ok: false, error: "1500 caractères au maximum." };

  const duplicate = readDb().reviews.find(
    (review) => review.customerId === input.customerId && review.orderRef === input.orderRef && review.slug === input.slug,
  );
  if (duplicate) return { ok: false, error: "Vous avez déjà donné votre avis sur ce produit pour cette commande." };

  const review: Review = {
    id: randomUUID(),
    customerId: input.customerId,
    orderRef: order.reference,
    slug: line.slug,
    productName: line.name,
    rating: rating as Review["rating"],
    title: input.title.trim().slice(0, 90),
    body: input.body.trim(),
    verifiedPurchase: true,
    tags: (input.tags ?? []).filter(isReviewTag),
    anonymous: input.anonymous === true,
    status: "pending",
    submittedAt: new Date().toISOString(),
    publishedAt: null,
    rejectionReason: null,
  };

  mutateDb((db) => {
    db.reviews.push(review);
    db.audit.push({
      id: randomUUID(),
      at: review.submittedAt,
      actor: `customer:${input.customerId}`,
      action: "review.submitted",
      entity: `${order.reference}:${line.slug}`,
      detail: `${rating}/5 — vérifié`,
    });
  });

  /* Une soumission reste en attente de relecture. Aucun point n'est crédité
   * avant que la modération humaine ne publie l'avis. */
  return { ok: true, review, pointsAwarded: 0 };
}

/** Ce que le client a le droit de changer : sa note, son titre, son texte, ses
 * critères et son anonymat. Ni l'ordre, ni le produit, ni le statut. */
export type ReviewEditInput = {
  reviewId: string;
  customerId: string;
  rating: number;
  title: string;
  body: string;
  tags: string[];
  anonymous: boolean;
};

export type ReviewMutationResult = { ok: true } | { ok: false; error: string };

/**
 * Modification d'un avis par son auteur.
 *
 * ── Pourquoi la publication est retirée ───────────────────────────────────
 * Un avis publié est une affirmation publique, et les points qu'il a ouverts
 * reposent sur celle-ci. Réécrire le texte sans repasser par la relecture
 * transformerait la modération en formalité : on pourrait publier « très
 * bien » pour encaisser les points, puis réécrire. La règle est donc :
 * toute modification repasse l'avis en `pending`, et le crédit déjà accordé
 * est **retiré** dans la même mutation, avec sa ligne d'audit.
 *
 * ── Ce qui est refusé ────────────────────────────────────────────────────
 * Un avis qui n'appartient pas à ce client, un avis refusé (il faut en
 * déposer un nouveau : rouvrir un refus contournerait le motif), une note
 * hors barème et un texte trop court — les mêmes bornes que la soumission.
 */
export function updateReview(input: ReviewEditInput): ReviewMutationResult {
  const rating = Math.round(input.rating);
  if (rating < 1 || rating > 5) return { ok: false, error: "Choisissez une note de 1 à 5." };
  if (input.body.trim().length < 20) return { ok: false, error: "Quelques mots de plus (20 caractères) aident les autres clients." };
  if (input.body.length > 1500) return { ok: false, error: "1500 caractères au maximum." };

  let error: string | null = null;
  let revoked = 0;
  mutateDb((db) => {
    const target = db.reviews.find((review) => review.id === input.reviewId);
    if (!target) {
      error = "Avis introuvable.";
      return;
    }
    if (target.customerId !== input.customerId) {
      error = "Cet avis n'appartient pas à ce compte.";
      return;
    }
    if (target.status === "rejected") {
      error = "Un avis non publié ne se modifie pas : déposez-en un nouveau si vous le souhaitez.";
      return;
    }

    const now = new Date().toISOString();
    const wasPublished = target.status === "published";
    target.rating = rating as Review["rating"];
    target.title = input.title.trim().slice(0, 90);
    target.body = input.body.trim();
    target.tags = (input.tags ?? []).filter(isReviewTag);
    target.anonymous = input.anonymous === true;
    target.status = "pending";
    target.submittedAt = now;
    target.editedAt = now;
    target.publishedAt = null;
    /* La réponse de l'atelier portait sur l'ancien texte : la conserver
     * reviendrait à répondre à des mots qui n'existent plus. Elle est
     * retirée avec l'état publié, et le dit dans l'audit. */
    const hadReply = Boolean(target.staffReply);
    target.staffReply = null;

    if (wasPublished) {
      const credit = db.loyaltyEntries.find(
        (entry) =>
          entry.customerId === target.customerId &&
          entry.reason === "review" &&
          entry.orderRef === `${target.orderRef}:${target.slug}`,
      );
      if (credit) {
        db.loyaltyEntries = db.loyaltyEntries.filter((entry) => entry.id !== credit.id);
        revoked = credit.points;
      }
    }

    db.audit.push({
      id: randomUUID(),
      at: now,
      actor: `customer:${input.customerId}`,
      action: wasPublished ? "review.updated_after_publication" : "review.updated",
      entity: `${target.orderRef}:${target.slug}`,
      detail:
        `${rating}/5 — repasse en relecture` +
        (wasPublished ? ` · publication retirée` : "") +
        (revoked ? ` · ${revoked} points annulés` : "") +
        (hadReply ? " · réponse d'atelier retirée" : ""),
    });
  });

  return error ? { ok: false, error } : { ok: true };
}

/**
 * Retrait d'un avis par son auteur.
 *
 * Le retrait n'est proposé qu'en ligne sur la page « Mes avis », avec un
 * dialogue qui annonce ce qu'il emporte : une publication retirée, c'est le
 * crédit qui l'accompagnait qui s'en va — et l'avis qui disparaît de la fiche
 * produit. Les points sont annulés dans la même mutation ; l'entrée d'audit
 * est conservée, l'avis non.
 */
export function deleteReview(reviewId: string, customerId: string): ReviewMutationResult {
  let error: string | null = null;
  mutateDb((db) => {
    const target = db.reviews.find((review) => review.id === reviewId);
    if (!target) {
      error = "Avis introuvable.";
      return;
    }
    if (target.customerId !== customerId) {
      error = "Cet avis n'appartient pas à ce compte.";
      return;
    }

    const now = new Date().toISOString();
    const credit = db.loyaltyEntries.find(
      (entry) =>
        entry.customerId === target.customerId && entry.reason === "review" && entry.orderRef === `${target.orderRef}:${target.slug}`,
    );
    const points = credit?.points ?? 0;
    if (credit) db.loyaltyEntries = db.loyaltyEntries.filter((entry) => entry.id !== credit.id);
    db.reviews = db.reviews.filter((review) => review.id !== target.id);

    db.audit.push({
      id: randomUUID(),
      at: now,
      actor: `customer:${customerId}`,
      action: "review.deleted",
      entity: `${target.orderRef}:${target.slug}`,
      detail: `${target.rating}/5 · statut ${target.status} · ${points} points annulés`,
    });
  });

  return error ? { ok: false, error } : { ok: true };
}

/**
 * Réponse de l'atelier sous un avis publié — geste du PERSONNEL.
 *
 * Même règle que `moderate` : elle exige une identité, ne s'applique qu'à un
 * avis publié, et n'est jamais exposée comme Server Action cliente. Un client
 * qui pourrait répondre à son propre avis sous l'étiquette de l'atelier
 * signerait lui-même la maison.
 */
export type ReplyResult = { ok: true } | { ok: false; error: string };

export function replyToReview(reviewId: string, body: string, actor: string): ReplyResult {
  const cleanBody = body.trim();
  const cleanActor = actor.trim();
  if (!cleanActor) return { ok: false, error: "L'identité du membre du personnel est requise pour répondre à un avis." };
  if (cleanBody.length < 10) return { ok: false, error: "Une réponse d'atelier se lit : dix caractères au moins." };
  if (cleanBody.length > 800) return { ok: false, error: "800 caractères au maximum." };

  let error: string | null = null;
  mutateDb((db) => {
    const target = db.reviews.find((review) => review.id === reviewId);
    if (!target) {
      error = "Avis introuvable.";
      return;
    }
    if (target.status !== "published") {
      error = "Seul un avis publié peut recevoir une réponse d'atelier.";
      return;
    }
    const now = new Date().toISOString();
    target.staffReply = { body: cleanBody, actor: cleanActor, at: now };
    db.audit.push({
      id: randomUUID(),
      at: now,
      actor: cleanActor,
      action: "review.replied",
      entity: `${target.orderRef}:${target.slug}`,
      detail: `${cleanBody.length} caractères`,
    });
  });

  return error ? { ok: false, error } : { ok: true };
}

export const reviewsFor = (customerId: string): Review[] =>
  readDb()
    .reviews.filter((review) => review.customerId === customerId)
    .sort((a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime());

/**
 * Réconciliation du crédit d'avis avec l'état RÉEL des avis du client.
 *
 * ── Pourquoi ce n'est pas un doublon de la publication ────────────────────
 * `moderate` écrit le crédit au moment exact où l'avis devient publié — c'est
 * la voie normale. Mais un crédit peut aussi manquer après une interruption
 * entre deux écritures, ou exister alors que l'avis est repassé en relecture
 * (le client l'a modifié dans une version antérieure au retrait explicite).
 * Cette fonction ne publie rien : elle aligne le portefeuille sur les avis
 * publiés et n'écrit que la différence.
 *
 * Elle est idempotente : appelée deux fois de suite, la seconde ne change
 * rien. C'est ce qui permet de la brancher au rendu d'une page sans rejouer
 * une écriture à chaque visite.
 */
export function syncReviewCredits(customerId: string): { awarded: number; revoked: number } {
  const db = readDb();
  const published = db.reviews.filter((review) => review.customerId === customerId && review.status === "published");
  const credits = db.loyaltyEntries.filter((entry) => entry.customerId === customerId && entry.reason === "review");
  const publishedKeys = new Set(published.map((review) => `${review.orderRef}:${review.slug}`));
  const staleKeys = credits
    .map((entry) => entry.orderRef ?? "")
    .filter((key) => !publishedKeys.has(key));

  if (staleKeys.length === 0 && published.every((review) => credits.some((entry) => entry.orderRef === `${review.orderRef}:${review.slug}`))) {
    return { awarded: 0, revoked: 0 };
  }

  let awarded = 0;
  let revoked = 0;
  mutateDb((draft) => {
    for (const key of staleKeys) {
      const before = draft.loyaltyEntries.length;
      draft.loyaltyEntries = draft.loyaltyEntries.filter(
        (entry) => !(entry.customerId === customerId && entry.reason === "review" && entry.orderRef === key),
      );
      revoked += before - draft.loyaltyEntries.length;
    }
    for (const review of published) {
      const key = `${review.orderRef}:${review.slug}`;
      const credit = awardPointsInDb(draft, {
        customerId,
        points: REVIEW_POINTS,
        reason: "review",
        orderRef: key,
        basis: "Avis vérifié publié",
        at: review.publishedAt ? new Date(review.publishedAt) : new Date(),
      });
      if (credit) awarded += 1;
    }
  });

  return { awarded, revoked };
}

/**
 * Ce que la carte d'un avis publié doit afficher, et que la vue ne peut pas
 * calculer seule : la photo du produit (elle vit dans le catalogue) et la
 * date de remise (elle vit dans la commande). La capture 6.2 montre les deux
 * sur chaque carte ; sans ce contrat, la vue n'avait que le texte.
 */
export type PublishedReviewView = Review & {
  image: string | null;
  collectedAt: string | null;
};

/** Avis publiés d'un client, enrichis pour l'affichage — jamais recalculés
 *  par la vue : tout vient de la commande et du produit, pas du formulaire.
 *
 *  Le portefeuille est réconcilié au passage : un avis publié ouvre le crédit
 *  annoncé, et un avis repassé en relecture ne le garde pas. C'est idempotent,
 *  donc sans effet à la deuxième visite. */
export async function publishedViewsFor(customerId: string, email: string): Promise<PublishedReviewView[]> {
  syncReviewCredits(customerId);
  const orders = await ordersForEmail(email);
  const byRef = new Map(orders.map((order) => [order.reference, order]));
  const published = readDb().reviews.filter(
    (review) => review.customerId === customerId && review.status === "published",
  );

  return Promise.all(
    published.map(async (review) => {
      const order = byRef.get(review.orderRef);
      const line = order?.lines.find((candidate) => candidate.slug === review.slug);
      return {
        ...review,
        image: line ? await productShotOf(line.slug, line.image) : null,
        collectedAt: order?.collectedAt ?? null,
      };
    }),
  );
}

export const publishedReviewsFor = (slug: string): Review[] =>
  readDb()
    .reviews.filter((review) => review.slug === slug && review.status === "published")
    .sort((a, b) => new Date(b.publishedAt ?? b.submittedAt).getTime() - new Date(a.publishedAt ?? a.submittedAt).getTime());

/**
 * Mutation de modération métier : publication ou refus motivé.
 *
 * Seul un appelant côté personnel, authentifié hors de ce service, doit
 * l'utiliser. Ne pas l'exposer comme Server Action cliente : le dépôt ne
 * possède pas encore de garde/identité staff ni d'interface boutique.
 */
export type ModerateResult = { ok: true; pointsAwarded: number } | { ok: false; error: string };

export function moderate(reviewId: string, decision: "publish" | "reject", reason: string, actor: string): ModerateResult {
  const cleanReason = reason.trim();
  const cleanActor = actor.trim();
  if (!cleanActor) return { ok: false, error: "L'identité du membre du personnel est requise pour modérer un avis." };
  if (decision === "reject" && cleanReason.length < 5) {
    return { ok: false, error: "Un refus doit être motivé : le client verra la raison." };
  }

  const now = new Date();
  let pointsAwarded = 0;
  let error: string | null = null;
  mutateDb((db) => {
    const target = db.reviews.find((candidate) => candidate.id === reviewId);
    if (!target) {
      error = "Avis introuvable.";
      return;
    }

    /* Le rejeu d'une publication est sans effet secondaire; la clé du crédit
     * est elle-même idempotente, et permet de réparer un crédit manquant après
     * une interruption entre écritures dans un ancien stockage. */
    if (target.status === "published" && decision === "publish" && target.verifiedPurchase) {
      const existingOrMissingCredit = awardPointsInDb(db, {
        customerId: target.customerId,
        points: REVIEW_POINTS,
        reason: "review",
        orderRef: `${target.orderRef}:${target.slug}`,
        basis: "Avis vérifié publié",
        at: target.publishedAt ? new Date(target.publishedAt) : now,
      });
      pointsAwarded = existingOrMissingCredit?.points ?? 0;
      return;
    }
    if (target.status !== "pending") {
      error = "Cet avis a déjà été traité.";
      return;
    }
    if (decision === "publish" && !target.verifiedPurchase) {
      error = "Seul un avis rattaché à un achat vérifié peut être publié.";
      return;
    }

    target.status = decision === "publish" ? "published" : "rejected";
    target.publishedAt = decision === "publish" ? now.toISOString() : null;
    target.rejectionReason = decision === "reject" ? cleanReason : null;

    if (decision === "publish") {
      const credit = awardPointsInDb(db, {
        customerId: target.customerId,
        points: REVIEW_POINTS,
        reason: "review",
        orderRef: `${target.orderRef}:${target.slug}`,
        basis: "Avis vérifié publié",
        at: now,
      });
      pointsAwarded = credit?.points ?? 0;
    }

    db.audit.push({
      id: randomUUID(),
      at: now.toISOString(),
      actor: cleanActor,
      action: decision === "publish" ? "review.published" : "review.rejected",
      entity: `${target.orderRef}:${target.slug}`,
      detail:
        decision === "publish"
          ? `${target.rating}/5 · achat vérifié · ${pointsAwarded} points crédités`
          : `${target.rating}/5 · motif : ${cleanReason}`,
    });
  });

  return error ? { ok: false, error } : { ok: true, pointsAwarded };
}

export type ReviewSummary = { count: number; average: number; distribution: Record<number, number> };

export function summaryFor(slug: string): ReviewSummary {
  const reviews = publishedReviewsFor(slug);
  const distribution: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  for (const review of reviews) distribution[review.rating] += 1;
  return {
    count: reviews.length,
    average: reviews.length === 0 ? 0 : reviews.reduce((sum, review) => sum + review.rating, 0) / reviews.length,
    distribution,
  };
}

/** Points crédités pour une commande remise — même logique de preuve. */
export function awardOrderPoints(customerId: string, order: Order): number {
  if (!["collected", "closed"].includes(order.status)) return 0;
  const euros = Math.floor((order.finalTotalCents ?? order.estimatedTotalCents) / 100);
  return awardPoints({ customerId, points: euros, reason: "order", orderRef: order.reference })?.points ?? 0;
}
