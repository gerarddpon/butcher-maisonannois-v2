import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireCustomer } from "@/portal/auth/guard";
import { ensureInvoice, invoiceByNumber } from "@/portal/services/documents";
import { findOrder } from "@/portal/services/orders";
import { categoryRule } from "@/portal/config/market";
import { categorySlugOf } from "@/portal/data/catalogue";
import { DataList, DataRow, LegalNote, Money, PortalLink, PortalPage, shortDate } from "@/portal/ui/kit";
import { PortalStatus } from "@/portal/ui/portal-status";
import { transmissionLabel } from "@/portal/services/einvoicing";

export const metadata: Metadata = { title: "Facture", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function InvoicePage({ params }: { params: Promise<{ number: string }> }) {
  const { number } = await params;
  const customer = await requireCustomer(`/account/documents/${number}`);

  let invoice = invoiceByNumber(number);
  if (!invoice) {
    /* La facture peut ne pas encore exister : on la produit si la commande est
     * remise, ce qui rend le lien stable. */
    const order = await findOrder(number);
    // Vérifier le propriétaire avant l'émission, qui modifie le magasin.
    if (order && order.customerEmail.toLowerCase() === customer.emailNormalized) {
      invoice = await ensureInvoice(order);
    }
  }
  if (!invoice) notFound();
  if (invoice.customerEmail.toLowerCase() !== customer.emailNormalized) notFound();

  const order = await findOrder(invoice.orderRef);

  return (
    <PortalPage
      eyebrow={`Facture ${invoice.number}`}
      title={invoice.type === "credit" ? "Avoir" : "Facture"}
      lead={
        <>
          Émise le {shortDate(invoice.issueDate)} par {invoice.issuerName} — {invoice.issuerStore}. Opération{" "}
          {invoice.operationCategory === "LB" ? "livraison de biens" : invoice.operationCategory}
          {invoice.vatOnDebits ? " · TVA sur les débits" : " · TVA exigible à l'encaissement"}.
        </>
      }
      actions={
        <>
          <PortalStatus tone="outline">Conservation 10 ans</PortalStatus>
          <PortalLink href={`/account/documents/${invoice.number}/xml`} variant="quiet">
            Télécharger le XML
          </PortalLink>
        </>
      }
    >
      <div className="space-y-6">
        <div className="card-surface p-5 sm:p-6">
          <div className="grid gap-6 sm:grid-cols-2">
            <div>
              <p className="overline">Émetteur</p>
              <p className="mt-1 text-small leading-relaxed text-ardoise-800">
                {invoice.issuerName}
                <br />
                {invoice.issuerStore}
                <br />
                TVA {invoice.issuerVatId}
              </p>
            </div>
            <div>
              <p className="overline">Client</p>
              <p className="mt-1 text-small leading-relaxed text-ardoise-800">
                {invoice.customerName}
                <br />
                {invoice.customerEmail}
                {invoice.customerSiren ? (
                  <>
                    <br />
                    SIREN {invoice.customerSiren}
                  </>
                ) : null}
                {invoice.deliveryAddress ? (
                  <>
                    <br />
                    {invoice.deliveryAddress}
                  </>
                ) : (
                  <>
                    <br />
                    Retrait en boutique
                  </>
                )}
              </p>
            </div>
          </div>

          {/* ── Transmission à la plateforme de facturation électronique ──
           * Obligation 2026-2027 : la facture doit être transmise à une
           * plateforme de dématérialisation partenaire (PDP) ou à Chorus Pro.
           * Le statut est affiché ici, même quand aucune plateforme n'est
           * encore configurée (GAP-14). */}
          <div className="mt-6 rounded-lg border p-3 sm:p-4">
            <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap sm:gap-4">
              <p className="overline">Transmission électronique</p>
              <PortalStatus
                tone={
                  invoice.transmissionStatus === "sent"
                    ? "success"
                    : invoice.transmissionStatus === "failed"
                    ? "danger"
                    : invoice.transmissionStatus === "pending"
                    ? "warning"
                    : "outline"
                }
              >
                {transmissionLabel(invoice.transmissionStatus)}
              </PortalStatus>
              {invoice.transmissionPlatform && (
                <span className="text-small text-ardoise-600">
                  {invoice.transmissionPlatform}{invoice.transmissionRef ? ` · ${invoice.transmissionRef}` : ""}
                </span>
              )}
              {invoice.transmittedAt && (
                <span className="text-caption text-ardoise-500">{shortDate(invoice.transmittedAt)}</span>
              )}
            </div>
            {invoice.transmissionStatus === "not_required" && (
              <p className="mt-1.5 text-small text-ardoise-600">
                Aucune plateforme de dématérialisation configurée. Définir
                <code className="font-mono text-small">EINVOICING_PLATFORM</code> pour activer la transmission.
              </p>
            )}
            {invoice.transmissionStatus === "failed" && (
              <p className="mt-1.5 text-small text-ardoise-600">
                La tentative a échoué. La reprise est tentée automatiquement à chaque nouvelle émission.
              </p>
            )}
          </div>

          <div
            className="mt-6 overflow-x-auto"
            role="region"
            aria-label={`Lignes de la facture ${invoice.number}`}
            tabIndex={0}
          >
            <table className="w-full min-w-[34rem] border-collapse text-small">
              <caption className="sr-only">Lignes de la facture {invoice.number}</caption>
              <thead>
                <tr className="border-b border-lin-300 text-left text-small font-semibold text-ardoise-600">
                  <th scope="col" className="py-2 pr-3 font-semibold">Article</th>
                  <th scope="col" className="py-2 pr-3 text-right font-semibold">Poids</th>
                  <th scope="col" className="py-2 pr-3 text-right font-semibold">TVA</th>
                  <th scope="col" className="py-2 text-right font-semibold">Montant TTC</th>
                </tr>
              </thead>
              <tbody>
                {(order?.lines ?? []).map((line) => {
                  const rule = categoryRule(categorySlugOf(line.slug));
                  return (
                    <tr key={line.id} className="border-b border-lin-200">
                      <td className="py-2 pr-3 text-ardoise-900">{line.name}</td>
                      <td className="py-2 pr-3 text-right tabular-nums text-ardoise-700">
                        {line.realGrams ? `${(line.realGrams / 1000).toFixed(3).replace(".", ",")} kg` : "—"}
                      </td>
                      <td className="py-2 pr-3 text-right tabular-nums text-ardoise-700">{rule.vatRate.toFixed(1).replace(".", ",")} %</td>
                      <td className="py-2 text-right tabular-nums text-ardoise-900">
                        <Money cents={line.finalTotalCents ?? line.estimatedTotalCents} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="mt-5 grid gap-5 sm:grid-cols-2">
            <div>
              <p className="overline">TVA par taux</p>
              <table className="mt-1 w-full text-small">
                <caption className="sr-only">Récapitulatif de TVA par taux</caption>
                <thead>
                  <tr className="text-small text-ardoise-600">
                    <th scope="col" className="text-left font-semibold">Taux</th>
                    <th scope="col" className="text-right font-semibold">Base HT</th>
                    <th scope="col" className="text-right font-semibold">TVA</th>
                  </tr>
                </thead>
                <tbody>
                  {invoice.vatBreakdown.map((entry) => (
                    <tr key={entry.rate} className="border-t border-lin-200">
                      <td className="py-1 text-ardoise-800">{entry.rate.toFixed(1).replace(".", ",")} %</td>
                      <td className="py-1 text-right tabular-nums text-ardoise-800">
                        <Money cents={entry.baseCents} />
                      </td>
                      <td className="py-1 text-right tabular-nums text-ardoise-800">
                        <Money cents={entry.vatCents} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <DataList dense>
              <DataRow label="Total HT" value={<Money cents={invoice.netCents} />} />
              <DataRow label="TVA" value={<Money cents={invoice.vatCents} />} />
              <DataRow label="Total TTC" value={<Money cents={invoice.totalCents} className="font-semibold text-ardoise-900" />} />
              {/* ── La cagnotte imputée apparaît sur la facture (GAP-12) ──────
                * Le total TTC ne bouge pas : la cagnotte est un moyen de
                * paiement, pas une remise. Mais si elle n'est pas écrite, le
                * client lit « 89,82 € » sous une commande où sa carte n'a été
                * débitée que de 39,82 € et croit à une erreur — ou pire, à un
                * double débit. Deux lignes suffisent : ce qui a été réglé, et
                * par quel moyen. */}
              {order && (order.walletCents ?? 0) > 0 ? (
                <>
                  <DataRow
                    label="Cagnotte imputée"
                    value={<Money cents={order.walletCents ?? 0} className="text-sauge-700" />}
                  />
                  <DataRow
                    label="Réglé par carte"
                    value={<Money cents={Math.max(0, order.paidCents - (order.walletCents ?? 0))} />}
                  />
                </>
              ) : null}
              <DataRow label="Commande" value={invoice.orderRef} />
              <DataRow label="Date de livraison" value={shortDate(invoice.supplyDate)} />
            </DataList>
          </div>
        </div>

        <LegalNote spec="C-04 / R17">
          Empreinte SHA-256 du XML structuré : <code className="break-all font-mono text-small">{invoice.xmlSha256}</code>
          <br />
          Conservation jusqu'au {shortDate(invoice.retentionUntil)}. Version de configuration appliquée : {invoice.configVersion}.
        </LegalNote>
        <LegalNote>
          Aucune donnée de moyen de paiement ne figure sur cette facture : elle n'est pas non plus conservée par la boutique.
        </LegalNote>
      </div>
    </PortalPage>
  );
}
