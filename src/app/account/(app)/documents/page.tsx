import type { Metadata } from "next";
import { requireCustomer } from "@/portal/auth/guard";
import { ensureInvoice, invoiceSummary } from "@/portal/services/documents";
import { ordersForCustomer } from "@/portal/services/orders";
import { Block, DataList, DataRow, LegalNote, Money, PortalLink, PortalPage, shortDate } from "@/portal/ui/kit";
import { StatusTable } from "@/portal/ui/pieces";
import { Feedback } from "@/portal/ui/feedback";
import { PortalStatus } from "@/portal/ui/portal-status";

export const metadata: Metadata = { title: "Factures" };
export const dynamic = "force-dynamic";

export default async function DocumentsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams;
  const customer = await requireCustomer("/account/documents");
  const orders = await ordersForCustomer(customer.email);

  /* Émission paresseuse selon la règle du service : à la remise ou dès que
   * le solde est intégralement réglé. L'appel est idempotent. */
  for (const order of orders) await ensureInvoice(order);

  const { finals, credits, totalCents: total } = invoiceSummary(
    orders.map((order) => order.reference),
  );

  return (
    <PortalPage
      title="Vos factures"
      lead={
        <>
          Chaque facture est émise à la remise ou dès que la commande est intégralement réglée, numérotée sans trou et conservée
          dix ans. Le fichier structuré (XML) est l'original d'archive : il reste vérifiable même si la mise en page change.
        </>
      }
    >
      <div className="space-y-6">
        <Feedback erreur={params.erreur} ok={params.ok} />

        <Block title="Synthèse" tone="key">
          <DataList dense>
            <DataRow label="Factures disponibles" value={finals.length} />
            <DataRow label="Total facturé" value={<Money cents={total} className="font-semibold text-ardoise-900" />} />
            <DataRow label="Avoirs" value={credits.length} />
          </DataList>
        </Block>

        {finals.length === 0 ? (
          <Block title="Aucune facture pour l'instant" description="La facture est émise à la remise de la commande ou dès son règlement intégral.">
            <PortalLink href="/account/orders">Voir mes commandes</PortalLink>
          </Block>
        ) : (
          /* ══ LA TABLE DES DOCUMENTS ══════════════════════════════════
           * La référence range les factures en table : numéro, commande,
           * émission, boutique, montant. On compare des montants en colonne,
           * on retrouve une date par balayage vertical. Une pile de cartes
           * répétait le même gabarit autant de fois qu'il y avait de
           * documents. */
          <Block title="Archive" description="Du plus récent au plus ancien. Chaque document s'ouvre sur son détail et son XML.">
            <StatusTable
              caption="Vos factures et avoirs"
              columns={[
                { key: "number", label: "Document" },
                { key: "type", label: "Type" },
                { key: "order", label: "Commande" },
                { key: "date", label: "Émission" },
                { key: "store", label: "Boutique" },
                { key: "total", label: "Montant", numeric: true },
              ]}
              rows={finals.map((invoice) => ({
                id: invoice.id,
                cells: {
                  number: (
                    <PortalLink href={`/account/documents/${invoice.number}`} variant="quiet">
                      {invoice.number}
                    </PortalLink>
                  ),
                  type: <PortalStatus tone="outline">{invoice.type === "credit" ? "Avoir" : "Facture"}</PortalStatus>,
                  order: invoice.orderRef,
                  date: shortDate(invoice.issueDate),
                  store: invoice.issuerStore,
                  total: (
                    <span className="font-semibold">
                      <Money cents={invoice.totalCents} />
                    </span>
                  ),
                },
              }))}
            />
          </Block>
        )}

        <LegalNote spec="F-04 / R11">
          Conservation : 10 ans à compter de la clôture de l'exercice (art. L. 123-22 C. com. et 286-I-3° CGI). Une facture erronée
          n'est jamais réécrite : elle est corrigée par un avoir qui la référence.
        </LegalNote>
      </div>
    </PortalPage>
  );
}
