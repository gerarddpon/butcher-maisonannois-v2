import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { orderAccess } from "@/portal/auth/order-access";
import { previewWithdrawal } from "@/portal/services/withdrawals";
import { submitWithdrawalAction } from "@/portal/actions/support";
import { ActionNote, Block, Callout, DataList, DataRow, LegalNote, Money, PortalLink, PortalPage, longDate, shortDate, plural } from "@/portal/ui/kit";
import { Feedback } from "@/portal/ui/feedback";
import { PortalStatus } from "@/portal/ui/portal-status";
import { Button } from "@/shared/ui/button";
import { FieldShell, Textarea } from "@/shared/ui/field";

export const metadata: Metadata = { title: "Me rétracter" , robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function WithdrawPage({
  params,
  searchParams,
}: {
  params: Promise<{ no: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { no } = await params;
  const query = await searchParams;
  const access = await orderAccess(no);
  if (access.level === "none") redirect("/track?erreur=acces-refuse");
  if (access.level === "status") redirect(`/track/${no}?etape=code`);

  const order = access.order;
  const preview = previewWithdrawal(order);
  const selected = typeof query.lignes === "string" ? query.lignes.split(",").filter(Boolean) : [];
  const confirmed = query.etape === "confirmer" && selected.length > 0;

  if (!preview.open) {
    return (
      <PortalPage eyebrow={`Commande ${order.reference}`} title="Rétractation fermée" lead={preview.closedReason ?? undefined}>
        <div className="space-y-4">
          <Callout tone="legal" title="Le délai est écoulé, pas vos droits">
            <p>
              La garantie légale de conformité de deux ans reste ouverte : si le produit ne correspond pas à ce qui était annoncé,
              vous pouvez demander sa réparation ou son remplacement (art. L. 217-3 et suivants du Code de la consommation).
            </p>
            <PortalLink href={`/account/orders/${order.reference}/claim`}>Signaler un problème</PortalLink>
          </Callout>
          {preview.alreadySubmitted && preview.existingReference ? (
            <p className="text-small text-ardoise-700">
              Une rétractation a été enregistrée sous la référence <strong>{preview.existingReference}</strong>.
            </p>
          ) : null}
        </div>
      </PortalPage>
    );
  }

  const selectedLines = preview.lines.filter((line) => selected.includes(line.lineId) && line.eligible);
  const refundable = selectedLines.reduce((sum, line) => sum + line.amountCents, 0);

  return (
    <PortalPage
      eyebrow={`Commande ${order.reference}`}
      title={confirmed ? "Confirmer la rétractation" : "Me rétracter"}
      lead={
        confirmed
          ? "Dernière étape : ce clic enregistre votre rétractation, avec un accusé horodaté. Il ne peut pas être défait."
          : "Vous n'avez pas à vous justifier. Choisissez les articles concernés, nous calculons le remboursement."
      }
    >
      <div className="space-y-5">
        {!confirmed ? (
          <>
            {/* Formulaire GET : la sélection passe par l'URL (aucune donnée
             *  personnelle), et la deuxième étape est un vrai écran distinct. */}
            <form method="get" className="space-y-5">
              <input type="hidden" name="etape" value="confirmer" />
              <Block title="Articles concernés" description="Le droit de rétractation ne s'applique pas aux denrées périssables.">
                <ul className="space-y-3">
                  {preview.lines.map((line) => (
                    <li key={line.lineId} className="flex items-start gap-3 border-b border-lin-200 pb-3 last:border-0 last:pb-0">
                      <input
                        type="checkbox"
                        id={`ligne-${line.lineId}`}
                        name="lignes"
                        value={line.lineId}
                        disabled={!line.eligible}
                        defaultChecked={selected.includes(line.lineId)}
                        className="mt-1 size-5 shrink-0 rounded border-lin-400 accent-bordeaux-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700"
                      />
                      <label htmlFor={`ligne-${line.lineId}`} className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-baseline justify-between gap-2">
                          <span className="text-body font-medium text-ardoise-900">{line.name}</span>
                          <span className="text-body text-ardoise-900">
                            <Money cents={line.amountCents} />
                          </span>
                        </span>
                        {line.eligible ? (
                          <span className="mt-0.5 block text-small text-sauge-700">Éligible à la rétractation.</span>
                        ) : (
                          <span className="mt-0.5 block text-small leading-relaxed text-ardoise-500">{line.reason}</span>
                        )}
                      </label>
                    </li>
                  ))}
                </ul>
                <div className="mt-4">
                  <DataList dense>
                    <DataRow label="Montant remboursable" value={<Money cents={preview.refundableCents} className="font-semibold text-ardoise-900" />} />
                    <DataRow label="Articles exclus" value={<Money cents={preview.excludedCents} />} hint="Ni remboursés, ni déduits : ils restent votre propriété." />
                  </DataList>
                </div>
              </Block>

              <Block title="Ce à quoi vous vous engagez" description="Les conséquences, dites avant le clic et non après.">
                <ul className="space-y-2 text-small leading-relaxed text-ardoise-700">
                  <li>· Remboursement du montant des articles éligibles, <strong>frais de livraison initiaux inclus</strong>.</li>
                  <li>· Versement au plus tard le <strong>{longDate(preview.refundDueAt)}</strong> (quatorze jours).</li>
                  <li>· Retour des biens à votre charge, dans les quatorze jours suivant la rétractation.</li>
                  <li>· Si le bien n'est pas encore renvoyé, la boutique peut retenir la somme jusqu'à réception ou preuve d'expédition.</li>
                </ul>
                <div className="mt-4">
                  <Button type="submit" variant="secondary">
                    Continuer vers la confirmation
                  </Button>
                </div>
                <div className="mt-3">
                  <LegalNote spec="R1 / R2 / R3" reference="Art. L. 221-18 et suivants C. conso.">
                    Délai de quatorze jours à compter de la remise. Il reste {plural(preview.daysLeft, "jour")}.
                  </LegalNote>
                </div>
              </Block>
            </form>

            <Feedback erreur={typeof query.erreur === "string" ? query.erreur : undefined} />
          </>
        ) : (
          <form action={submitWithdrawalAction} className="space-y-5">
            <input type="hidden" name="reference" value={order.reference} />
            {selectedLines.map((line) => (
              <input key={line.lineId} type="hidden" name="lineIds" value={line.lineId} />
            ))}

            <Block title="Récapitulatif" tone="key">
              <DataList dense>
                <DataRow label="Commande" value={order.reference} />
                <DataRow label="Remise" value={preview.handoverAt ? shortDate(preview.handoverAt) : "—"} />
                <DataRow
                  label="Articles"
                  value={
                    <span className="space-x-1">
                      {selectedLines.map((line) => (
                        <PortalStatus key={line.lineId} tone="outline">
                          {line.name}
                        </PortalStatus>
                      ))}
                    </span>
                  }
                />
                <DataRow label="Montant remboursable" value={<Money cents={refundable} className="font-semibold text-ardoise-900" />} />
                <DataRow label="Remboursement dû" value={longDate(preview.refundDueAt)} />
              </DataList>
            </Block>

            <FieldShell
              id="statement"
              label="Votre déclaration"
              required
              hint="Une phrase suffit. Elle est conservée telle quelle dans l'accusé : c'est votre preuve."
            >
              <Textarea
                id="statement"
                name="statement"
                rows={3}
                required
                minLength={10}
                defaultValue={`Je me rétracte de la commande ${order.reference}.`}
              />
            </FieldShell>

            <div className="flex items-start gap-3">
              <input
                type="checkbox"
                id="goodsReturned"
                name="goodsReturned"
                className="mt-1 size-5 shrink-0 rounded border-lin-400 accent-bordeaux-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700"
              />
              <label htmlFor="goodsReturned" className="text-small leading-relaxed text-ardoise-700">
                J'ai déjà rapporté les articles en boutique. Sinon, laissez décoché : le remboursement sera retenu jusqu'au retour des
                biens (art. 13(3) de la directive 2011/83/UE).
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <Button type="submit" variant="destructive" size="lg">
                Confirmer la rétractation
              </Button>
              <PortalLink href={`/account/orders/${order.reference}/withdraw`} variant="quiet">
                Revenir au choix des articles
              </PortalLink>
            </div>

            <Feedback erreur={typeof query.erreur === "string" ? query.erreur : undefined} />

            <ActionNote
              reason="Aucun compte n'est nécessaire pour se rétracter."
              nextStep="Un accusé horodaté vous est envoyé immédiatement ; il reste consultable dans la commande."
            />
          </form>
        )}
      </div>
    </PortalPage>
  );
}
