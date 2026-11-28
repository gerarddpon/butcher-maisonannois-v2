/**
 * F-07 · Vie privée — synthèse d'un dossier client.
 * ────────────────────────────────────────────────────────────────────────────
 * Ce module expose trois choses à l'écran « Vie privée » : ce que nous détenons
 * (quantifié), ce que nous en faisons (par finalité), et les demandes en cours.
 *
 * Le fichier exportable, lui, est produit par une route dédiée
 * (`GET /account/privacy/export`) : un lien de téléchargement est plus simple à
 * utiliser qu'un bouton qui déclenche un téléchargement en JavaScript, et il
 * fonctionne sans script.
 */

import { readDb } from "@/portal/data/store";
import type { PortalCustomer } from "@/portal/data/store";
import { portalRepositories } from "@/portal/repositories/factory";
import { assessErasure, dataRequestsFor, type ErasureAssessment } from "./account";
import { ordersForEmail } from "./orders";
import { claimsFor } from "./claims";
import { withdrawalsFor } from "./withdrawals";
import { invoicesForOrders } from "./documents";
import { registerExportRequest } from "./export";

export type PrivacyOverview = {
  orders: number;
  invoices: number;
  claims: number;
  withdrawals: number;
  addresses: number;
  consents: number;
  /** Date du dernier choix de consentement, pour le bandeau de la référence 10. */
  lastConsentUpdate: string | null;
  sessions: number;
  notifications: number;
  requests: ReturnType<typeof dataRequestsFor>;
  erasure: ErasureAssessment;
  retention: { label: string; detail: string }[];
};

export async function privacyOverview(customer: PortalCustomer): Promise<PrivacyOverview> {
  const db = readDb();
  const orders = await ordersForEmail(customer.email);
  const [consents, notifications] = await Promise.all([
    portalRepositories().consents.listForCustomer(customer.id),
    portalRepositories().notificationOutbox.listForCustomer(customer.id),
  ]);
  return {
    orders: orders.length,
    invoices: invoicesForOrders(orders.map((order) => order.reference)).length,
    claims: claimsFor(customer.email).length,
    withdrawals: withdrawalsFor(customer.email).length,
    addresses: db.addresses.filter((address) => address.customerId === customer.id).length,
    consents: consents.length,
    lastConsentUpdate:
      consents
        .map((consent) => consent.grantedAt ?? consent.withdrawnAt)
        .filter((value): value is string => Boolean(value))
        .sort()
        .at(-1) ?? null,
    sessions: db.sessions.filter((session) => session.customerId === customer.id && !session.revokedAt).length,
    notifications: notifications.length,
    requests: dataRequestsFor(customer.id),
    erasure: await assessErasure(customer),
    retention: [
      { label: "Commandes et lignes", detail: "3 ans après le dernier contact, 10 ans pour les pièces comptables." },
      { label: "Factures", detail: "10 ans à compter de la clôture de l'exercice (art. L. 123-22 C. com., 286-I-3° CGI)." },
      { label: "Consentements", detail: "3 ans après le retrait, à titre de preuve (art. 7(1) RGPD)." },
      { label: "Journaux de connexion", detail: "6 mois, adresses IP pseudonymisées par hachage salé." },
      { label: "Panier et session", detail: "Détruits à la fermeture du navigateur, 30 jours au plus pour le panier." },
    ],
  };
}

/** Enregistre la demande d'export ; le fichier est servi par la route dédiée. */
export function requestExport(customer: PortalCustomer): { ok: true } | { ok: false; error: string } {
  registerExportRequest(customer.id);
  return { ok: true };
}
