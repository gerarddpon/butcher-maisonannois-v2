import type { Metadata } from "next";
import Link from "next/link";
import { requireCustomer } from "@/portal/auth/guard";
import { ordersForCustomer, buildOrderView } from "@/portal/services/orders";
import { recallsForOrder } from "@/portal/services/recalls";
import { Block, Callout, DataList, DataRow, LegalNote, PortalLink, PortalPage, longDate, shortDate } from "@/portal/ui/kit";
import { Feedback } from "@/portal/ui/feedback";
import { PortalStatus } from "@/portal/ui/portal-status";

export const metadata: Metadata = { title: "Sécurité produit" };
export const dynamic = "force-dynamic";

export default async function SafetyPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams;
  const customer = await requireCustomer("/account/safety");
  const orders = await ordersForCustomer(customer.email);
  const hits = orders.flatMap((order) => recallsForOrder(order).map((hit) => ({ ...hit, order })));

  return (
    <PortalPage
      /* Pas de surtitre « Sécurité produit » : la page s'appelle « Avis de
       * rappel » et son contenu le dit déjà. Le surtitre surlignait une
       * catégorie que le titre portait mieux. */
      title="Avis de rappel"
      lead={
        <>
          Un rappel ne dépend pas de vos préférences : nous vous l'envoyons par e-mail et par SMS, même si vous avez refusé les
          offres commerciales. Il est aussi visible sans compte, avec le numéro de commande.
        </>
      }
    >
      <div className="space-y-6">
        <Feedback erreur={params.erreur} ok={params.ok} />

        {hits.length === 0 ? (
          <Block title="Aucun rappel ne concerne vos commandes" description="Nous vérifions chaque jour les avis publiés sur rappel.conso et les alertes de nos fournisseurs.">
            <p className="text-small leading-relaxed text-ardoise-700">
              Si un lot vous concernait, il apparaîtrait ici, avec le motif, la conduite à tenir et le remboursement associé — sans
              justificatif d'achat à fournir.
            </p>
          </Block>
        ) : (
          hits.map((hit) => (
            <section key={`${hit.recall.id}-${hit.order.reference}`} className="zone-accent p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="overline">Avis de sécurité</p>
                  <h2 className="mt-1 text-h3 text-ardoise-900">{hit.recall.productName}</h2>
                  <p className="text-small text-ardoise-700">
                    Lot {hit.recall.lotCode} · publié le {shortDate(hit.recall.publishedAt)}
                  </p>
                </div>
                <PortalStatus tone={hit.recall.severity === "critical" ? "danger" : "warning"}>
                  {hit.recall.severity === "critical" ? "Rappel critique" : "Rappel"}
                </PortalStatus>
              </div>
              <p className="mt-3 text-body leading-relaxed text-ardoise-800">{hit.recall.reason}</p>
              <DataList dense>
                <DataRow label="Conduite à tenir" value="Ne pas consommer, ne pas cuire, rapporter en boutique" />
                <DataRow label="Remboursement" value="Immédiat, sans justificatif d'achat" />
                <DataRow label="Commande concernée" value={<Link href={`/account/orders/${hit.order.reference}`} className="underline underline-offset-2">{hit.order.reference}</Link>} />
                <DataRow label="Référence rappel.conso" value={hit.recall.rappelConsoRef} />
                <DataRow label="Autorité informée le" value={longDate(hit.recall.authorityNotifiedAt)} />
              </DataList>
              <div className="mt-3">
                <LegalNote spec="R21" reference="art. R. 423-3 C. conso.">
                  L'avis est envoyé à tous les clients identifiés, sans condition d'opt-in, et conservé au dossier de la commande.
                </LegalNote>
              </div>
            </section>
          ))
        )}

        <Callout tone="legal" title="Ce qui se passe côté boutique">
          <p>
            Un rappel est décidé par la boutique ou par l'autorité, jamais par le portail. Le portail affiche, acquitte et conserve :
            il ne qualifie pas un incident à votre place.
          </p>
        </Callout>

        <div>
          <PortalLink href="/account/orders" variant="quiet">
            Voir mes commandes et leurs lots
          </PortalLink>
        </div>
      </div>
    </PortalPage>
  );
}
