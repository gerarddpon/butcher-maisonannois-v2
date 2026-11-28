import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { orderAccess } from "@/portal/auth/order-access";
import { claimContext, REASONS, REMEDIES } from "@/portal/services/claims";
import { submitClaimAction } from "@/portal/actions/support";
import { ActionNote, Block, Callout, DataList, DataRow, LegalNote, PortalPage, longDate } from "@/portal/ui/kit";
import { Feedback } from "@/portal/ui/feedback";
import { ClaimWizard } from "@/portal/ui/claim-wizard";
import { productShotOf } from "@/portal/services/orders";

export const metadata: Metadata = { title: "Signaler un problème", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function ClaimPage({
  params,
  searchParams,
}: {
  params: Promise<{ no: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { no } = await params;
  const query = await searchParams;
  const access = await orderAccess(no);
  if (access.level === "none") redirect("/track?erreur=acces-refuse");
  if (access.level === "status") redirect(`/track/${no}?etape=code`);

  const order = access.order;
  const context = claimContext(order);
  const wizardLines = await Promise.all(context.lines.map(async (line) => {
    const source = order.lines.find((candidate) => candidate.id === line.lineId);
    return {
      lineId: line.lineId,
      name: line.name,
      lotCode: line.lotCode,
      amountCents: line.amountCents,
      image: source ? await productShotOf(source.slug, source.image) : null,
      bestBefore: line.bestBefore,
      weightLabel: source
        ? `${(((source.realGrams ?? source.estimatedGrams) ?? 0) / 1000).toLocaleString("fr-FR", {
            maximumFractionDigits: 2,
          })} kg`
        : null,
    };
  }));

  return (
    <PortalPage
      eyebrow={`Commande ${order.reference}`}
      title="Signaler un problème"
      lead="Dites-nous ce qui ne va pas. Nous répondons sous deux jours ouvrés, et la garantie légale de conformité reste ouverte deux ans."
    >
      <div className="space-y-5">
        <Feedback erreur={query.erreur} ok={query.ok} />

        <Callout tone="legal" title="Deux délais, deux usages">
          <ul className="list-disc space-y-1 pl-4">
            <li>
              <strong>Délai qualité</strong> ({context.window.qualityDays} jours pour ce rayon) : défaut de fraîcheur ou de préparation,
              traité immédiatement.{" "}
              {context.window.qualityOpen ? "Ouvert" : `Écou le ${context.window.qualityEndsAt ? longDate(context.window.qualityEndsAt) : ""}.`}
            </li>
            <li>
              <strong>Garantie de conformité</strong> : deux ans à compter de la remise, jusqu'au{" "}
              {longDate(context.window.warrantyEndsAt)}. Elle ne se confond pas avec le délai qualité et n'est jamais raccourcie par nos
              conditions (art. L. 217-12 C. conso.).
            </li>
          </ul>
        </Callout>

        {context.accepted ? (
          <ClaimWizard
            reference={order.reference}
            lines={wizardLines}
            reasons={REASONS}
            remedies={REMEDIES}
            action={submitClaimAction}
          />
        ) : (
          <Block title="Réclamation indisponible">
            <ActionNote reason={context.blockedReason ?? undefined} nextStep="Écrivez-nous : nous étudions chaque situation." />
          </Block>
        )}

        <DataList dense>
          <DataRow label="Commande" value={order.reference} />
          <DataRow label="Remise" value={order.collectedAt ? longDate(order.collectedAt) : "Non remise"} />
          <DataRow label="Garantie de conformité jusqu'au" value={longDate(context.window.warrantyEndsAt)} />
        </DataList>

        <LegalNote spec="F-10 / R19">
          En cas de désaccord persistant, la médiation de la consommation est gratuite (art. L. 612-1 C. conso.) : ses coordonnées
          figurent dans les mentions légales et sur la réponse de la boutique.
        </LegalNote>
      </div>
    </PortalPage>
  );
}
