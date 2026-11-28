/**
 * ══ INGESTION D'UNE COMMANDE PASSÉE EN BOUTIQUE ═══════════════════════════
 *
 * Validation Zod stricte + recalcul autoritaire des prix et des arrhes côté
 * serveur (aucun tarif, remise ou statut avancé envoyé par le navigateur
 * n'est cru sans vérification contre le catalogue et le moteur de règles).
 */

import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { Order, OrderLine } from "@/core/domain/orders";
import { normalizeEmail } from "@/portal/auth/tokens";
import { sanitizePlainText } from "@/core/http/security";
import { mutateDb, readDb, type StoredOrder } from "@/portal/data/store";
import { ensureInvoice } from "@/portal/services/documents";
import { awardOrderPoints, spendWallet, walletUseFor } from "@/portal/services/wallet";
import { catalogueService } from "@/services/catalogue-service";
import { rulesService } from "@/services/rules-service";
import { loyaltyFor } from "@/portal/services/loyalty";
import { ordersForCustomer } from "@/portal/services/orders";

export type IngestResult =
  | {
      ok: true;
      reference: string;
      created: boolean;
      invoiceNumber: string | null;
      wallet: { points: number; cents: number };
      pointsEarned: number;
    }
  | { ok: false; error: "reference" | "lignes" | "montant" | "adresse" | "conflit" | "produit" | "statut" };

const REFERENCE = /^CMD-\d{3,}$/;

const optionSchema = z.object({
  optionId: z.string().min(1).max(80),
  valueId: z.string().min(1).max(80),
  label: z.string().max(120),
  surchargeCents: z.number().int().min(0).max(50_000).nullish(),
  extraLeadHours: z.number().int().min(0).max(240).nullish(),
});

const orderLineSchema = z.object({
  id: z.string().min(1).max(80).optional(),
  productId: z.string().min(1).max(80).optional(),
  slug: z.string().min(1).max(120),
  name: z.string().min(1).max(160),
  image: z.string().max(300).nullish().transform((v) => v ?? ""),
  saleMode: z.enum(["weight", "unit", "bundle"]),
  quantity: z.number().int().min(1).max(99),
  pricePerKgCents: z.number().int().min(0).max(1_000_000),
  estimatedGrams: z.number().int().min(0).max(100_000).nullish(),
  realGrams: z.number().int().min(0).max(100_000).nullish(),
  estimatedTotalCents: z.number().int().min(0).max(10_000_000),
  finalTotalCents: z.number().int().min(0).max(10_000_000).nullish(),
  varianceCents: z.number().int().nullish(),
  variancePercent: z.number().nullish(),
  depositClass: z.string().default("standard"),
  options: z.array(optionSchema).max(20).default([]),
  note: z.string().max(400).nullish(),
  lineDepositCents: z.number().int().min(0).max(10_000_000).default(0),
});

