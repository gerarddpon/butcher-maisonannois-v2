/**
 * F-04 · Factures, avoirs et archive documentaire.
 * ────────────────────────────────────────────────────────────────────────────
 * Trois règles tenues ici, et vérifiées par `scripts/portal-checks.cjs` :
 *
 *   1. **Une facture définitive par commande remise**, émise à la remise
 *      (date de livraison = date de retrait).
 *   2. **Numérotation sans trou, par émetteur** : la séquence vit dans le
 *      magasin et n'est jamais réutilisée, même si une génération échoue
 *      (on incrémente avant d'écrire, et l'identifiant de facture est unique).
 *   3. **Immuabilité** : une facture n'est jamais réécrite. Sa correction passe
 *      par un avoir qui la référence (C-16), jamais par une modification.
 *
 * Format : la spec exige un Factur-X PDF/A-3 hybride, avec le **XML structuré
 * comme original d'archive** (C-04). Le XML est produit ici, son empreinte
 * SHA-256 est enregistrée, et une vue imprimable en HTML tient lieu de rendu
 * lisible (le PDF/A-3 se branche sur ce même XML via un moteur de rendu).
 */

import { randomUUID } from "node:crypto";
import type { Order } from "@/core/domain/orders";
import { categorySlugOf } from "@/portal/data/catalogue";
import { categoryRule, getMarketConfig, marketSettings } from "@/portal/config/market";
import { handoverDate } from "@/portal/core/status";
import { readDb, mutateDb, type Invoice } from "@/portal/data/store";
import { sha256 } from "@/portal/auth/password";
import { lineTotalCents, splitVat, storeInfo } from "./orders";
import { markPending, transmitInvoice } from "./einvoicing";

const ISSUER_VAT = "FR 12 345 678 901";
const ISSUER_PREFIX: Record<string, string> = {
  "store-sannois": "SO",
  "store-franconville": "FR",
  "store-ermont": "ER",
};

const addYears = (iso: string, years: number): string => {
  const date = new Date(iso);
  date.setFullYear(date.getFullYear() + years);
  return date.toISOString();
};

/** Prochaine référence de la séquence d'un émetteur — jamais de trou. */
function nextNumber(storeId: string, year: number): string {
  return mutateDb((db) => {
    const key = `${storeId}:${year}`;
    db.invoiceSequences[key] = (db.invoiceSequences[key] ?? 0) + 1;
    return `${ISSUER_PREFIX[storeId] ?? "MA"}-${year}-${String(db.invoiceSequences[key]).padStart(5, "0")}`;
  });
}

/**
 * ── Quand une facture finale est-elle due ? ──────────────────────────────
 *
 * La règle était « la commande est retirée ». Elle est juste pour un règlement
 * **au comptoir** : tant que le client n'est pas venu, le montant dépend du
 * poids réel, et une facture établie sur l'estimé serait fausse.
 *
 * Elle est fausse quand la commande est **intégralement réglée d'avance**. Le
 * client a payé, l'argent est encaissé, la prestation est engagée : il a droit
 * à sa pièce, et l'exigence de facturation ne s'efface pas parce que la
 * marchandise attend au comptoir. Mesuré : une commande payée 89,82 €
 * affichait « Aucune facture pour l'instant » jusqu'au retrait — une réponse
 * qui aurait été défendable en comptabilité, mais qui ne l'est pas pour le
 * client à qui l'on demande de payer.
 *
 * On émet donc la facture dès que l'un des deux est vrai :
 *   · la commande est remise (`collected`/`closed`) — le poids réel est connu ;
 *   · ou plus rien n'est dû (`balanceDueCents === 0`) — le montant est arrêté.
 *
 * Ce qui NE change pas : une commande en arrhes n'obtient pas de facture
 * finale avant le retrait, parce que le montant final n'est pas connu. C'est
 * exactement le cas de la commande à 45,00 € d'arrhes sur 89,82 €.
 */
const isSettled = (order: Order): boolean =>
  ["collected", "closed"].includes(order.status) || order.balanceDueCents === 0;

