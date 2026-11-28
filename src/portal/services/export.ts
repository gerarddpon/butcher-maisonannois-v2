/**
 * F-07 · Portabilité et export (art. 20 RGPD).
 * ────────────────────────────────────────────────────────────────────────────
 * L'export est **complet et lisible** : un JSON structuré (le format portable,
 * destiné à un autre responsable de traitement) et une synthèse en français
 * (destinée au client, qui a le droit de comprendre ce qu'il reçoit).
 *
 * Deux règles :
 *   · l'export contient ce que nous détenons, y compris ce qui est désagréable
 *     (historique de connexions, réclamations, consentements retirés) ;
 *   · il ne contient **que** les données du demandeur : les commandes sont
 *     filtrées par l'adresse vérifiée, jamais par un identifiant fourni.
 *
 * En démonstration, l'export est produit immédiatement. La spec autorise 24 h ;
 * la demande est malgré tout tracée dans le registre, avec son échéance légale.
 */

import { randomUUID } from "node:crypto";
import type { PortalCustomer } from "@/portal/data/store";
import { mutateDb, readDb } from "@/portal/data/store";
import { buildOrderView, ordersForEmail } from "./orders";
import { invoicesForOrders } from "./documents";
import { claimsFor, CLAIM_STATUS_LABEL } from "./claims";
import { withdrawalsFor } from "./withdrawals";
import { consentHistory } from "./account";
import { preferencesFor } from "./notifications";

export type CustomerExport = {
  meta: {
    generatedAt: string;
    format: string;
    legalBasis: string;
    controller: string;
    contact: string;
    retention: string;
  };
  identity: Record<string, unknown>;
  account: Record<string, unknown>;
  consents: unknown[];
  notificationPreferences: unknown[];
  addresses: unknown[];
  orders: unknown[];
  invoices: unknown[];
  claims: unknown[];
  withdrawals: unknown[];
  dataRequests: unknown[];
  loginHistory: unknown[];
  audit: unknown[];
  notes: { whatIsMissing: string[] };
};

export async function buildExport(customer: PortalCustomer): Promise<CustomerExport> {
  const db = readDb();
  const orders = await ordersForEmail(customer.email);
  const references = orders.map((order) => order.reference);
  const invoices = invoicesForOrders(references);
  const orderRows = await Promise.all(orders.map(async (order) => ({ order, view: await buildOrderView(order) })));
  const sessions = db.sessions
    .filter((session) => session.customerId === customer.id)
    .map((session) => ({
      startedAt: session.createdAt,
      lastSeenAt: session.lastSeenAt,
      revokedAt: session.revokedAt,
      device: session.device,
    }));

  return {
    meta: {
      generatedAt: new Date().toISOString(),
      format: "JSON, schéma documenté dans la politique de confidentialité — v1",
      legalBasis: "Art. 20 RGPD — droit à la portabilité",
      controller: "Maison Annois SAS, 12 rue du Marché, 95110 Sannois",
      contact: "donnees@maison-annois.fr",
      retention:
        "Factures : 10 ans (art. L. 123-22 C. com. et 286-I-3° CGI). Compte : jusqu'à suppression ou 3 ans d'inactivité. Consentements : 3 ans après retrait (preuve).",
    },
    identity: {
      firstName: customer.firstName,
      lastName: customer.lastName,
      email: customer.email,
      phone: customer.phone,
      emailVerifiedAt: customer.emailVerifiedAt,
      accountCreatedAt: customer.createdAt,
      status: customer.status,
    },
    account: {
      locale: customer.locale,
      allergens: customer.allergens,
      allergyNotes: customer.allergyNotes,
      butcheryNotes: customer.butcheryNotes,
      marketingOptIn: customer.marketingOptIn,
      smsOptIn: customer.smsOptIn,
      passwordStored: customer.passwordHash ? "empreinte scrypt, non réversible" : "aucun (compte externe)",
    },
    consents: await consentHistory(customer.id),
    notificationPreferences: await preferencesFor(customer.id),
    addresses: db.addresses.filter((address) => address.customerId === customer.id),
    orders: orderRows.map(({ order, view }) => {
      return {
        reference: order.reference,
        createdAt: order.createdAt,
        status: view.status.label,
        mode: order.mode,
        store: view.store?.name ?? order.storeName,
        slot: { date: order.slotDate, label: order.slotLabel },
        lines: view.lines.map((line) => ({
          name: line.line.name,
          lot: line.lot.lotCode,
          weightGrams: line.line.realGrams ?? line.line.estimatedGrams,
          totalCents: line.line.finalTotalCents ?? line.line.estimatedTotalCents,
          vatRate: line.vatRate,
        })),
        totals: view.totals,
        paidCents: view.paidCents,
        payments: view.payments,
      };
    }),
    invoices: invoices.map((invoice) => ({
      number: invoice.number,
      type: invoice.type,
      issueDate: invoice.issueDate,
      totalCents: invoice.totalCents,
      vatCents: invoice.vatCents,
      orderRef: invoice.orderRef,
      xmlSha256: invoice.xmlSha256,
    })),
    claims: claimsFor(customer.email).map((claim) => ({
      reference: claim.reference,
      orderRef: claim.orderRef,
      status: CLAIM_STATUS_LABEL[claim.status],
      reason: claim.reason,
      message: claim.message,
      createdAt: claim.createdAt,
    })),
    withdrawals: withdrawalsFor(customer.email),
    dataRequests: db.dataRequests.filter((request) => request.customerId === customer.id),
    loginHistory: sessions,
    audit: db.audit.filter((entry) => entry.actor === `customer:${customer.id}`),
    notes: {
      whatIsMissing: [
        "Données de paiement : détenues par le prestataire de paiement (Stripe), jamais par la boutique. Elles s'obtiennent auprès de lui.",
        "Données de transport : communicées au transporteur pour l'exécution de la commande.",
        "Journaux techniques de sécurité : conservés 6 mois, pseudonymisés (adresse IP hachée).",
      ],
    },
  };
}