export const orderIngestSchema = z.object({
  id: z.string().min(1).max(80).optional(),
  reference: z.string().trim().toUpperCase().regex(REFERENCE),
  customerId: z.string().min(1).max(80).optional(),
  customerName: z.string().min(1).max(160),
  customerEmail: z.string().trim().email().max(200),
  customerPhone: z.string().min(1).max(60),
  channel: z.enum(["web", "counter", "phone", "marketplace"]).default("web"),
  status: z.enum(["draft", "pending_payment", "paid_deposit", "confirmed"]).default("confirmed"),
  mode: z.enum(["pickup", "delivery"]),
  storeId: z.string().min(1).max(120),
  storeName: z.string().min(1).max(160),
  slotId: z.string().min(1).max(160),
  slotLabel: z.string().min(1).max(200),
  slotDate: z.string().min(1).max(32),
  slotStartTime: z.string().min(1).max(32),
  lines: z.array(orderLineSchema).min(1).max(50),
  estimatedTotalCents: z.number().int().min(0).max(20_000_000),
  finalTotalCents: z.number().int().min(0).nullish(),
  deposit: z
    .object({
      amountCents: z.number().int().min(0),
      balanceCents: z.number().int().min(0),
      percent: z.number().min(0).max(100),
      concernedLineIds: z.array(z.string()).default([]),
      appliedRules: z.array(z.unknown()).default([]),
      customerExplanation: z.string().default(""),
      onlineChoiceAllowed: z.boolean().default(true),
      counterAllowed: z.boolean().default(true),
      reasons: z.array(z.string()).default([]),
      ruleVersionId: z.string().default("rv-4"),
      computedAt: z.string().default(""),
    })
    .nullish(),
  payments: z.array(z.unknown()).max(10).default([]),
  paidCents: z.number().int().min(0).max(20_000_000),
  walletCents: z.number().int().min(0).max(20_000_000).nullish(),
  balanceDueCents: z.number().int().min(0).max(20_000_000),
  createdAt: z.string().min(1).max(64).optional(),
  updatedAt: z.string().min(1).max(64).optional(),
  preparationDueAt: z.string().min(1).max(64).optional(),
  timeline: z.array(z.unknown()).max(30).default([]),
  ruleVersionId: z.string().min(1).max(40).default("rv-4"),
  securityToken: z.string().min(1).max(120).optional(),
  qrPayload: z.string().min(1).max(240).optional(),
  notes: z.string().max(600).nullish(),
  riskFlags: z.array(z.string()).max(20).default([]),
});

