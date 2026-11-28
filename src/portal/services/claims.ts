/**
 * F-10 / R19 · Réclamations et garantie de conformité.
 * ────────────────────────────────────────────────────────────────────────────
 * Deux délais cohabitent, et les confondre est l'erreur la plus fréquente des
 * interfaces de service après-vente :
 *
 *   · **délai de réclamation qualité** — court (3 jours sur la viande fraîche),
 *     fixé par rayon : il déclenche une solution commerciale rapide ;
 *   · **garantie légale de conformité** — deux ans (art. L. 217-12 C. conso.),
 *     imprescriptible par nos conditions : elle reste ouverte même après le
 *     délai qualité.
 *
 * L'écran de réclamation affiche donc toujours les deux, et ne présente jamais
 * le premier comme une extinction du second. Une réclamation porte sur une
 * **ligne** identifiée par son lot : c'est ce qui rend la réponse possible côté
 * atelier.
 */

import { randomUUID } from "node:crypto";
import type { Order } from "@/core/domain/orders";
import { getMarketConfig } from "@/portal/config/market";
import { orderEntitlements } from "@/portal/core/entitlements";
import { DAY_MS } from "@/portal/core/status";
import { mutateDb, readDb, type Claim, type ClaimPhoto, type ClaimStep } from "@/portal/data/store";

/** Ré-exporté : le formulaire n'importe que le service, jamais le magasin. */
export type { ClaimPhoto };
import { categorySlugOf } from "@/portal/data/catalogue";
import { lotForLine } from "@/portal/data/traceability";
import { normalizeEmail } from "@/portal/auth/tokens";
import { enqueueAndDeliver } from "./notifications";

export type ClaimReason = Claim["reason"];
export type ClaimRemedy = Claim["remedy"];

export const REASONS: { key: ClaimReason; label: string; hint: string }[] = [
  { key: "quality", label: "Qualité du produit", hint: "Aspect, odeur, goût, maturité." },
  { key: "wrong_item", label: "Article erroné", hint: "Ce n'est pas ce que vous aviez commandé." },
  { key: "weight", label: "Écart de poids", hint: "Le poids pesé ne correspond pas à ce qui a été réglé." },
  { key: "missing_item", label: "Article manquant", hint: "Un article de la commande n'était pas dans le sac." },
  { key: "transport_damage", label: "Avarie de transport", hint: "Emballage ouvert, produit abîmé à la livraison." },
  { key: "recall", label: "Rappel produit", hint: "Un avis de sécurité concerne votre lot." },
];

export const REMEDIES: { key: ClaimRemedy; label: string; hint: string }[] = [
  { key: "replacement", label: "Remplacement", hint: "Même produit, à retirer quand vous voulez." },
  { key: "refund", label: "Remboursement", hint: "Sur le moyen de paiement d'origine." },
  { key: "partial_refund", label: "Remboursement partiel", hint: "Pour un écart de poids ou une pièce entamée." },
  { key: "credit", label: "Avoir", hint: "Utilisable en boutique ou en ligne, valable un an." },
];

export type ClaimWindow = {
  qualityOpen: boolean;
  qualityEndsAt: string | null;
  warrantyEndsAt: string;
  qualityDays: number;
  warrantyOpen: boolean;
};

/** Les deux délais, calculés depuis la remise. */
export function claimWindow(order: Order, now = new Date()): ClaimWindow {
  const entitlements = orderEntitlements(order, now);
  const handover = new Date(order.collectedAt ?? order.createdAt);
  const qualityDays = Math.max(...order.lines.map((line) => getMarketConfig().categoryRules[categorySlugOf(line.slug)]?.qualityClaimDays ?? 7));
  const warrantyEndsAt =
    entitlements.conformityWarrantyAt ?? new Date(handover.getTime() + entitlements.conformityWarrantyDays * DAY_MS);
  const qualityEndsAt = new Date(handover.getTime() + qualityDays * DAY_MS);
  return {
    qualityOpen: qualityEndsAt.getTime() > now.getTime(),
    qualityEndsAt: qualityEndsAt.toISOString(),
    warrantyEndsAt: warrantyEndsAt.toISOString(),
    qualityDays,
    warrantyOpen: warrantyEndsAt.getTime() > now.getTime(),
  };
}

