/**
 * F-17 · Abonnements et commandes récurrentes.
 * ────────────────────────────────────────────────────────────────────────────
 * Un abonnement n'est pas un panier enregistré : c'est un **engagement de
 * prélèvement**. Trois exigences structurent ce module.
 *
 *  1. **L'annulation est définitive et opposable.** `canGenerateOrder()` est le
 *     seul point d'entrée du planificateur : une fois `status = "cancelled"`,
 *     aucune exécution concurrente ne peut produire une commande, même si le
 *     cycle était déjà en file.
 *  2. **SCA puis mandat.** La première échéance d'une carte exige
 *     l'authentification forte ; les suivantes sont des paiements initiés par le
 *     commerçant (MIT) adossés à une référence de mandat (R14, DSP2).
 *  3. **Rien n'est prélevé sans préavis.** Une échéance à venir est annoncée
 *     trois jours avant, avec son montant estimé et la possibilité de sauter le
 *     cycle jusqu'à la coupure.
 *
 * Le droit de rétractation suit F-09 : il s'applique aux lignes éligibles, et
 * l'abonnement lui-même se résilie à tout moment (art. L. 215-1 pour les
 * contrats à reconduction, R4).
 */

import { randomUUID } from "node:crypto";
import type { Order } from "@/core/domain/orders";
import { getMarketConfig } from "@/portal/config/market";
import { rulesService } from "@/services/rules-service";
import { mutateDb, readDb, type Subscription, type SubscriptionFrequency } from "@/portal/data/store";
import { categorySlugOf } from "@/portal/data/catalogue";
import { categoryRule } from "@/portal/config/market";
import { enqueueAndDeliver } from "./notifications";
import { storeInfo } from "./orders";

const DAY = 86_400_000;
export const NOTICE_DAYS = 3;

const WEEKDAYS = ["", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"];

/** Prochaine occurrence du jour de semaine demandé, à partir de `from + 1 j`. */
export function nextRunAt(weekday: number, frequency: SubscriptionFrequency, from = new Date()): string {
  const date = new Date(from.getTime());
  date.setUTCHours(9, 0, 0, 0);
  const step = frequency === "weekly" ? 7 : 14;
  const current = date.getUTCDay() === 0 ? 7 : date.getUTCDay();
  const delta = (weekday - current + 7) % 7 || 7;
  date.setUTCDate(date.getUTCDate() + delta);
  /* Une échéance bimensuelle doit respecter la parité de quinzaine : on avance
   * par pas de 14 jours jusqu'à être après la date de référence. */
  while (date.getTime() <= from.getTime() + DAY) date.setUTCDate(date.getUTCDate() + step);
  return date.toISOString();
}

const sequence = (): string =>
  mutateDb((db) => {
    const key = `subscription:${new Date().getFullYear()}`;
    db.invoiceSequences[key] = (db.invoiceSequences[key] ?? 0) + 1;
    return `ABO-${new Date().getFullYear()}-${String(db.invoiceSequences[key]).padStart(4, "0")}`;
  });

export type SubscriptionView = {
  subscription: Subscription;
  storeName: string;
  totalCents: number;
  itemCount: number;
  nextRunLabel: string;
  chargePreviewCents: number;
  /**
   * Tolérance de pesée appliquée au prélèvement, en pourcentage — lue dans la
   * version de règles en vigueur, jamais recopiée dans la vue. La vue l'affiche
   * telle quelle : un chiffre écrit en dur dans une phrase légale devient faux
   * le jour où la règle change.
   */
  weighingTolerancePercent: number;
  /** L'échéance annoncée est-elle dans la fenêtre de préavis ? */
  announcementDue: boolean;
  canActNow: boolean;
  blockReason: string | null;
  withdrawalNote: string;
};

const total = (subscription: Subscription): number =>
  subscription.items.reduce(
    (sum, item) => sum + (item.grams ? Math.round((item.pricePerKgCents * item.grams) / 1000) : item.pricePerKgCents) * item.quantity,
    0,
  );

/**
 * Tolérance de pesée publiée, lue dans la version de règles en vigueur via le
 * service de règles (Mock ou API selon la source). Aucun repli silencieux : si
 * la version n'est pas lisible, la vue n'invente pas de pourcentage.
 */
async function publishedWeighingTolerance(): Promise<number> {
  const version = await rulesService.getPublishedVersion();
  return version.parameters.tolerancePercent;
}

const dateLabel = (iso: string): string =>
  new Date(iso).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });

export async function viewOf(subscription: Subscription, now = new Date()): Promise<SubscriptionView> {
  const config = getMarketConfig();
  const store = await storeInfo(subscription.storeId);
  const runAt = new Date(subscription.nextRunAt);
  const announcementDue = runAt.getTime() - now.getTime() <= NOTICE_DAYS * DAY && subscription.status === "active";
  const blockReason =
    subscription.status === "cancelled"
      ? `Abonnement résilié le ${new Date(subscription.cancelledAt ?? subscription.updatedAt).toLocaleDateString("fr-FR")}. Aucune commande ne sera plus créée.`
      : subscription.status === "paused"
        ? "Abonnement en pause : rien n'est préparé ni prélevé jusqu'à sa reprise."
        : subscription.skippedRunAt === subscription.nextRunAt
          ? `Le cycle du ${dateLabel(subscription.nextRunAt)} est sauté. Le suivant est préparé normalement.`
          : null;

  return {
    subscription,
    storeName: store?.shortName ?? subscription.storeId,
    totalCents: total(subscription),
    itemCount: subscription.items.length,
    weighingTolerancePercent: await publishedWeighingTolerance(),
    nextRunLabel: `${dateLabel(subscription.nextRunAt)} — ${WEEKDAYS[subscription.weekday] ?? ""}`,
    chargePreviewCents: total(subscription),
    announcementDue,
    canActNow: subscription.status !== "cancelled",
    blockReason,
    withdrawalNote:
      config.markets[config.defaultMarket].withdrawalDays > 0
        ? "Les lignes éligibles restent couvertes par le droit de rétractation de quatorze jours après chaque livraison."
        : "",
  };
}

export const subscriptionsFor = (customerId: string): Subscription[] =>
  readDb()
    .subscriptions.filter((subscription) => subscription.customerId === customerId)
    .sort((a, b) => {
      const rank = (status: Subscription["status"]) => (status === "active" ? 0 : status === "paused" ? 1 : 2);
      return rank(a.status) - rank(b.status) || new Date(a.nextRunAt).getTime() - new Date(b.nextRunAt).getTime();
    });

/**
 * C-10 : catégorisation des abonnements par statut — le calcul est dans le service.
 * Retourne les abonnements vivants (actif ou en pause), les résiliés, et le
 * nombre d'abonnements actifs pour l'affichage en vue.
 */
export type SubscriptionCategories = {
  live: SubscriptionView[];
  ended: SubscriptionView[];
  activeCount: number;
};

export async function subscriptionCategories(customerId: string): Promise<SubscriptionCategories> {
  const views = await Promise.all(subscriptionsFor(customerId).map((subscription) => viewOf(subscription)));
  const live = views.filter((view) => view.subscription.status !== "cancelled");
  const ended = views.filter((view) => view.subscription.status === "cancelled");
  const activeCount = views.filter((view) => view.subscription.status === "active").length;
  return { live, ended, activeCount };
}

export const subscriptionById = (customerId: string, id: string): Subscription | null =>
  readDb().subscriptions.find((subscription) => subscription.id === id && subscription.customerId === customerId) ?? null;

export type CreateInput = {
  customerId: string;
  email: string;
  order: Order;
  frequency: SubscriptionFrequency;
  weekday: number;
  note: string;
  mandateType: "card" | "sepa";
};

