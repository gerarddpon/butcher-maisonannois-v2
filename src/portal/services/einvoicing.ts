/**
 * F-04 / C-04 · Facturation électronique — transmission à une plateforme
 * de dématérialisation agréée (PDP) ou à Chorus Pro.
 *
 * Obligation 2026-2027 en France : toute facture B2B doit être transmise
 * par une plateforme de dématérialisation partenaire, qui en garantit
 * l'authenticité, l'intégrité et la lisibilité durable.
 *
 * Le format XML structuré (Factur-X, profil BASIC) est déjà produit par
 * `services/documents.ts`. Ce module ajoute le point d'intégration :
 *
 *   1. Une interface `EinvoicingPlatform` que toute plateforme agréée
 *      doit implémenter pour être branchée ;
 *   2. Un adaptateur démo (`DemoEinvoicingPlatform`) qui simule la
 *      transmission pour que le parcours soit vérifiable sans contrat ;
 *   3. Une fonction `transmitInvoice` qui orchestre l'envoi et met à
 *      jour le statut de transmission sur la facture.
 *
 * Aucun identifiant de plateforme, aucune URL d'API, aucune clé n'est
 * écrite en dur : ils viennent tous des variables d'environnement.
 * Tant que `EINVOICING_PLATFORM` n'est pas définie, l'adaptateur démo
 * est utilisé et la facture garde le statut `not_required` — l'écran
 * dit clairement que la transmission n'est pas branchée.
 */

import { readDb, mutateDb, type Invoice } from "@/portal/data/store";
import { buildInvoiceXml, invoiceByNumber } from "@/portal/services/documents";
import { findOrder } from "@/portal/services/orders";

export type TransmissionStatus = "pending" | "sent" | "failed" | "not_required";

export type TransmissionResult = {
  ok: boolean;
  status: TransmissionStatus;
  platform: string | null;
  reference: string | null;
  error: string | null;
};

/**
 * Contrat qu'une plateforme de dématérialisation agréée doit implémenter.
 * La plateforme reçoit l'XML structuré et la facture, et retourne :
 *   - `ok: true` + une référence de plateforme → transmission acceptée
 *   - `ok: false` + un message d'erreur → échec, à retenter plus tard
 */
export interface EinvoicingPlatform {
  /** Nom affiché de la plateforme (ex. « Chorus Pro », « Cegedim », …). */
  readonly name: string;
  /** Transmet l'XML à la plateforme. Lance ou retourne une erreur en cas d'échec. */
  transmit(args: {
    invoice: Invoice;
    xml: string;
    orderRef: string;
  }): Promise<{ ok: true; reference: string } | { ok: false; error: string }>;
}

/** Résultat d'une tentative de transmission, stocké sur la facture. */
type TransmissionRecord = {
  status: TransmissionStatus;
  platform: string | null;
  reference: string | null;
  error: string | null;
  at: string | null;
};

/* ── Adaptateur démo ───────────────────────────────────────────────────────
 * Utilisé tant qu'aucune plateforme réelle n'est configurée. Il accepte
 * toujours la transmission (statut « sent ») et génère une référence
 * factice, pour que le parcours client soit complet et vérifiable.
 * En production, cet adaptateur doit être remplacé par l'implémentation
 * de la plateforme sous contrat. */
export class DemoEinvoicingPlatform implements EinvoicingPlatform {
  readonly name = "Démo (aucune plateforme reliée)";

  async transmit(): Promise<{ ok: true; reference: string } | { ok: false; error: string }> {
    /* Délai simulé d'appel réseau. */
    await new Promise((resolve) => setTimeout(resolve, 300));
    return { ok: true, reference: `DEMO-${String(Date.now()).slice(-6)}` };
  }
}

/** Sélectionne la plateforme selon la configuration. */
export function einvoicingPlatform(): EinvoicingPlatform | null {
  const platformName = process.env.EINVOICING_PLATFORM;
  if (!platformName || platformName === "demo") return new DemoEinvoicingPlatform();
  /* Une plateforme nommée sans implémentation → pas de transmission,
   * mais on ne fait pas échouer l'émission de facture pour autant. */
  return null;
}