export type ClaimContext = {
  orderRef: string;
  window: ClaimWindow;
  lines: { lineId: string; name: string; lotCode: string; amountCents: number; bestBefore: string }[];
  accepted: boolean;
  blockedReason: string | null;
};

export function claimContext(order: Order, now = new Date()): ClaimContext {
  const window = claimWindow(order, now);
  const lines = order.lines.map((line) => {
    const lot = lotForLine(line, order.createdAt);
    return {
      lineId: line.id,
      name: line.name,
      lotCode: lot.lotCode,
      amountCents: line.finalTotalCents ?? line.estimatedTotalCents,
      /* La référence 7.2 montre la DLC à côté du lot : sur une réclamation pour
       * fraîcheur, la date limite fait partie de ce qu'on vient discuter. Vide
       * pour un article non périssable — une carte cadeau n'a pas de DLC. */
      bestBefore: lot.bestBefore ?? "",
    };
  });
  const delivered = ["collected", "closed"].includes(order.status);
  return {
    orderRef: order.reference,
    window,
    lines,
    accepted: delivered && window.warrantyOpen,
    blockedReason: delivered
      ? window.warrantyOpen
        ? null
        : "La garantie légale de conformité de deux ans est écoulée."
      : "Une réclamation peut être déposée dès la remise de la commande.",
  };
}

/**
 * Le motif qui ne se raconte pas, il se montre.
 *
 * « Qualité du produit » (fraîcheur, aspect, odeur) est le seul motif pour
 * lequel une photo est **exigée** : sans elle, l'atelier ne peut ni juger ni
 * trier, et le client reçoit une réponse à l'aveugle. Les autres motifs
 * (article manquant, écart de poids) se vérifient sur les données de la
 * commande — une photo n'y ajouterait rien.
 *
 * La règle vit dans le service, pas dans le formulaire : l'assistant la reflète
 * pour l'expérience, le serveur la fait respecter.
 */
export const PHOTO_REQUIRED_REASONS: ClaimReason[] = ["quality"];

/* ══ LE MONTANT D'UN AVOIR — une seule règle, deux lecteurs ════════════════
 * L'écran du dossier et la route du PDF doivent dire LE MÊME chiffre. Ils le
 * calculaient chacun de leur côté ; à l'écran, un dossier de « remboursement »
 * annonçait **50,00 €** (le prix de la ligne) alors que l'atelier avait promis
 * **12,80 €** dans le fil. Un avoir qui vaut quatre fois ce que la boutique a
 * écrit est un litige, pas un document.
 *
 * La règle :
 *   · `replacement` — rien à émettre : il n'y a pas d'avoir ;
 *   · `partial_refund` — le montant est **déclaré** par la boutique au moment
 *     de la résolution. Il n'est pas déductible du prix d'une ligne : un écart
 *     de poids vaut l'écart, pas la pièce. `null` tant qu'il n'est pas arrêté ;
 *   · `refund` / `credit` — le prix effectivement facturé pour la ligne.
 *
 * Le montant vit donc dans la donnée (`creditCents` du dossier), et non dans
 * un calcul de vue. Une vue qui recalcule un montant finit toujours par le
 * recalculer autrement.
 */
export function creditAmountFor(claim: Claim, lineCents: number): number {
  if (claim.status !== "resolved") return 0;
  if (claim.remedy === "replacement") return 0;
  if (claim.remedy === "partial_refund") return claim.creditCents ?? 0;
  return claim.creditCents ?? lineCents;
}

export function photoRequiredFor(reason: ClaimReason): boolean {
  return PHOTO_REQUIRED_REASONS.includes(reason);
}

