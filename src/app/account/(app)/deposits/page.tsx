import type { Metadata } from "next";
import Link from "next/link";
import { requireCustomer } from "@/portal/auth/guard";
import { ordersForCustomer } from "@/portal/services/orders";
import { cancellationOutcome, depositLedger, depositsSummary, pfandPolicy } from "@/portal/services/deposits";
import { getMarketConfig, marketSettings } from "@/portal/config/market";
import { StatusTable } from "@/portal/ui/pieces";
import { Block, Callout, DataList, DataRow, EmptyState, LegalNote, Money, PortalLink, PortalPage, shortDate, plural } from "@/portal/ui/kit";
import { Feedback } from "@/portal/ui/feedback";
import { PortalStatus } from "@/portal/ui/portal-status";

export const metadata: Metadata = { title: "Arrhes et consignes" };
export const dynamic = "force-dynamic";

/* KIND_LABEL retiré : la première colonne affiche désormais `line.label`,
 * rédigé par la règle (« Arrhes versées à la commande », « Solde à régler au
 * retrait »). Doubler la nature sous un autre mot n'apportait rien et la
 * colonne « Précision » ne contenait jamais que « arrhes ». */

export default async function DepositsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams;
  const customer = await requireCustomer("/account/deposits");
  const orders = await ordersForCustomer(customer.email);
  const ledger = depositLedger(orders);
  const summary = depositsSummary(orders);
  const pfand = pfandPolicy();
  const config = getMarketConfig();
  const market = marketSettings(config.defaultMarket);

  const liveOrder = orders.find((order) => !["collected", "closed", "cancelled", "no_show"].includes(order.status));
  const outcomes = liveOrder
    ? [
        { who: "Vous annulez", result: cancellationOutcome(liveOrder, "customer") },
        { who: "La boutique annule", result: cancellationOutcome(liveOrder, "business") },
      ]
    : [];

  return (
    <PortalPage
      title="Ce que vous avez versé, et ce qu'il advient"
      lead={
        <>
          Le versement d'avance n'est pas une avance comme les autres : sa nature juridique décide de ce qui se passe en cas de
          renoncement. Voici la règle appliquée à vos commandes, et son montant.
        </>
      }
    >
      <div className="space-y-6">
        <Feedback erreur={params.erreur} ok={params.ok} />

        <div className="grid gap-4 sm:grid-cols-3">
          <Block title="Versé" tone="key">
            <p data-typography-role="metric" className="font-sans tabular-nums text-h2 text-ardoise-900">
              <Money cents={summary.paidCents} />
            </p>
          </Block>
          {/* « Dû » et « Rendu » se lisaient comme un solde de compte courant.
            * Il s'agit de deux choses différentes : ce qu'il reste à régler au
            * retrait, et ce que la maison vous a déjà reversé. */}
          <Block title="À régler au retrait">
            <p data-typography-role="metric" className="font-sans tabular-nums text-h2 text-ardoise-900">
              <Money cents={summary.dueCents} />
            </p>
            <p className="text-small text-ardoise-600">Sur {plural(summary.openOrders, "commande")} en cours</p>
          </Block>
          <Block title="Déjà reversé">
            <p data-typography-role="metric" className="font-sans tabular-nums text-h2 text-ardoise-900">
              <Money cents={summary.refundedCents} />
            </p>
            <p className="text-small text-ardoise-600">Arrhes et consignes rendues</p>
          </Block>
        </div>

        {/* MÊME RÈGLE QUE PAIEMENTS : une liste d'argent se lit en TABLE.
          * Le solde, la nature et l'échéance s'alignent en colonnes ; chaque
          * ligne renvoie à sa commande. Sur téléphone, StatusTable replie la
          * ligne en fiche — l'information reste entière. */}
        {ledger.length === 0 ? (
          /* STA-01 · « Aucun mouvement d'arrhes » répondait à la question
           * qu'on ne se pose pas : *y a-t-il un mouvement ?* Le client qui
           * arrive ici se demande *qu'est-ce qu'une arrhe, et est-ce que je
           * dois quelque chose ?* L'état vide répond donc à celle-là, et
           * propose le seul geste utile depuis cette page : vérifier les
           * sommes en cours sur les commandes existantes. */
          <EmptyState
            title="Aucune somme avancée pour l'instant"
            description="Une arrhe est la part versée à la commande, déduite du prix au retrait ; une consigne est l'emballage consigné que vous rapportez. Tant que vous n'avez pas commandé, il n'y a ni l'une ni l'autre — et rien à régler."
            action={<PortalLink href="/account/orders">Voir mes commandes</PortalLink>}
          />
        ) : (
          <Block title="Mouvements" description="Arrhes versées, consignes et reversements, de la plus récente à la plus ancienne.">
            <StatusTable
              caption="Mouvements d'arrhes et de consignes"
              columns={[
                { key: "kind", label: "Mouvement" },
                { key: "order", label: "Commande" },
                { key: "due", label: "Date" },
                { key: "status", label: "Statut" },
                { key: "amount", label: "Montant", numeric: true },
              ]}
              rows={ledger.map((line) => ({
                id: line.id,
                cells: {
                  kind: <span className="font-medium">{line.label}</span>,
                  order: (
                    <Link
                      href={`/account/orders/${line.orderRef}`}
                      className="inline-flex min-h-6 items-center underline decoration-laiton-500 underline-offset-2 hover:decoration-bordeaux-700"
                    >
                      {line.orderRef}
                    </Link>
                  ),
                  due: line.dueDate ? shortDate(line.dueDate) : "—",
                  status: (
                    <PortalStatus tone={line.status === "paid" ? "success" : line.status === "due" ? "warning" : line.status === "refunded" ? "info" : "outline"}>
                      {line.status === "paid" ? "Réglé" : line.status === "due" ? "À régler" : line.status === "refunded" ? "Reversé" : "Clos"}
                    </PortalStatus>
                  ),
                  amount: (
                    <span className="font-semibold">
                      <Money cents={line.amountCents} />
                    </span>
                  ),
                },
              }))}
            />
          </Block>
        )}

        {outcomes.length > 0 ? (
          <Block title="Et si la commande n'a pas lieu ?" description={`Règle du marché ${market.label} (${config.version}).`}>
            <div className="grid gap-4 sm:grid-cols-2">
              {outcomes.map((outcome) => (
                <div key={outcome.who} className="rounded-md border border-lin-300 p-4">
                  <p className="text-small font-semibold text-ardoise-900">{outcome.who}</p>
                  <p className="mt-1 text-small leading-relaxed text-ardoise-700">{outcome.result.explanation}</p>
                  <DataList dense>
                    <DataRow label="Vous récupérez" value={<Money cents={outcome.result.refundCents} />} />
                    <DataRow label="Reste à la boutique" value={<Money cents={outcome.result.keepCents} />} />
                  </DataList>
                  <LegalNote reference={outcome.result.legalBasis}>{outcome.result.legalBasis}.</LegalNote>
                </div>
              ))}
            </div>
          </Block>
        ) : null}

        <Block title="Consignes (Pfand)">
          <p className="text-small leading-relaxed text-ardoise-700">
            {pfand.active
              ? "Des contenants consignés figurent sur vos commandes : la consigne vous est rendue au retour du contenant."
              : "Aucun contenant consigné sur vos commandes. Si un jour un emballage était consigné, il apparaîtrait ligne à ligne, remboursable au retour."}
          </p>
          <div className="mt-2">
            <LegalNote>Traitement fiscal — {pfand.taxTreatment}.</LegalNote>
            <LegalNote>{pfand.note}</LegalNote>
          </div>
        </Block>

        <Callout tone="legal" title="Arrhes ou acompte : ce que cela change pour vous">
          <p className="text-body leading-relaxed text-ardoise-900">
            Si vous versez des <strong>arrhes</strong> et que vous annulez, vous perdez ce versement ; si c'est la maison qui annule,
            elle vous le rend <strong>doublé</strong>. Si vous versez un <strong>acompte</strong> et que vous annulez, vous récupérez
            votre argent moins le travail déjà fait.
          </p>
          <p className="mt-2 text-small leading-relaxed text-ardoise-700">
            Pour cette raison, la nature du versement est écrite sur votre confirmation de commande et rappelée ici, commande par
            commande — elle n'est jamais devinée.
          </p>
        </Callout>

        <Callout tone="legal" title="Un mot sur le vocabulaire">
          <p>
            « Arrhes » et « acompte » ne s'emploient pas l'un pour l'autre : les arrhes autorisent le dédit (vous perdez le versement
            si vous renoncez, la boutique le double si elle renonce), l'acompte non. La mention figure sur votre confirmation de
            commande.
          </p>
        </Callout>

        <div>
          <PortalLink href="/account/payments" variant="quiet">
            Voir l'historique des paiements
          </PortalLink>
        </div>
      </div>
    </PortalPage>
  );
}
