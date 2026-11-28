/**
 * Téléchargement du XML structuré — l'original d'archive (C-04).
 * La facture est vérifiée appartenir au client connecté : le numéro de facture
 * n'est pas un droit d'accès.
 */
import { requireCustomer } from "@/portal/auth/guard";
import { buildInvoiceXml, invoiceByNumber } from "@/portal/services/documents";
import { findOrder } from "@/portal/services/orders";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ number: string }> }) {
  const { number } = await params;
  const customer = await requireCustomer(`/account/documents/${number}`);

  // Un téléchargement est toujours en lecture seule : seule une facture
  // déjà émise, identifiée par son numéro, peut être téléchargée ici.
  const invoice = invoiceByNumber(number);
  if (!invoice || invoice.customerEmail.toLowerCase() !== customer.emailNormalized) {
    return new Response("Facture introuvable", { status: 404 });
  }

  const order = await findOrder(invoice.orderRef);
  if (!order) return new Response("Commande introuvable", { status: 404 });

  const xml = buildInvoiceXml(invoice, order);
  return new Response(xml, {
    headers: {
      "content-type": "application/xml; charset=utf-8",
      "content-disposition": `attachment; filename="${invoice.number}.xml"`,
      "cache-control": "private, no-store",
      "x-robots-tag": "noindex, nofollow",
    },
  });
}