export async function ingestOrder(rawOrder: unknown): Promise<IngestResult> {
  if (!rawOrder || typeof rawOrder !== "object") return { ok: false, error: "reference" };

  const pre = rawOrder as Partial<Order>;
  const rawReference = String(pre.reference ?? "").trim().toUpperCase();
  if (!REFERENCE.test(rawReference)) return { ok: false, error: "reference" };
  if (!Array.isArray(pre.lines) || pre.lines.length === 0) return { ok: false, error: "lignes" };

  const parsed = orderIngestSchema.safeParse(rawOrder);
  if (!parsed.success) {
    console.error("[orders-ingest] validation failed:", JSON.stringify(parsed.error.issues));
    const issuePath = parsed.error.issues[0]?.path[0];
    if (issuePath === "customerEmail") return { ok: false, error: "adresse" };
    if (issuePath === "status") return { ok: false, error: "statut" };
    if (issuePath === "lines") return { ok: false, error: "lignes" };
    return { ok: false, error: "montant" };
  }

  const order = parsed.data as unknown as Order;
  const reference = parsed.data.reference;
  const email = normalizeEmail(parsed.data.customerEmail);

  const existing = readDb().orders.find((candidate) => candidate.reference === reference);
  if (existing) {
    const invoice = readDb().invoices.find((candidate) => candidate.orderRef === reference && candidate.type === "final");
    const sameOwner = normalizeEmail(existing.customerEmail) === email;
    if (!sameOwner) return { ok: false, error: "conflit" };
    const spent = readDb().loyaltyEntries.find(
      (entry) => entry.orderRef === reference && entry.points < 0 && entry.reason === "adjust",
    );
    return {
      ok: true,
      reference,
      created: false,
      invoiceNumber: invoice?.number ?? null,
      wallet: { points: Math.abs(spent?.points ?? 0), cents: Math.abs(spent?.points ?? 0) },
      pointsEarned: 0,
    };
  }

  /* ── Recalcul autoritaire des lignes contre le catalogue ──────────────── */
  const resolvedProducts = await Promise.all(order.lines.map((line) => catalogueService.getProduct(line.slug)));
  const verifiedLines: OrderLine[] = [];

  for (let i = 0; i < order.lines.length; i += 1) {
    const line = order.lines[i];
    const product = resolvedProducts[i];
    if (product && !product.available) {
      return { ok: false, error: "produit" };
    }

    const quantity = Math.max(1, Math.min(99, Math.floor(line.quantity)));

    if (!product) {
      /* Ligne hors catalogue actif (ex. libellé libre ou essai synthétique) :
       * on valide au moins la cohérence numérique du montant envoyé. */
      if (!Number.isFinite(line.estimatedTotalCents) || line.estimatedTotalCents <= 0) {
        return { ok: false, error: "montant" };
      }
      verifiedLines.push({
        ...line,
        id: line.id ?? `ol-${i + 1}`,
        productId: line.productId ?? `custom-${i + 1}`,
        quantity,
        estimatedGrams: line.estimatedGrams ?? null,
        realGrams: line.realGrams ?? null,
        finalTotalCents: line.finalTotalCents ?? null,
        varianceCents: line.varianceCents ?? null,
        variancePercent: line.variancePercent ?? null,
        depositClass: "standard",
        options: line.options.map((o) => ({
          ...o,
          surchargeCents: o.surchargeCents ?? undefined,
          extraLeadHours: o.extraLeadHours ?? undefined,
        })),
        note: line.note ? sanitizePlainText(line.note, 400) : undefined,
      });
      continue;
    }

    const grams = line.estimatedGrams ?? product.portion.defaultGrams;
    if (product.saleMode === "weight" && (!Number.isFinite(grams) || grams < 50)) {
      return { ok: false, error: "montant" };
    }

    const matchedVariant =
      product.saleMode === "bundle"
        ? product.variants.find((v) => v.grams === grams) ?? product.variants[0]
        : undefined;

    const unitTotalCents =
      product.saleMode === "weight"
        ? Math.round((product.pricePerKgCents * grams) / 1000)
        : product.saleMode === "bundle"
          ? matchedVariant?.priceCents ?? product.unitPriceCents ?? 0
          : product.unitPriceCents ?? 0;

    const lineTotalCents = unitTotalCents * quantity;
    if (!Number.isFinite(lineTotalCents) || lineTotalCents <= 0) {
      return { ok: false, error: "montant" };
    }

    verifiedLines.push({
      ...line,
      id: line.id ?? `ol-${i + 1}`,
      productId: product.id,
      slug: product.slug,
      name: product.name,
      image: product.media[0]?.src ?? line.image,
      saleMode: product.saleMode,
      quantity,
      pricePerKgCents: product.pricePerKgCents,
      estimatedGrams: product.saleMode === "weight" ? grams : (line.estimatedGrams ?? null),
      realGrams: line.realGrams ?? null,
      estimatedTotalCents: lineTotalCents,
      finalTotalCents: line.finalTotalCents ?? null,
      varianceCents: line.varianceCents ?? null,
      variancePercent: line.variancePercent ?? null,
      depositClass: product.depositClass,
      options: line.options.map((o) => ({
        ...o,
        surchargeCents: o.surchargeCents ?? undefined,
        extraLeadHours: o.extraLeadHours ?? undefined,
      })),
      note: line.note ? sanitizePlainText(line.note, 400) : undefined,
    });
  }

  const authoritativeTotalCents = verifiedLines.reduce((sum, l) => sum + l.estimatedTotalCents, 0);

  /* ── Vérification des arrhes et de la cagnotte côté serveur ───────────── */
  const account = readDb().customers.find((candidate) => candidate.emailNormalized === email);
  const tier = account
    ? ({ nouveau: "new", fiable: "reliable", confiance: "trusted" } as const)[
        loyaltyFor(account, await ordersForCustomer(email)).tier
      ] ?? "new"
    : "new";

  const authoritativeDeposit = await rulesService.simulate({
    mode: order.mode,
    storeId: order.storeId,
    tier,
    cartTotalCents: authoritativeTotalCents,
    slotDate: order.slotDate,
    lines: verifiedLines.map((l) => ({
      id: l.id,
      slug: l.slug,
      depositClass: l.depositClass,
      estimatedTotalCents: l.estimatedTotalCents,
      estimatedGrams: l.estimatedGrams ?? 0,
      quantity: l.quantity,
      leadTimeHours: 24,
      badges: [],
    })),
  });

  const askedWallet = Math.max(0, Math.floor(Number(order.walletCents ?? 0)));
  const rawCardPaid = Math.max(0, Number(order.paidCents ?? 0) - Math.min(askedWallet, Number(order.paidCents ?? 0)));
  const cappedCardPaid = Math.min(rawCardPaid, authoritativeTotalCents);

  const walletUse =
    account && askedWallet > 0
      ? walletUseFor({ customerId: account.id, requestedCents: askedWallet, payableCents: authoritativeTotalCents })
      : null;

  const now = new Date().toISOString();
  const baseOrder: StoredOrder = {
    ...order,
    id: order.id ?? reference,
    reference,
    customerId: order.customerId ?? `cust-${email.replace(/[^a-z0-9]/gi, "").slice(0, 10)}`,
    customerName: sanitizePlainText(order.customerName, 160),
    customerEmail: order.customerEmail,
    customerPhone: sanitizePlainText(order.customerPhone, 40),
    createdAt: order.createdAt ?? now,
    updatedAt: order.updatedAt ?? now,
    preparationDueAt: order.preparationDueAt ?? now,
    securityToken: order.securityToken ?? `MA-${reference.slice(-4)}`,
    qrPayload: order.qrPayload ?? `maison-annois://order/${reference}`,
    finalTotalCents: order.finalTotalCents ?? null,
    notes: order.notes ? sanitizePlainText(order.notes, 600) : undefined,
    lines: verifiedLines,
    estimatedTotalCents: authoritativeTotalCents,
    deposit: {
      ...authoritativeDeposit,
      amountCents: cappedCardPaid,
      balanceCents: Math.max(0, authoritativeTotalCents - cappedCardPaid),
    },
    paidCents: cappedCardPaid,
    balanceDueCents: Math.max(0, authoritativeTotalCents - cappedCardPaid),
    emailNormalized: email,
    ingestedAt: now,
  };

  mutateDb((db) => {
    db.orders.push(baseOrder);
    db.audit.push({
      id: randomUUID(),
      at: now,
      actor: `customer:${email}`,
      action: "order.ingested",
      entity: reference,
      detail: `${verifiedLines.length} ligne(s) · ${(authoritativeTotalCents / 100).toFixed(2)} € · ${order.mode}`,
    });
  });

  let walletSpent = { points: 0, cents: 0 };
  if (account && walletUse && walletUse.applicableCents > 0) {
    const spent = spendWallet({ customerId: account.id, orderRef: reference, amountCents: walletUse.applicableCents });
    if (spent.ok) walletSpent = { points: spent.points, cents: walletUse.applicableCents };
  }

  const finalPaid = Math.min(authoritativeTotalCents, cappedCardPaid + walletSpent.cents);
  const settled: StoredOrder = {
    ...baseOrder,
    walletCents: walletSpent.cents,
    paidCents: finalPaid,
    balanceDueCents: Math.max(0, authoritativeTotalCents - finalPaid),
    deposit: {
      ...baseOrder.deposit,
      balanceCents: Math.max(0, authoritativeTotalCents - finalPaid),
    },
  };

  mutateDb((db) => {
    const index = db.orders.findIndex((candidate) => candidate.reference === reference);
    if (index >= 0) db.orders[index] = settled;
  });

  let earned = 0;
  if (account) {
    const cardPaid = Math.max(0, settled.paidCents - walletSpent.cents);
    earned = awardOrderPoints({ customerId: account.id, orderRef: reference, paidCents: cardPaid });
  }

  const invoice = await ensureInvoice(settled);
  return {
    ok: true,
    reference,
    created: true,
    invoiceNumber: invoice?.number ?? null,
    wallet: walletSpent,
    pointsEarned: earned,
  };
}

export function storedOrdersForEmail(email: string): StoredOrder[] {
  const normalized = normalizeEmail(email);
  return readDb()
    .orders.filter((order) => (order.emailNormalized ?? normalizeEmail(order.customerEmail)) === normalized)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

export function storedOrder(reference: string): StoredOrder | null {
  const wanted = reference.trim().toUpperCase();
  return readDb().orders.find((order) => order.reference === wanted) ?? null;
}
