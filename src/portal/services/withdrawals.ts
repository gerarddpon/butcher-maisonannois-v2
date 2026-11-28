/**
 * F-09 / R1 · Rétractation.
 * ────────────────────────────────────────────────────────────────────────────
 * Le parcours le plus contraint du portail, et le seul qui doit fonctionner
 * **sans compte** : un invité qui a commandé avec son e-mail et son téléphone
 * peut se rétracter (G2). Trois exigences de la spec structurent ce fichier :
 *
 *   · **Deux étapes** — un écran de décision, puis « Confirmer ». Le second clic
 *     est ce qui donne au client la possibilité réelle de se raviser ; un
 *     formulaire unique n'est pas un consentement éclairé.
 *   · **Accusé horodaté** — conservé côté serveur, avec le texte exact déclaré
 *     et une trace `submittedAt` en UTC. La notification de l'accusé ne dépend
 *     ni du consentement marketing ni des préférences.
 *   · **Ligne par ligne** — une commande peut mêler une carte cadeau
 *     (rétractable) et une pièce de boucherie (exclue, art. L. 221-28 4°). Le
 *     refus est alors **motivé par ligne**, jamais global.
 *
 * Le remboursement est dû au plus tard 14 jours après la rétractation, port
 * inclus. Si les biens n'ont pas été renvoyés, la boutique peut retenir la
 * somme (Art. 13(3) CRD) — cette retenue est explicite, jamais silencieuse.
 */

import { randomUUID } from "node:crypto";
import type { Order } from "@/core/domain/orders";
import { getMarketConfig } from "@/portal/config/market";
import { DAY_MS, withdrawalEligibility } from "@/portal/core/status";
import { mutateDb, readDb, type WithdrawalRequest } from "@/portal/data/store";
import { categorySlugOf } from "@/portal/data/catalogue";
import { categoryRule } from "@/portal/config/market";
import { normalizeEmail } from "@/portal/auth/tokens";
import { enqueueAndDeliver } from "./notifications";
import { lineTotalCents } from "./orders";

export type WithdrawableLine = {
  lineId: string;
  name: string;
  amountCents: number;
  eligible: boolean;
  reason: string | null;
};

export type WithdrawalPreview = {
  orderRef: string;
  handoverAt: string | null;
  windowEndsAt: string;
  daysLeft: number;
  open: boolean;
  closedReason: string | null;
  lines: WithdrawableLine[];
  refundableCents: number;
  excludedCents: number;
  refundDueAt: string;
  alreadySubmitted: boolean;
  existingReference: string | null;
};

/** Calcul du délai : il court **à partir de la remise** (Art. 9(2)(b) CRD). */
export function previewWithdrawal(order: Order, now = new Date()): WithdrawalPreview {
  const config = getMarketConfig(new Date(order.createdAt));
  const eligibility = withdrawalEligibility(order);
  const handover = eligibility.handoverAt;
  const windowEndsAt = handover ? new Date(handover.getTime() + config.markets[config.defaultMarket].withdrawalDays * DAY_MS) : null;
  const daysLeft = windowEndsAt ? Math.ceil((windowEndsAt.getTime() - now.getTime()) / DAY_MS) : 0;

  const existing = readDb().withdrawals.find((request) => request.orderRef === order.reference);

  const lines: WithdrawableLine[] = order.lines.map((line) => {
    const rule = categoryRule(categorySlugOf(line.slug), config);
    return {
      lineId: line.id,
      name: line.name,
      amountCents: lineTotalCents(line),
      eligible: rule.withdrawable,
      reason: rule.withdrawable ? null : (rule.withdrawalExclusionReason ?? "Bien exclu du droit de rétractation."),
    };
  });

  const closedReason = !handover
    ? "Le délai de rétractation court à compter de la remise : votre commande n'a pas encore été retirée ou livrée."
    : existing
      ? `Une rétractation a déjà été enregistrée (${existing.reference}).`
      : windowEndsAt && windowEndsAt.getTime() < now.getTime()
        ? "Le délai de quatorze jours est écoulé. La garantie de conformité de deux ans reste ouverte."
        : null;

  return {
    orderRef: order.reference,
    handoverAt: handover?.toISOString() ?? null,
    windowEndsAt: windowEndsAt?.toISOString() ?? "",
    daysLeft: Math.max(0, daysLeft),
    open: closedReason === null && lines.some((line) => line.eligible),
    closedReason,
    lines,
    refundableCents: lines.filter((line) => line.eligible).reduce((sum, line) => sum + line.amountCents, 0),
    excludedCents: lines.filter((line) => !line.eligible).reduce((sum, line) => sum + line.amountCents, 0),
    refundDueAt: new Date(now.getTime() + config.markets[config.defaultMarket].refundDays * DAY_MS).toISOString(),
    alreadySubmitted: Boolean(existing),
    existingReference: existing?.reference ?? null,
  };
}

export type SubmitInput = {
  order: Order;
  lineIds: string[];
  name: string;
  email: string;
  /** Texte déclaré — conservé tel quel dans l'accusé (preuve). */
  statement: string;
  source: "member" | "guest";
  customerId?: string | null;
  goodsReturned?: boolean;
};

