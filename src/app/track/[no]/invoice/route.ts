/**
 * Document d'une commande, sans compte (G2).
 * L'accès est vérifié par le jeton de commande ou la session de membre — le
 * numéro de facture ne suffit jamais à lui seul.
 */
import { orderAccess } from "@/portal/auth/order-access";
import { buildInvoiceXml, ensureInvoice } from "@/portal/services/documents";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ no: string }> }) {
  const { no } = await params;
  const access = await orderAccess(no);
  if (access.level === "none" || access.level === "status") {
    return new Response("Accès non vérifié : demandez un code depuis la page de suivi.", { status: 403 });
  }

  const invoice = await ensureInvoice(access.order);
  if (!invoice) return new Response("La facture est émise à la remise de la commande.", { status: 404 });

  return new Response(buildInvoiceXml(invoice, access.order), {
    headers: {
      "content-type": "application/xml; charset=utf-8",
      "content-disposition": `attachment; filename="${invoice.number}.xml"`,
      "cache-control": "private, no-store",
      "x-robots-tag": "noindex, nofollow",
    },
  });
}