export async function createFromOrder(
  input: CreateInput,
): Promise<{ ok: true; subscription: Subscription } | { ok: false; error: string }> {
  if (input.order.lines.length === 0) return { ok: false, error: "La commande ne contient aucune ligne." };
  if (input.weekday < 1 || input.weekday > 7) return { ok: false, error: "Choisissez un jour de la semaine." };

  const now = new Date();
  const reference = sequence();
  const subscription: Subscription = {
    id: randomUUID(),
    reference,
    customerId: input.customerId,
    status: "active",
    frequency: input.frequency,
    weekday: input.weekday,
    storeId: input.order.storeId,
    addressId: null,
    slotLabel: input.order.mode === "delivery" ? "Livraison — après-midi" : "Retrait — matin",
    items: input.order.lines.map((line) => ({
      slug: line.slug,
      name: line.name,
      grams: line.realGrams ?? line.estimatedGrams,
      quantity: line.quantity,
      pricePerKgCents: line.pricePerKgCents,
    })),
    note: input.note.slice(0, 280),
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
    cancelledAt: null,
    nextRunAt: nextRunAt(input.weekday, input.frequency, now),
    skippedRunAt: null,
    mandate: {
      type: input.mandateType,
      reference: `MND-${reference}`,
      /* La première échéance est authentifiée par le client ; les suivantes
       * s'appuient sur ce mandat. */
      scaAt: null,
      mitReference: null,
    },
  };

  mutateDb((db) => {
    db.subscriptions.push(subscription);
    db.audit.push({
      id: randomUUID(),
      at: now.toISOString(),
      actor: `customer:${input.customerId}`,
      action: "subscription.created",
      entity: reference,
      detail: `${subscription.frequency} · ${WEEKDAYS[input.weekday]} · ${(total(subscription) / 100).toFixed(2)} €`,
    });
  });

  await enqueueAndDeliver({
    customer: { id: input.customerId, email: input.email },
    email: input.email,
    category: "order_confirmation",
    subject: `Votre abonnement ${reference} est actif`,
    body:
      `Votre abonnement est actif à partir du ${dateLabel(subscription.nextRunAt)}.\n\n` +
      `Montant estimé par cycle : ${(total(subscription) / 100).toFixed(2)} €. ` +
      `Vous pouvez suspendre, sauter un cycle ou résilier à tout moment depuis votre espace, jusqu'à la coupure de préparation.\n\n` +
      `Premier prélèvement : authentification forte demandée. Les suivants s'appuient sur votre mandat ${subscription.mandate.reference}.`,
  });

  return { ok: true, subscription };
}

/* ── Gestes ──────────────────────────────────────────────────────────────── */

type Mutation = { ok: true } | { ok: false; error: string };

function patch(customerId: string, id: string, apply: (subscription: Subscription) => Mutation): Mutation {
  const found = subscriptionById(customerId, id);
  if (!found) return { ok: false, error: "Abonnement introuvable." };
  if (found.status === "cancelled") return { ok: false, error: "Cet abonnement est résilié : il ne peut plus être modifié." };
  const result = mutateDb((db) => {
    const target = db.subscriptions.find((candidate) => candidate.id === id);
    if (!target) return { ok: false as const, error: "Abonnement introuvable." };
    const outcome = apply(target);
    if (outcome.ok) target.updatedAt = new Date().toISOString();
    return outcome;
  });
  return result;
}

export const pause = (customerId: string, id: string): Mutation =>
  patch(customerId, id, (subscription) => {
    subscription.status = "paused";
    return { ok: true };
  });

export const resume = (customerId: string, id: string): Mutation =>
  patch(customerId, id, (subscription) => {
    subscription.status = "active";
    subscription.skippedRunAt = null;
    subscription.nextRunAt = nextRunAt(subscription.weekday, subscription.frequency);
    return { ok: true };
  });

export const skipNext = (customerId: string, id: string): Mutation =>
  patch(customerId, id, (subscription) => {
    if (subscription.status !== "active") return { ok: false, error: "Seul un abonnement actif peut sauter un cycle." };
    subscription.skippedRunAt = subscription.nextRunAt;
    subscription.nextRunAt = new Date(new Date(subscription.nextRunAt).getTime() + (subscription.frequency === "weekly" ? 7 : 14) * DAY).toISOString();
    return { ok: true };
  });

export function updateItems(
  customerId: string,
  id: string,
  items: { slug: string; quantity: number }[],
): Mutation {
  const found = subscriptionById(customerId, id);
  if (!found) return { ok: false, error: "Abonnement introuvable." };
  return patch(customerId, id, (subscription) => {
    const next = subscription.items
      .map((item) => {
        const wanted = items.find((candidate) => candidate.slug === item.slug);
        return wanted ? { ...item, quantity: Math.max(0, Math.min(10, wanted.quantity)) } : item;
      })
      .filter((item) => item.quantity > 0);
    if (next.length === 0) return { ok: false, error: "Un abonnement doit contenir au moins un article." };
    subscription.items = next;
    return { ok: true };
  });
}

/**
 * Résiliation. Écrite en une transaction : le statut bascule, le mandat est
 * révoqué, l'e-mail part. Le planificateur ne verra jamais un état intermédiaire.
 */