export type ClaimInput = {
  order: Order;
  lineId: string;
  reason: ClaimReason;
  remedy: ClaimRemedy;
  message: string;
  email: string;
  customerId: string | null;
  /**
   * Quantité concernée, en grammes, telle que le client la déclare.
   * Optionnel : la capture 7.2 propose « Poids ou quantité concernée : 800 g »,
   * et cette valeur sert à l'atelier — c'est elle qu'il repèse. On ne l'exige
   * pas : un article manquant n'a pas de poids.
   */
  weightGrams?: number;
  /**
   * Nombre de pièces jointes réellement validées par l'appelant. Optionnel :
   * une réclamation déposée sans photo reste possible pour les motifs qui ne
   * l'exigent pas, et une donnée ancienne n'a pas à connaître ce champ.
   */
  photoCount?: number;
};

export async function submitClaim(
  input: ClaimInput,
): Promise<{ ok: true; reference: string } | { ok: false; error: string }> {
  const context = claimContext(input.order);
  if (!context.accepted) return { ok: false, error: context.blockedReason ?? "Réclamation impossible." };
  const line = input.order.lines.find((candidate) => candidate.id === input.lineId);
  if (!line) return { ok: false, error: "Sélectionnez l'article concerné." };
  if (input.message.trim().length < 15) {
    return { ok: false, error: "Décrivez le problème en quelques mots (15 caractères minimum)." };
  }
  /* Le motif le plus grave est celui qui se juge sur pièce. Refuser ici plutôt
   * qu'à l'écran : un formulaire forgé à la main contournerait l'assistant. */
  if (photoRequiredFor(input.reason) && (input.photoCount ?? 0) === 0) {
    return { ok: false, error: "PHOTO_REQUISE" };
  }

  const reference = mutateDb((db) => {
    const key = `claim:${new Date().getFullYear()}`;
    db.invoiceSequences[key] = (db.invoiceSequences[key] ?? 0) + 1;
    return `REC-${new Date().getFullYear()}-${String(db.invoiceSequences[key]).padStart(4, "0")}`;
  });

  const now = new Date().toISOString();
  const claim: Claim = {
    id: randomUUID(),
    reference,
    orderRef: input.order.reference,
    lineId: line.id,
    lotCode: lotForLine(line, input.order.createdAt).lotCode,
    reason: input.reason,
    remedy: input.remedy,
    message: input.message.trim(),
    status: "received",
    rejectionReason: null,
    createdAt: now,
    updatedAt: now,
    customerId: input.customerId,
    email: normalizeEmail(input.email),
    messages: [{ id: randomUUID(), author: "customer", body: input.message.trim(), at: now }],
    recallId: null,
    weightGrams: input.weightGrams ?? null,
    /* La première étape est datée à la création. Les suivantes le seront par
     * la boutique — et seulement quand elles auront lieu. */
    history: [{ step: "received", at: now, actor: "customer" }],
  };

  mutateDb((db) => {
    db.claims.push(claim);
    db.audit.push({
      id: randomUUID(),
      at: now,
      actor: input.customerId ? `customer:${input.customerId}` : "guest",
      action: "claim.submitted",
      entity: input.order.reference,
      detail: `${reference} — ${input.reason} / ${input.remedy}`,
    });
  });

  await enqueueAndDeliver({
    customer: input.customerId ? { id: input.customerId, email: input.email } : null,
    email: input.email,
    category: "claim_update",
    orderRef: input.order.reference,
    subject: `Réclamation enregistrée — ${reference}`,
    body:
      `Bonjour,\n\nNous avons reçu votre réclamation sur « ${line.name} » (lot ${claim.lotCode}) le ${now}.\n\n` +
      `Réponse attendue sous deux jours ouvrés. La garantie légale de conformité de deux ans reste ouverte indépendamment de cet échange, ` +
      `et la médiation de la consommation est disponible gratuitement en cas de désaccord (art. L. 612-1 C. conso.).`,
  });

  return { ok: true, reference };
}

/**
 * Ajoute des pièces jointes à une réclamation (Décision #8).
 *
 * Écrit **après** `submitClaim`, jamais pendant : la photo est déposée sur une
 * réclamation qui existe déjà et qui porte une référence. Une photo orpheline
 * (téléversée puis formulaire abandonné) n'a donc pas de raison d'exister, et
 * le service n'a pas de nettoyage à faire.
 *
 * Le dépôt est **idempotent par identifiant** : rejouer le même identifiant
 * (un double clic, un rejeu réseau) ne duplique pas la ligne.
 */
