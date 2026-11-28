import type { Metadata } from "next";
import Link from "next/link";
import { requireCustomer } from "@/portal/auth/guard";
import { paymentsForCustomer } from "@/portal/services/orders";
import { Block, DataList, DataRow, Deadline, LegalNote, Money, PortalLink, PortalPage, StatusPill, shortDate } from "@/portal/ui/kit";
import { StatusTable } from "@/portal/ui/pieces";
import { Feedback } from "@/portal/ui/feedback";
import { PortalStatus } from "@/portal/ui/portal-status";

export const metadata: Metadata = { title: "Paiements" };
export const dynamic = "force-dynamic";

const METHOD_LABEL: Record<string, string> = {
  card: "Carte bancaire",
  apple_pay: "Apple Pay",
  google_pay: "Google Pay",
  cash: "Espèces au comptoir",
  ticket_resto: "Titre-restaurant",
  cheque: "Chèque",
};

const TYPE_LABEL: Record<string, string> = {
  deposit: "Arrhes",
  balance: "Solde",
  full: "Paiement intégral",
  refund: "Remboursement",
  authorisation: "Autorisation bancaire",
};

export default async function PaymentsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams;
  const customer = await requireCustomer("/account/payments");
  const { payments, capturedCents: captured, dueCents: due, authorisations } =
    await paymentsForCustomer(customer.email);

  return (
    <PortalPage
      title="Vos paiements"
      lead={
        <>
          Nous ne conservons <strong>aucune donnée de carte</strong> : le prestataire de paiement détient le moyen, nous ne gardons que
          la référence de la transaction et son montant.
        </>
      }
    >
      <div className="space-y-6">
        <Feedback erreur={params.erreur} ok={params.ok} />

        <div className="grid gap-4 sm:grid-cols-3">
          <Block title="Encaissé" tone="key">
            <p data-typography-role="metric" className="font-sans tabular-nums text-h2 text-ardoise-900">
              <Money cents={captured} />
            </p>
            <p className="text-small text-ardoise-600">Net de remboursements</p>
          </Block>
          <Block title="Reste à payer">
            <p data-typography-role="metric" className="font-sans tabular-nums text-h2 text-ardoise-900">
              <Money cents={due} />
            </p>
            <p className="text-small text-ardoise-600">Soldes des commandes en cours</p>
          </Block>
          <Block title="Autorisations">
            <p data-typography-role="metric" className="font-sans tabular-nums text-h2 text-ardoise-900">{authorisations.length}</p>
            <p className="text-small text-ardoise-600">Empreintes bancaires en attente</p>
          </Block>
        </div>

        {authorisations.length > 0 ? (
          <Block title="Autorisations en cours" description="Une empreinte bancaire est levée à la remise, ou libérée si la commande n'a pas lieu.">
            <DataList dense>
              {authorisations.map((payment) => (
                <DataRow
                  key={payment.id}
                  label={
                    <>
                      Commande {payment.orderRef} · {TYPE_LABEL[payment.type] ?? payment.type}
                      {payment.authorizationExpiresAt ? (
                        <span className="mt-1 block">
                          <Deadline at={payment.authorizationExpiresAt} label="Expire le" tone="warning" />
                        </span>
                      ) : null}
                    </>
                  }
                  value={<Money cents={payment.amountCents} />}
                />
              ))}
            </DataList>
          </Block>
        ) : null}

        <section aria-label="Historique des paiements" className="space-y-2.5">
          {payments.length === 0 ? (
            <p className="text-small text-ardoise-600">Aucun paiement enregistré.</p>
          ) : (
            /* ══ UNE TABLE, COMME LA RÉFÉRENCE ════════════════════════════
             * L'historique était une pile de cartes où chaque paiement
             * répétait son gabarit. La référence en fait une table : on lit
             * la colonne des montants verticalement, on compare les dates
             * d'un balayage, on repère un statut sans lire la ligne.
             *
             * `StatusTable` replie la même information en fiches sur
             * téléphone — aucune colonne n'est perdue, elle est empilée. */
            <Block title="Historique" description="Du plus récent au plus ancien. Chaque ligne renvoie à sa commande.">
              <StatusTable
                caption="Historique des paiements"
                columns={[
                  { key: "type", label: "Type" },
                  { key: "order", label: "Commande" },
                  { key: "method", label: "Moyen" },
                  { key: "date", label: "Date" },
                  { key: "status", label: "Statut" },
                  { key: "amount", label: "Montant", numeric: true },
                ]}
                rows={payments.map((payment) => ({
                    id: payment.id,
                    cells: {
                      type: <span className="font-medium">{TYPE_LABEL[payment.type] ?? payment.type}</span>,
                      order: (
                        <Link
                          href={`/account/orders/${payment.orderRef}`}
                          className="inline-flex min-h-6 items-center underline decoration-laiton-500 underline-offset-2 hover:decoration-bordeaux-700"
                        >
                          {payment.orderRef}
                        </Link>
                      ),
                      method: METHOD_LABEL[payment.method] ?? payment.method,
                      date: shortDate(payment.createdAt),
                      status: (
                        <PortalStatus tone={payment.status === "captured" ? "success" : payment.status === "refunded" ? "info" : payment.status === "failed" ? "danger" : "outline"}>
                          {payment.status === "captured" ? "Encaissé" : payment.status === "authorized" ? "Autorisé" : payment.status === "refunded" ? "Remboursé" : payment.status === "requires_action" ? "À confirmer" : "Échoué"}
                        </PortalStatus>
                      ),
                      amount: (
                        <span className="font-semibold">
                          <Money cents={payment.amountCents} />
                          {payment.refundedCents > 0 ? (
                            <span className="block text-caption font-normal text-ardoise-600">
                              dont remboursé <Money cents={payment.refundedCents} />
                            </span>
                          ) : null}
                        </span>
                      ),
                    },
                  }))}
              />
            </Block>
          )}
        </section>

        <Block title="Moyens de paiement enregistrés">
          <p className="text-small leading-relaxed text-ardoise-700">
            Aucun moyen de paiement n'est enregistré dans votre compte. Pour payer, vous ressaisissez vos informations chez le
            prestataire : c'est plus sûr, et cela vous laisse la main.
          </p>
          <div className="mt-3">
            <PortalLink href="/account/orders" variant="quiet">
              Voir les soldes à régler
            </PortalLink>
          </div>
        </Block>

        <LegalNote spec="R14 / R12">
          Les paiements en ligne sont soumis à l'authentification forte du client (DSP2). La TVA sur les arrhes est exigible à
          l'encaissement (CGI art. 269 2-a), ce qui explique qu'elle figure sur la facture dès le versement.
        </LegalNote>
      </div>
    </PortalPage>
  );
}