/** Trace l'export au registre des demandes (art. 30 RGPD) et le clôt. */
export function registerExportRequest(customerId: string): { id: string; generatedAt: string } {
  const now = new Date().toISOString();
  const id = randomUUID();
  return mutateDb((db) => {
    const pending = db.dataRequests.find(
      (request) => request.customerId === customerId && request.type === "export" && request.status !== "completed",
    );
    if (pending) {
      pending.status = "completed";
      pending.completedAt = now;
      return { id: pending.id, generatedAt: now };
    }
    db.dataRequests.push({
      id,
      customerId,
      type: "export",
      status: "completed",
      requestedAt: now,
      dueAt: new Date(Date.now() + 30 * 24 * 3_600_000).toISOString(),
      completedAt: now,
      note: "Export produit à la demande du client (JSON + synthèse).",
    });
    db.audit.push({ id: randomUUID(), at: now, actor: `customer:${customerId}`, action: "data.exported", entity: customerId, detail: "Export JSON" });
    return { id, generatedAt: now };
  });
}

/** Synthèse lisible — destinée au client, pas à une machine. */
export function exportSummary(data: CustomerExport): string {
  const lines: string[] = [];
  lines.push(`Export de données — ${new Date(data.meta.generatedAt).toLocaleString("fr-FR")}`);
  lines.push("");
  lines.push("Ce que nous détenons sur vous");
  lines.push("─────────────────────────────");
  lines.push(`Identité : ${data.identity.firstName} ${data.identity.lastName} — ${data.identity.email}`);
  lines.push(`Compte créé le ${new Date(String(data.identity.accountCreatedAt)).toLocaleDateString("fr-FR")}, adresse confirmée : ${data.identity.emailVerifiedAt ? "oui" : "non"}`);
  if (Array.isArray(data.account.allergens) && (data.account.allergens as string[]).length > 0) {
    lines.push(`Allergènes déclarés : ${(data.account.allergens as string[]).join(", ")}`);
  }
  lines.push("");
  lines.push(`Commandes : ${data.orders.length}`);
  for (const order of data.orders as { reference: string; status: string; totals: { totalCents: number } }[]) {
    lines.push(`  · ${order.reference} — ${order.status} — ${(order.totals.totalCents / 100).toFixed(2)} €`);
  }
  lines.push("");
  lines.push(`Factures : ${data.invoices.length}`);
  lines.push(`Réclamations : ${data.claims.length}`);
  lines.push(`Rétractations : ${data.withdrawals.length}`);
  lines.push(`Connexions enregistrées : ${data.loginHistory.length}`);
  lines.push("");
  lines.push("Ce que nous ne détenons pas");
  lines.push("──────────────────────────");
  for (const item of data.notes.whatIsMissing) lines.push(`  · ${item}`);
  return lines.join("\n");
}