export function addClaimPhotos(
  reference: string,
  photos: ClaimPhoto[],
): { ok: true; added: number } | { ok: false; error: string } {
  const claim = readDb().claims.find((candidate) => candidate.reference === reference);
  if (!claim) return { ok: false, error: "Réclamation introuvable." };
  const existing = claim.photos ?? [];
  const fresh = photos.filter((photo) => !existing.some((known) => known.id === photo.id));
  if (fresh.length === 0) return { ok: true, added: 0 };
  mutateDb((db) => {
    const target = db.claims.find((candidate) => candidate.reference === reference);
    if (!target) return;
    target.photos = [...(target.photos ?? []), ...fresh];
    target.updatedAt = new Date().toISOString();
    db.audit.push({
      id: randomUUID(),
      at: new Date().toISOString(),
      actor: target.customerId ? `customer:${target.customerId}` : "guest",
      action: "claim.photos",
      entity: target.orderRef,
      detail: `${reference} — ${fresh.length} photo(s) : ${fresh.map((photo) => photo.name).join(", ")}`,
    });
  });
  return { ok: true, added: fresh.length };
}

export function addClaimMessage(
  claimId: string,
  author: "customer" | "store",
  body: string,
): { ok: boolean; error?: string } {
  if (body.trim().length < 2) return { ok: false, error: "Message vide." };
  mutateDb((db) => {
    const claim = db.claims.find((candidate) => candidate.id === claimId);
    if (!claim) return;
    const now = new Date().toISOString();
    claim.messages.push({ id: randomUUID(), author, body: body.trim(), at: now });
    claim.updatedAt = now;
    /* Un message de la boutique fait passer le dossier en « analyse » — une
     * fois. Sans ce garde-fou, chaque réponse réécrivait l'horodatage de
     * l'étape et la capture 7.3 aurait affiché la date du DERNIER message
     * sous l'étape « Analyse de l'atelier » : le dossier semblait n'avoir
     * jamais été analysé le jour où il l'a été. */
    if (author === "store" && claim.status === "received") {
      claim.status = "under_review";
      claim.history = [...(claim.history ?? []), { step: "under_review", at: now, actor: "store" }];
    }
  });
  return { ok: true };
}

/* ══ LA TRANSITION DE STATUT, EN UN SEUL ENDROIT ═══════════════════════════
 * `resolved` et `rejected` ne s'écrivent pas à la main dans une action :
 * c'est ici que le statut change ET que l'étape se date, ensemble. Séparer les
 * deux (comme le faisait un `claim.status = …` saupoudré) produisait des
 * dossiers résolus sans étape de clôture — l'écran affichait alors un suivi
 * qui s'arrêtait avant la fin.
 */
export function setClaimStatus(
  claimId: string,
  status: Claim["status"],
  rejectionReason: string | null = null,
): { ok: boolean; error?: string } {
  const result = mutateDb((db) => {
    const claim = db.claims.find((candidate) => candidate.id === claimId);
    if (!claim) return { ok: false, error: "Dossier introuvable." };
    if (claim.status === status) return { ok: true };
    const now = new Date().toISOString();
    claim.status = status;
    claim.updatedAt = now;
    claim.rejectionReason = status === "rejected" ? rejectionReason : null;
    const step: ClaimStep =
      status === "received"
        ? { step: "received", at: now, actor: "store" }
        : status === "under_review"
          ? { step: "under_review", at: now, actor: "store" }
          : { step: "closed", at: now, actor: "store" };
    claim.history = [...(claim.history ?? []), step];
    return { ok: true };
  });
  return result;
}

export const claimsFor = (email: string) =>
  readDb()
    .claims.filter((claim) => claim.email === normalizeEmail(email))
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

export const claimsForOrder = (orderRef: string) => readDb().claims.filter((claim) => claim.orderRef === orderRef);

export const claimByReference = (reference: string): Claim | null =>
  readDb().claims.find((claim) => claim.reference === reference) ?? null;

export const CLAIM_STATUS_LABEL: Record<Claim["status"], string> = {
  received: "Reçue",
  under_review: "En cours d'examen",
  resolved: "Résolue",
  rejected: "Refusée",
};
