/**
 * Export des données personnelles (art. 20 RGPD).
 * Le fichier est produit à la demande, côté serveur, pour le seul client
 * connecté : il n'existe pas d'URL partageable vers un export.
 */
import { requireCustomer } from "@/portal/auth/guard";
import { buildExport, exportSummary } from "@/portal/services/export";
import { registerExportRequest } from "@/portal/services/export";

export const dynamic = "force-dynamic";

export async function GET() {
  const customer = await requireCustomer("/account/privacy");
  const data = await buildExport(customer);
  registerExportRequest(customer.id);

  const payload = {
    ...data,
    humanReadable: exportSummary(data),
  };

  const stamp = new Date().toISOString().slice(0, 10);
  return new Response(JSON.stringify(payload, null, 2), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": `attachment; filename="maison-annois-donnees-${stamp}.json"`,
      "cache-control": "private, no-store",
      "x-robots-tag": "noindex, nofollow",
    },
  });
}
