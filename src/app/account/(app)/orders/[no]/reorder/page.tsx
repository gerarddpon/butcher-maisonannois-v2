import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireCustomer } from "@/portal/auth/guard";
import { ordersForCustomer } from "@/portal/services/orders";
import { basketPayload, buildReorderPlan } from "@/portal/services/reorder";
import { Block, Callout, DataList, DataRow, LegalNote, Money, PortalLink, PortalPage, StatusPill, plural } from "@/portal/ui/kit";
import { BasketBridge } from "@/portal/ui/basket-bridge";
import { getMarketConfig } from "@/portal/config/market";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ no: string }> }): Promise<Metadata> {
  const { no } = await params;
  return { title: `Recommander la commande ${no}` };
}

const percent = (value: number): string => `${value > 0 ? "+" : ""}${value.toFixed(1).replace(".", ",")} %`;

export default async function ReorderPage({ params }: { params: Promise<{ no: string }> }) {
  const { no } = await params;
  const customer = await requireCustomer(`/account/orders/${no}/reorder`);
  const order = (await ordersForCustomer(customer.email)).find((candidate) => candidate.reference.toUpperCase() === no.toUpperCase());
  if (!order) notFound();

  const config = getMarketConfig();
  const plan = buildReorderPlan(order, config);
  const payload = basketPayload(plan);

  return (
    <PortalPage
      eyebrow={`Commande ${order.reference}`}
      title="Recommander les mêmes articles"
      lead={
        <>
          Les articles sont repris à l'identique, mais <strong className="font-semibold text-ardoise-900">les prix sont ceux
          d'aujourd'hui</strong> : le panier relit le catalogue au moment de l'ajout, jamais la commande passée. Rien n'est ajouté
          sans votre geste.
        </>
      }
      actions={
        <PortalLink href={`/account/orders/${order.reference}`} variant="quiet">
          Revenir à la commande
        </PortalLink>
      }
    >
      <div className="space-y-6">
        {plan.warnings.map((warning) => (
          <Callout key={warning} tone="warning" title="À vérifier avant de commander">
            <p>{warning}</p>
          </Callout>
        ))}

        <Block title="Ce qui change par rapport à votre commande" description="Comparaison ligne à ligne, prix payé la dernière fois et prix actuel.">
          <ul className="divide-y divide-lin-200">
            {plan.lines.map((line) => (
              <li key={line.slug} className="py-3.5 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <p className="text-body font-semibold text-ardoise-900">{line.name}</p>
                  <p className="tabular-nums text-body text-ardoise-900">
                    <Money cents={line.currentCents} />
                    {line.available && line.deltaCents !== 0 ? (
                      <span className={`ml-2 text-small ${line.deltaCents > 0 ? "text-bordeaux-800" : "text-sauge-700"}`}>
                        {line.deltaCents > 0 ? "▲" : "▼"} {percent(line.deltaPercent)} vs commande
                      </span>
                    ) : null}
                  </p>
                </div>
                <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-small text-ardoise-600">
                  <span>
                    {line.grams ? `${(line.grams / 1000).toFixed(3).replace(".", ",")} kg · ` : ""}
                    {line.quantity} × prix courant
                  </span>
                  <span aria-hidden="true" className="text-ardoise-300">·</span>
                  <span>Payé la dernière fois : {(line.previousCents / 100).toFixed(2).replace(".", ",")} €</span>
                  <span aria-hidden="true" className="text-ardoise-300">·</span>
                  <span>{line.categoryLabel}</span>
                  {line.priorPriceCents !== null ? (
                    <>
                      <span aria-hidden="true" className="text-ardoise-300">·</span>
                      <span>
                        Prix le plus bas des {config.priceReduction.referenceWindowDays} derniers jours :{" "}
                        {(line.priorPriceCents / 100).toFixed(2).replace(".", ",")} €
                      </span>
                    </>
                  ) : null}
                </p>
                {!line.available ? (
                  <p className="mt-1.5">
                    <StatusPill label={line.availabilityNote ?? "Indisponible"} tone="slate" />
                  </p>
                ) : null}
              </li>
            ))}
          </ul>

          <div className="mt-5">
            <DataList dense>
              <DataRow label="Total de la commande d'origine" value={<Money cents={plan.previousTotalCents} />} />
              <DataRow
                label="Total au catalogue actuel"
                value={<Money cents={plan.currentTotalCents} className="font-semibold text-ardoise-900" />}
                hint={plan.unavailableCount > 0 ? `Hors ${plural(plan.unavailableCount, "article")} indisponible${plan.unavailableCount > 1 ? "s" : ""}` : undefined}
              />
              <DataRow
                label="Écart"
                value={
                  <span className={plan.deltaCents > 0 ? "text-bordeaux-800" : plan.deltaCents < 0 ? "text-sauge-700" : ""}>
                    {plan.deltaCents > 0 ? "+" : ""}
                    <Money cents={plan.deltaCents} />
                  </span>
                }
                hint="Les arrhes et le mode de réception sont recalculés dans le panier."
              />
            </DataList>
          </div>

          <div className="mt-5">
            <BasketBridge
              lines={payload}
              label={payload.length > 0 ? "Reprendre ces articles dans le panier" : "Aucun article disponible"}
              size="lg"
              note="Aucun prix de la commande d'origine ne sera transmis au panier : le tunnel repart du catalogue."
            />
          </div>
        </Block>

        <Block title="Prix affichés : ce que nous n'affichons pas" description="La règle des trente jours ne s'applique pas aux denrées périssables.">
          <p className="text-small leading-relaxed text-ardoise-700">{plan.priorPriceNote}</p>
          <div className="mt-3">
            <LegalNote spec="F-15 · R10">
              Une annonce de réduction de prix doit se référer au prix le plus bas pratiqué pendant les trente jours précédant
              l'opération (art. L. 112-1-1 C. conso., directive Omnibus). Sur une viande fraîche, le prix suit l'arrivage : aucune
              comparaison ne serait loyale, et le portail n'en fabrique pas.
            </LegalNote>
          </div>
        </Block>

        <Callout tone="info" title="La remise et le calcul des arrhes restent dans la vitrine">
          <p>
            Le portail prépare la liste, la boutique applique les règles commerciales : remise éventuelle, arrhes calculées selon
            la règle en vigueur (plafond de {config.deposit.maxDepositPercent}&nbsp;% du panier), seuil de livraison offerte. Un seul
            moteur décide du montant, et c&apos;est celui qui encaisse.
          </p>
        </Callout>
      </div>
    </PortalPage>
  );
}