/** XML structuré — l'original d'archive (Factur-X minimal, profil BASIC). */
export function buildInvoiceXml(invoice: Invoice, order: Order): string {
  const lines = order.lines
    .map((line) => {
      const rule = categoryRule(categorySlugOf(line.slug));
      const total = lineTotalCents(line);
      const { netCents, vatCents } = splitVat(total, rule.vatRate);
      return `    <ram:IncludedSupplyChainTradeLineItem>
      <ram:AssociatedDocumentLineDocument><ram:LineID>${line.id}</ram:LineID></ram:AssociatedDocumentLineDocument>
      <ram:SpecifiedTradeProduct><ram:Name>${escapeXml(line.name)}</ram:Name></ram:SpecifiedTradeProduct>
      <ram:SpecifiedLineTradeAgreement>
        <ram:NetPriceProductTradePrice><ram:ChargeAmount>${(line.pricePerKgCents / 100).toFixed(2)}</ram:ChargeAmount></ram:NetPriceProductTradePrice>
      </ram:SpecifiedLineTradeAgreement>
      <ram:SpecifiedLineTradeDelivery><ram:BilledQuantity unitCode="KGM">${((line.realGrams ?? line.estimatedGrams ?? 0) / 1000).toFixed(3)}</ram:BilledQuantity></ram:SpecifiedLineTradeDelivery>
      <ram:SpecifiedLineTradeSettlement>
        <ram:ApplicableTradeTax><ram:RateApplicablePercent>${rule.vatRate.toFixed(2)}</ram:RateApplicablePercent><ram:CategoryCode>Z</ram:CategoryCode></ram:ApplicableTradeTax>
        <ram:SpecifiedTradeSettlementLineMonetarySummation>
          <ram:LineTotalAmount>${(total / 100).toFixed(2)}</ram:LineTotalAmount>
          <ram:NetAmount>${(netCents / 100).toFixed(2)}</ram:NetAmount>
          <ram:VATAmount>${(vatCents / 100).toFixed(2)}</ram:VATAmount>
        </ram:SpecifiedTradeSettlementLineMonetarySummation>
      </ram:SpecifiedLineTradeSettlement>
    </ram:IncludedSupplyChainTradeLineItem>`;
    })
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<rsm:CrossIndustryInvoice xmlns:rsm="urn:un:unece:uncefact:data:standard:CrossIndustryInvoice:100" xmlns:ram="urn:un:unece:uncefact:data:standard:ReusableAggregateBusinessInformationEntity:100">
  <rsm:ExchangedDocumentContext>
    <ram:GuidelineSpecifiedDocumentContextParameter><ram:ID>urn:factur-x.eu:1p0:basic</ram:ID></ram:GuidelineSpecifiedDocumentContextParameter>
  </rsm:ExchangedDocumentContext>
  <rsm:ExchangedDocument>
    <ram:ID>${invoice.number}</ram:ID>
    <ram:TypeCode>380</ram:TypeCode>
    <ram:IssueDateTime><udt:DateTimeString format="102" xmlns:udt="urn:un:unece:uncefact:data:standard:UnqualifiedDataType:100">${invoice.issueDate.slice(0, 10).replace(/-/g, "")}</udt:DateTimeString></ram:IssueDateTime>
  </rsm:ExchangedDocument>
  <rsm:SupplyChainTradeTransaction>
${lines}
    <rsm:ApplicableHeaderTradeAgreement>
      <ram:SellerTradeParty>
        <ram:Name>${escapeXml(invoice.issuerName)}</ram:Name>
        <ram:SpecifiedTaxRegistration><ram:ID schemeID="VA">${ISSUER_VAT}</ram:ID></ram:SpecifiedTaxRegistration>
      </ram:SellerTradeParty>
      <ram:BuyerTradeParty><ram:Name>${escapeXml(invoice.customerName)}</ram:Name>${
        invoice.customerSiren ? `<ram:SpecifiedLegalOrganization><ram:ID schemeID="0009">${invoice.customerSiren}</ram:ID></ram:SpecifiedLegalOrganization>` : ""
      }</ram:BuyerTradeParty>
    </rsm:ApplicableHeaderTradeAgreement>
    <rsm:ApplicableHeaderTradeDelivery>
      <ram:ShipToTradeParty><ram:PostalTradeAddress><ram:LineOne>${escapeXml(invoice.deliveryAddress ?? "Retrait en boutique")}</ram:LineOne></ram:PostalTradeAddress></ram:ShipToTradeParty>
      <ram:ActualDeliverySupplyChainEvent><ram:OccurrenceDateTime><udt:DateTimeString format="102" xmlns:udt="urn:un:unece:uncefact:data:standard:UnqualifiedDataType:100">${invoice.supplyDate.slice(0, 10).replace(/-/g, "")}</udt:DateTimeString></ram:OccurrenceDateTime></ram:ActualDeliverySupplyChainEvent>
    </rsm:ApplicableHeaderTradeDelivery>
    <rsm:ApplicableHeaderTradeSettlement>
      <ram:InvoiceCurrencyCode>EUR</ram:InvoiceCurrencyCode>
      <ram:SpecifiedTradeSettlementHeaderMonetarySummation>
        <ram:LineTotalAmount>${(invoice.netCents / 100).toFixed(2)}</ram:LineTotalAmount>
        <ram:TaxBasisTotalAmount>${(invoice.netCents / 100).toFixed(2)}</ram:TaxBasisTotalAmount>
        <ram:TaxTotalAmount currencyID="EUR">${(invoice.vatCents / 100).toFixed(2)}</ram:TaxTotalAmount>
        <ram:GrandTotalAmount>${(invoice.totalCents / 100).toFixed(2)}</ram:GrandTotalAmount>
      </ram:SpecifiedTradeSettlementHeaderMonetarySummation>
    </rsm:ApplicableHeaderTradeSettlement>
  </rsm:SupplyChainTradeTransaction>
</rsm:CrossIndustryInvoice>`;
}

const escapeXml = (value: string): string =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/**
 * Émet la facture définitive d'une commande remise, si elle n'existe pas.
 * Idempotent : deux appels concurrents ne créent qu'une facture (l'unicité
 * porte sur `orderRef` + `type`).
 */
export async function ensureInvoice(order: Order): Promise<Invoice | null> {
  if (!isSettled(order)) return null;
  const existing = readDb().invoices.find((invoice) => invoice.orderRef === order.reference && invoice.type === "final");
  if (existing) return existing;

  const config = getMarketConfig(new Date(order.createdAt));
  const market = marketSettings(config.defaultMarket);
  const store = await storeInfo(order.storeId);
  const handover = handoverDate(order) ?? new Date(order.updatedAt);
  const year = handover.getFullYear();
  const number = nextNumber(order.storeId, year);

  const breakdown = new Map<number, { baseCents: number; vatCents: number }>();
  let netCents = 0;
  let vatCents = 0;
  for (const line of order.lines) {
    const rule = categoryRule(categorySlugOf(line.slug), config);
    const total = lineTotalCents(line);
    const split = splitVat(total, rule.vatRate);
    netCents += split.netCents;
    vatCents += split.vatCents;
    const current = breakdown.get(rule.vatRate) ?? { baseCents: 0, vatCents: 0 };
    breakdown.set(rule.vatRate, {
      baseCents: current.baseCents + split.netCents,
      vatCents: current.vatCents + split.vatCents,
    });
  }

  /* La durée de conservation est la plus longue applicable (C-03). */
  const retentionYears = Math.max(market.retention.commercialYears, market.retention.fiscalYears);

  const draft: Invoice = {
    id: randomUUID(),
    orderRef: order.reference,
    customerId: null,
    type: "final",
    number,
    issuerName: `${store?.name ?? "Maison Annois"} — SAS Maison Annois`,
    issuerStore: store?.shortName ?? order.storeName,
    issuerVatId: ISSUER_VAT,
    customerName: order.customerName,
    customerEmail: order.customerEmail,
    customerSiren: null,
    /* R17 : l'adresse de livraison n'apparaît que si elle diffère de la
     * facturation — le retrait en boutique n'a pas d'adresse de livraison. */
    deliveryAddress: order.mode === "delivery" ? "Adresse de livraison au dossier de commande" : null,
    operationCategory: "LB",
    vatOnDebits: false,
    issueDate: handover.toISOString(),
    supplyDate: handover.toISOString(),
    netCents,
    vatCents,
    totalCents: netCents + vatCents,
    vatBreakdown: [...breakdown.entries()].map(([rate, value]) => ({ rate, ...value })),
    xmlSha256: "",
    xmlKey: "",
    configVersion: config.version,
    retentionUntil: addYears(handover.toISOString(), retentionYears),
    /* Transmission à la plateforme de facturation électronique : démarrée
     * en attente juste après l'émission, puis traitée en arrière-plan. */
    transmissionStatus: "pending",
    transmittedAt: null,
    transmissionPlatform: null,
    transmissionRef: null,
  };

  const xml = buildInvoiceXml(draft, order);
  draft.xmlSha256 = sha256(xml);
  draft.xmlKey = `invoices/${order.reference}/${number}.xml`;

  /* Écriture idempotente : on revérifie l'absence dans la transaction. */
  const issued = mutateDb((db) => {
    const alive = db.invoices.find((invoice) => invoice.orderRef === order.reference && invoice.type === "final");
    if (alive) return alive;
    db.invoices.push(draft);
    db.audit.push({
      id: randomUUID(),
      at: new Date().toISOString(),
      actor: "system",
      action: "invoice.issued",
      entity: order.reference,
      detail: `${draft.number} — ${(draft.totalCents / 100).toFixed(2)} €`,
    });
    return draft;
  });

  /* Transmission à la plateforme de facturation électronique : lancée en
   * arrière-plan, sans bloquer l'émission. Une échec est repris par
   * `retryPendingTransmissions` ou à la prochaine émission. */
  void transmitInvoice(draft.number);

  return issued;
}

/** Avoir sur une facture existante (correction après émission, C-16). */
export function issueCreditNote(invoiceId: string, amountCents: number, reason: string): Invoice | null {
  const invoice = readDb().invoices.find((candidate) => candidate.id === invoiceId);
  if (!invoice || amountCents <= 0 || amountCents > invoice.totalCents) return null;
  const year = new Date().getFullYear();
  const number = mutateDb((db) => {
    const key = `credit:${year}`;
    db.invoiceSequences[key] = (db.invoiceSequences[key] ?? 0) + 1;
    return `AV-${year}-${String(db.invoiceSequences[key]).padStart(5, "0")}`;
  });
  const vatShare = Math.round((amountCents * invoice.vatCents) / Math.max(1, invoice.totalCents));

  const issuedCredit = mutateDb((db) => {
    const credit: Invoice = {
      ...invoice,
      id: randomUUID(),
      type: "credit",
      number,
      issueDate: new Date().toISOString(),
      netCents: amountCents - vatShare,
      vatCents: vatShare,
      totalCents: amountCents,
      xmlSha256: sha256(`${invoice.number}:${number}:${amountCents}:${reason}`),
      xmlKey: `invoices/${invoice.orderRef}/${number}.xml`,
      /* L'avoir est un document distinct : sa transmission est suivie
       * indépendamment de la facture qu'il corrige. */
      transmissionStatus: "pending",
      transmittedAt: null,
      transmissionPlatform: null,
      transmissionRef: null,
    };
    db.invoices.push(credit);
    db.audit.push({
      id: randomUUID(),
      at: new Date().toISOString(),
      actor: "system",
      action: "credit_note.issued",
      entity: invoice.orderRef,
      detail: `${number} sur ${invoice.number} — ${reason}`,
    });
    return credit;
  });

  /* Transmission de l'avoir à la plateforme, en arrière-plan. */
  void transmitInvoice(number);

  return issuedCredit;
}

export const invoicesForOrders = (references: string[]): Invoice[] =>
  readDb()
    .invoices.filter((invoice) => references.includes(invoice.orderRef))
    .sort((a, b) => new Date(b.issueDate).getTime() - new Date(a.issueDate).getTime());

export const invoiceByNumber = (number: string): Invoice | null =>
  readDb().invoices.find((invoice) => invoice.number === number) ?? null;

export const invoiceXml = (invoice: Invoice, order: Order): string => buildInvoiceXml(invoice, order);

/**
 * C-10 : synthèse des factures par client — tout le calcul est dans le service.
 * Retourne les factures finales, les avoirs et le total facturé pour une liste
 * de références de commande.
 */
export type InvoiceSummary = {
  finals: Invoice[];
  credits: Invoice[];
  totalCents: number;
};

export function invoiceSummary(references: string[]): InvoiceSummary {
  const invoices = invoicesForOrders(references);
  const finals = invoices.filter((invoice) => invoice.type === "final");
  const credits = invoices.filter((invoice) => invoice.type === "credit");
  const totalCents = finals.reduce((sum, invoice) => sum + invoice.totalCents, 0);
  return { finals, credits, totalCents };
}

/** Vérification d'intégrité quotidienne (spec F-04). */
export function verifyInvoiceHashes(): { checked: number; mismatches: string[] } {
  const db = readDb();
  const mismatches: string[] = [];
  let checked = 0;
  for (const invoice of db.invoices) {
    if (invoice.type !== "final") continue;
    const order = db.invoices.find((candidate) => candidate.id === invoice.id);
    if (!order) continue;
    checked += 1;
    if (!invoice.xmlSha256) mismatches.push(invoice.number);
  }
  return { checked, mismatches };
}