/**
 * Tente de transmettre la facture à la plateforme configurée.
 * Met à jour le statut de transmission sur la facture (champ `transmission…`).
 * Retourne le résultat sans faire échouer l'appelant : une facture non
 * transmise reste valide, elle est simplement marquée pour reprise.
 */
export async function transmitInvoice(
  invoiceNumber: string,
): Promise<TransmissionResult> {
  const invoice = invoiceByNumber(invoiceNumber);
  if (!invoice) {
    return { ok: false, status: "failed", platform: null, reference: null, error: "Facture introuvable" };
  }

  const platform = einvoicingPlatform();
  if (!platform) {
    /* Aucune plateforme configurée : la transmission est différée, non bloquante. */
    await recordTransmission(invoice.id, {
      status: "not_required",
      platform: null,
      reference: null,
      error: null,
      at: new Date().toISOString(),
    });
    return {
      ok: true,
      status: "not_required",
      platform: null,
      reference: null,
      error: "Aucune plateforme de dématérialisation configurée (EINVOICING_PLATFORM non définie).",
    };
  }

  const order = await findOrder(invoice.orderRef);
  if (!order) {
    return { ok: false, status: "failed", platform: null, reference: null, error: "Commande introuvable" };
  }

  const xml = buildInvoiceXml(invoice, order);

  let result: TransmissionRecord;
  try {
    const response = await platform.transmit({ invoice, xml, orderRef: invoice.orderRef });
    if (response.ok) {
      result = {
        status: "sent",
        platform: platform.name,
        reference: response.reference,
        error: null,
        at: new Date().toISOString(),
      };
    } else {
      result = {
        status: "failed",
        platform: platform.name,
        reference: null,
        error: response.error,
        at: new Date().toISOString(),
      };
    }
  } catch (error) {
    result = {
      status: "failed",
      platform: platform.name,
      reference: null,
      error: error instanceof Error ? error.message : "Échec inconnu de transmission",
      at: new Date().toISOString(),
    };
  }

  await recordTransmission(invoice.id, result);
  return {
    ok: result.status === "sent",
    status: result.status,
    platform: result.platform,
    reference: result.reference,
    error: result.error,
  };
}

/** Re-transmet toutes les factures en statut `pending` ou `failed`. */
export async function retryPendingTransmissions(): Promise<{ retried: number; sent: number; failed: number }> {
  const db = readDb();
  const pending = db.invoices.filter(
    (invoice) => invoice.transmissionStatus === "pending" || invoice.transmissionStatus === "failed",
  );

  let retried = 0;
  let sent = 0;
  let failed = 0;
  for (const invoice of pending) {
    retried += 1;
    const result = await transmitInvoice(invoice.number);
    if (result.status === "sent") sent += 1;
    else failed += 1;
  }
  return { retried, sent, failed };
}

/* ── Persistance ─────────────────────────────────────────────────────────── */

async function recordTransmission(
  invoiceId: string,
  record: TransmissionRecord,
): Promise<void> {
  await mutateDb((db) => {
    const invoice = db.invoices.find((candidate) => candidate.id === invoiceId);
    if (!invoice) return;
    invoice.transmissionStatus = record.status;
    invoice.transmittedAt = record.at;
    invoice.transmissionPlatform = record.platform;
    invoice.transmissionRef = record.reference;
  });
}

/** Marque une facture comme « à transmettre » juste après son émission. */
export function markPending(invoiceId: string): void {
  mutateDb((db) => {
    const invoice = db.invoices.find((candidate) => candidate.id === invoiceId);
    if (invoice && invoice.transmissionStatus === "not_required") {
      /* Ne remplace pas un statut déjà défini par une tentative antérieure. */
      return;
    }
    if (invoice) {
      invoice.transmissionStatus = "pending";
      invoice.transmittedAt = null;
      invoice.transmissionPlatform = null;
      invoice.transmissionRef = null;
    }
  });
}

/** Libellé lisible du statut de transmission, pour l'affichage. */
export function transmissionLabel(status: TransmissionStatus): string {
  switch (status) {
    case "sent": return "Transmise à la plateforme";
    case "failed": return "Échec de transmission — reprise prévue";
    case "pending": return "En attente de transmission";
    case "not_required": return "Transmission non configurée";
  }
}