export async function cancel(customerId: string, id: string, email: string, reason: string): Promise<Mutation> {
  const found = subscriptionById(customerId, id);
  if (!found) return { ok: false, error: "Abonnement introuvable." };
  if (found.status === "cancelled") return { ok: false, error: "Cet abonnement est déjà résilié." };

  const now = new Date().toISOString();
  mutateDb((db) => {
    const target = db.subscriptions.find((candidate) => candidate.id === id);
    if (!target) return;
    target.status = "cancelled";
    target.cancelledAt = now;
    target.updatedAt = now;
    target.skippedRunAt = null;
    target.mandate.mitReference = null;
    db.audit.push({
      id: randomUUID(),
      at: now,
      actor: `customer:${customerId}`,
      action: "subscription.cancelled",
      entity: target.reference,
      detail: reason.slice(0, 200) || "sans motif",
    });
  });

  await enqueueAndDeliver({
    customer: { id: customerId, email },
    email,
    category: "order_confirmation",
    subject: `Votre abonnement ${found.reference} est résilié`,
    body:
      `La résiliation est enregistrée le ${new Date(now).toLocaleString("fr-FR")}.\n\n` +
      `Aucune commande ne sera plus créée et aucun prélèvement n'aura lieu. ` +
      `Les commandes déjà préparées suivent leur cours et restent couvertes par le droit de rétractation pour les articles éligibles.`,
  });

  return { ok: true };
}

/* ── Le seul chemin autorisé pour créer une commande ─────────────────────── */

export type RunDecision =
  | { allowed: true; subscription: Subscription; totalCents: number; scaRequired: boolean }
  | { allowed: false; reason: string };

/**
 * Décision d'exécution du planificateur.
 * Point d'entrée unique : c'est ici que « résilié » devient opposable, y compris
 * face à une exécution concurrente déjà en file (le statut est relu à chaque
 * appel, dans le magasin, et non depuis un objet en mémoire).
 */
export function canGenerateOrder(subscriptionId: string, now = new Date()): RunDecision {
  const subscription = readDb().subscriptions.find((candidate) => candidate.id === subscriptionId);
  if (!subscription) return { allowed: false, reason: "abonnement-inconnu" };
  if (subscription.status === "cancelled") return { allowed: false, reason: "abonnement-resilie" };
  if (subscription.status === "paused") return { allowed: false, reason: "abonnement-en-pause" };
  if (subscription.skippedRunAt && subscription.nextRunAt === subscription.skippedRunAt) {
    return { allowed: false, reason: "cycle-saute" };
  }
  if (new Date(subscription.nextRunAt).getTime() > now.getTime()) return { allowed: false, reason: "cycle-pas-encore-du" };

  return {
    allowed: true,
    subscription,
    totalCents: total(subscription),
    /* SCA sur la première échéance carte, puis mandat (MIT). */
    scaRequired: subscription.mandate.type === "card" && subscription.mandate.scaAt === null,
  };
}

/** Marque la première échéance comme authentifiée : le mandat prend le relais. */
export function markMandateAuthorised(subscriptionId: string): void {
  mutateDb((db) => {
    const target = db.subscriptions.find((candidate) => candidate.id === subscriptionId);
    if (!target || target.status === "cancelled") return;
    const now = new Date().toISOString();
    target.mandate.scaAt = target.mandate.scaAt ?? now;
    target.mandate.mitReference = target.mandate.mitReference ?? `MIT-${target.reference}`;
    target.nextRunAt = new Date(new Date(target.nextRunAt).getTime() + (target.frequency === "weekly" ? 7 : 14) * DAY).toISOString();
    target.updatedAt = now;
  });
}

/** Échéances à annoncer (préavis de trois jours), pour la file d'envoi. */
export function announcementsDue(now = new Date()): { subscription: Subscription; amountCents: number }[] {
  return readDb()
    .subscriptions.filter(
      (subscription) =>
        subscription.status === "active" &&
        new Date(subscription.nextRunAt).getTime() - now.getTime() <= NOTICE_DAYS * DAY &&
        new Date(subscription.nextRunAt).getTime() > now.getTime(),
    )
    .map((subscription) => ({ subscription, amountCents: total(subscription) }));
}

/** Lignes éligibles à la rétractation dans un abonnement (F-09). */
export function withdrawableItems(subscription: Subscription): { name: string; eligible: boolean; reason: string | null }[] {
  return subscription.items.map((item) => {
    const rule = categoryRule(categorySlugOf(item.slug));
    return {
      name: item.name,
      eligible: rule.withdrawable,
      reason: rule.withdrawable ? null : (rule.withdrawalExclusionReason ?? "Bien exclu du droit de rétractation."),
    };
  });
}