export type SubmitResult =
  | { ok: true; reference: string; acknowledgement: WithdrawalAcknowledgement }
  | { ok: false; error: string };

export type WithdrawalAcknowledgement = {
  reference: string;
  orderRef: string;
  submittedAt: string;
  statement: string;
  refundableCents: number;
  refundDueAt: string;
  legalBasis: string;
  retainedForReturn: boolean;
  excludedLines: { name: string; reason: string }[];
};

const sequence = (): string =>
  mutateDb((db) => {
    const key = `withdrawal:${new Date().getFullYear()}`;
    db.invoiceSequences[key] = (db.invoiceSequences[key] ?? 0) + 1;
    return `RET-${new Date().getFullYear()}-${String(db.invoiceSequences[key]).padStart(4, "0")}`;
  });

export async function submitWithdrawal(input: SubmitInput): Promise<SubmitResult> {
  const preview = previewWithdrawal(input.order);
  if (!preview.open) {
    return { ok: false, error: preview.closedReason ?? "La rétractation n'est pas ouverte pour cette commande." };
  }
  if (input.lineIds.length === 0) return { ok: false, error: "Sélectionnez au moins un article éligible." };
  if (input.statement.trim().length < 10) {
    return { ok: false, error: "Indiquez en une phrase votre décision de vous rétracter." };
  }

  const eligible = new Set(preview.lines.filter((line) => line.eligible).map((line) => line.lineId));
  const chosen = input.lineIds.filter((id) => eligible.has(id));
  if (chosen.length === 0) return { ok: false, error: "Aucun des articles sélectionnés n'ouvre droit à rétractation." };

  const refundable = preview.lines.filter((line) => chosen.includes(line.lineId)).reduce((sum, line) => sum + line.amountCents, 0);
  const excluded = preview.lines.filter((line) => !line.eligible);
  const now = new Date();
  const reference = sequence();
  const config = getMarketConfig();

  const request: WithdrawalRequest = {
    id: randomUUID(),
    reference,
    orderRef: input.order.reference,
    lineIds: chosen,
    customerId: input.customerId ?? null,
    email: normalizeEmail(input.email),
    name: input.name,
    statement: input.statement.trim(),
    submittedAt: now.toISOString(),
    acknowledgedAt: now.toISOString(),
    status: "acknowledged",
    refundDueAt: preview.refundDueAt,
    amountCents: refundable,
    withheldUntilReturn: input.goodsReturned === false,
    source: input.source,
  };

  mutateDb((db) => {
    db.withdrawals.push(request);
    db.audit.push({
      id: randomUUID(),
      at: now.toISOString(),
      actor: input.customerId ? `customer:${input.customerId}` : "guest",
      action: "withdrawal.submitted",
      entity: input.order.reference,
      detail: `${reference} — ${chosen.length} ligne(s), ${(refundable / 100).toFixed(2)} €`,
    });
  });

  const acknowledgement: WithdrawalAcknowledgement = {
    reference,
    orderRef: input.order.reference,
    submittedAt: now.toISOString(),
    statement: request.statement,
    refundableCents: refundable,
    refundDueAt: preview.refundDueAt,
    legalBasis: config.legal["R1.withdrawal.function"].reference,
    retainedForReturn: request.withheldUntilReturn,
    excludedLines: excluded.map((line) => ({ name: line.name, reason: line.reason ?? "" })),
  };

  /* Accusé sur support durable : catégorie obligatoire, donc insensible aux
   * préférences et à l'opposition marketing. */
  await enqueueAndDeliver({
    customer: input.customerId ? { id: input.customerId, email: input.email } : null,
    email: input.email,
    category: "withdrawal_acknowledgement",
    orderRef: input.order.reference,
    subject: `Votre rétractation est enregistrée — ${reference}`,
    body:
      `Bonjour ${input.name},\n\nNous accusons réception de votre rétractation sur la commande ${input.order.reference} ` +
      `le ${now.toISOString()} (UTC).\n\nDéclaration reçue : « ${request.statement} »\n\n` +
      `Montant à rembourser : ${(refundable / 100).toFixed(2)} €. Remboursement dû au plus tard le ` +
      `${new Date(preview.refundDueAt).toLocaleDateString("fr-FR")}, port inclus.\n\n` +
      `Articles non éligibles :\n${excluded.map((line) => `· ${line.name} — ${line.reason}`).join("\n") || "aucun"}\n\n` +
      `Cette demande ne nécessite aucun compte client : conservez cet accusé, il fait foi.`,
  });

  return { ok: true, reference, acknowledgement };
}

export const withdrawalsFor = (email: string) =>
  readDb()
    .withdrawals.filter((request) => request.email === normalizeEmail(email))
    .sort((a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime());

export const withdrawalByReference = (reference: string): WithdrawalRequest | null =>
  readDb().withdrawals.find((request) => request.reference === reference) ?? null;

export const withdrawalForOrder = (orderRef: string): WithdrawalRequest | null =>
  readDb().withdrawals.find((request) => request.orderRef === orderRef) ?? null;
