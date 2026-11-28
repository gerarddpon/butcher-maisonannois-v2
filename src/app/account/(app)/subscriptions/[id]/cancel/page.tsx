import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireCustomer } from "@/portal/auth/guard";
import { subscriptionById, viewOf } from "@/portal/services/subscriptions";
import { cancelSubscriptionAction } from "@/portal/actions/subscriptions";
import { Block, Callout, DataList, DataRow, LegalNote, Money, PortalLink, PortalPage, longDate } from "@/portal/ui/kit";
import { Feedback } from "@/portal/ui/feedback";
import { Button } from "@/shared/ui/button";
import { FieldShell, Input, Textarea } from "@/shared/ui/field";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Résilier un abonnement" };

/**
 * Page de confirmation de résiliation (F-17 / R4).
 * ────────────────────────────────────────────────────────────────────────────
 * Une résiliation ne se fait pas « au clic » : le client voit ce qu'il perd, ce
 * qu'il garde, ce qui se passe s'il résilie maintenant, puis tape un mot de
 * contrôle. Le service refuse toute demande sans ce mot — la page n'est pas la
 * sécurité, elle est l'explication ; le contrôle, lui, est côté serveur.
 */

export default async function CancelSubscriptionPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { id } = await params;
  const query = await searchParams;
  const customer = await requireCustomer(`/account/subscriptions/${id}/cancel`);
  const subscription = subscriptionById(customer.id, id);
  if (!subscription) notFound();

  const view = await viewOf(subscription);
  if (subscription.status === "cancelled") {
    return (
      <PortalPage eyebrow={`Abonnement ${subscription.reference}`} title="Déjà résilié" lead="Aucune action n'est nécessaire : cet abonnement est clos.">
        <PortalLink href={`/account/subscriptions/${subscription.id}`}>Revenir à l'abonnement</PortalLink>
      </PortalPage>
    );
  }

  return (
    <PortalPage
      eyebrow={`Abonnement ${subscription.reference}`}
      title="Résilier cet abonnement"
      lead="La résiliation prend effet immédiatement : aucune commande ne sera plus créée, aucun prélèvement n'aura lieu. Un e-mail de confirmation part dans la seconde et reste à votre dossier."
      actions={
        <PortalLink href={`/account/subscriptions/${subscription.id}`} variant="quiet">
          Ne pas résilier
        </PortalLink>
      }
    >
      <div className="space-y-6">
        <Feedback erreur={query.erreur} ok={query.ok} />

        <div className="grid gap-4 lg:grid-cols-2">
          <Block title="Ce que vous arrêtez">
            <DataList dense>
              <DataRow label="Prochaine préparation" value={longDate(subscription.nextRunAt)} />
              <DataRow label="Montant estimé par cycle" value={<Money cents={view.totalCents} />} />
              <DataRow label="Fréquence" value={subscription.frequency === "weekly" ? "Chaque semaine" : "Toutes les deux semaines"} />
              <DataRow label="Mandat" value={`${subscription.mandate.reference} — révoqué`} />
            </DataList>
          </Block>

          <Block title="Ce qui continue">
            <ul className="space-y-2 text-small leading-relaxed text-ardoise-700">
              <li>· Les commandes déjà préparées ou en cours de livraison suivent leur cours.</li>
              <li>· Le droit de rétractation de quatorze jours reste ouvert sur ces commandes, pour les articles éligibles.</li>
              <li>· Vos points, vos bons et votre historique restent dans votre compte.</li>
            </ul>
            <div className="mt-3">
              <Callout tone="info" title="Vous pouvez aussi simplement suspendre">
                <p>
                  Une pause arrête les préparations et les débits sans clore l'abonnement :{" "}
                  <PortalLink href={`/account/subscriptions/${subscription.id}`} variant="quiet">
                    mettre en pause
                  </PortalLink>
                  . La résiliation, elle, est définitive.
                </p>
              </Callout>
            </div>
          </Block>
        </div>

        <Block title="Confirmer la résiliation" description="Le mot attendu est RESILIER, en majuscules. Il n'est pas un formulaire de plus : c'est la trace de votre décision.">
          <form action={cancelSubscriptionAction} className="space-y-4">
            <input type="hidden" name="id" value={subscription.id} />
            <FieldShell id="confirm" label="Saisissez RESILIER" required>
              <Input id="confirm" name="confirm" autoComplete="off" spellCheck={false} required />
            </FieldShell>
            <FieldShell id="reason" label="Motif (facultatif)" hint="Il nous sert à corriger ce qui n'allait pas. Aucun motif n'est exigé.">
              <Textarea id="reason" name="reason" rows={2} maxLength={200} />
            </FieldShell>
            <div className="flex flex-wrap items-center gap-3">
              <Button type="submit" variant="destructive">
                Résilier définitivement
              </Button>
              <PortalLink href={`/account/subscriptions/${subscription.id}`} variant="quiet">
                Annuler
              </PortalLink>
            </div>
          </form>
        </Block>

        <LegalNote spec="R4" reference="art. L. 215-1 C. conso.">
          La résiliation d'un contrat à reconduction tacite est possible à tout moment à compter de sa conclusion, sans motif ni
          pénalité. La confirmation écrite est adressée immédiatement et conservée.
        </LegalNote>
      </div>
    </PortalPage>
  );
}
