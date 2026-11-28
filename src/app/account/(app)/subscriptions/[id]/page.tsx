import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireCustomer } from "@/portal/auth/guard";
import { NOTICE_DAYS, subscriptionById, viewOf, withdrawableItems } from "@/portal/services/subscriptions";
import {
  pauseSubscriptionAction,
  resumeSubscriptionAction,
  skipSubscriptionAction,
  updateSubscriptionItemsAction,
} from "@/portal/actions/subscriptions";
import {
  Block,
  Callout,
  DataList,
  DataRow,
  LegalNote,
  Money,
  PortalLink,
  PortalPage,
  StatusPill,
  Timeline,
  longDate,
  shortDate,
  storeLabel,
} from "@/portal/ui/kit";
import { Feedback } from "@/portal/ui/feedback";
import { Button } from "@/shared/ui/button";
import { FieldShell, Input } from "@/shared/ui/field";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Abonnement" };

const FREQUENCY_LABEL = { weekly: "Chaque semaine", fortnightly: "Toutes les deux semaines" } as const;
const WEEKDAYS = ["", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"];
const TONE = { active: "success", paused: "warning", cancelled: "slate" } as const;
const STATUS_LABEL = { active: "Actif", paused: "En pause", cancelled: "Résilié" } as const;

export default async function SubscriptionDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { id } = await params;
  const query = await searchParams;
  const customer = await requireCustomer(`/account/subscriptions/${id}`);
  const subscription = subscriptionById(customer.id, id);
  if (!subscription) notFound();

  const view = await viewOf(subscription);
  const items = withdrawableItems(subscription);
  const isActive = subscription.status === "active";
  const isCancelled = subscription.status === "cancelled";

  return (
    <PortalPage
      eyebrow={`Abonnement ${subscription.reference}`}
      title={STATUS_LABEL[subscription.status]}
      lead={
        isCancelled
          ? "Cet abonnement est résilié. Aucune commande ne sera plus créée, aucun prélèvement n'aura lieu. L'historique reste consultable."
          : `${FREQUENCY_LABEL[subscription.frequency]} · ${WEEKDAYS[subscription.weekday]} · ${storeLabel(view.storeName)}. Prochaine préparation : ${longDate(subscription.nextRunAt)}.`
      }
      actions={
        <>
          <StatusPill label={STATUS_LABEL[subscription.status]} tone={TONE[subscription.status]} />
          <PortalLink href="/account/subscriptions" variant="quiet">
            Tous mes abonnements
          </PortalLink>
        </>
      }
    >
      <div className="space-y-6">
        <Feedback erreur={query.erreur} ok={query.ok} />

        {view.blockReason ? (
          <Callout tone={isCancelled ? "info" : "warning"} title={isCancelled ? "Résiliation enregistrée" : "Rien n'est préparé pour l'instant"}>
            <p>{view.blockReason}</p>
          </Callout>
        ) : null}

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
          <div className="space-y-4">
            <Block title="Le contenu du cycle" description="Les quantités se modifient ici ; le prix suit le catalogue au jour de la préparation.">
              {isCancelled ? (
                <DataList dense>
                  {subscription.items.map((item) => (
                    <DataRow
                      key={item.slug}
                      label={item.name}
                      value={
                        <span className="tabular-nums">
                          {item.grams ? `${(item.grams / 1000).toFixed(3).replace(".", ",")} kg × ` : ""}
                          {item.quantity}
                        </span>
                      }
                    />
                  ))}
                </DataList>
              ) : (
                <form action={updateSubscriptionItemsAction} className="space-y-4">
                  <input type="hidden" name="id" value={subscription.id} />
                  <ul className="divide-y divide-lin-200">
                    {subscription.items.map((item) => (
                      <li key={item.slug} className="flex flex-wrap items-end justify-between gap-3 py-3 first:pt-0 last:pb-0">
                        <div className="min-w-0">
                          <input type="hidden" name="slug" value={item.slug} />
                          <p className="text-body font-semibold text-ardoise-900">{item.name}</p>
                          <p className="text-small text-ardoise-600">
                            {item.grams ? `${(item.grams / 1000).toFixed(3).replace(".", ",")} kg par unité` : "à la pièce"}
                          </p>
                        </div>
                        <div className="w-24">
                          <FieldShell id={`quantity:${item.slug}`} label="Quantité">
                            <Input
                              id={`quantity:${item.slug}`}
                              name={`quantity:${item.slug}`}
                              type="number"
                              min={0}
                              max={10}
                              defaultValue={item.quantity}
                              inputMode="numeric"
                            />
                          </FieldShell>
                        </div>
                      </li>
                    ))}
                  </ul>
                  <div className="flex flex-wrap items-center gap-3">
                    <Button type="submit" variant="secondary" size="sm">
                      Mettre à jour les quantités
                    </Button>
                    <span className="text-small text-ardoise-600">Mettre 0 retire l'article du cycle.</span>
                  </div>
                </form>
              )}
              {subscription.note ? (
                <p className="mt-4 text-small text-ardoise-700">
                  <strong className="font-semibold">Consigne d'atelier :</strong> « {subscription.note} »
                </p>
              ) : null}
            </Block>

            <Block title="Rétractation, ligne par ligne" description="Un abonnement n'enlève pas le droit de se rétracter : il l'applique à ce qui est éligible.">
              <ul className="space-y-2">
                {items.map((item) => (
                  <li key={item.name} className="flex flex-wrap items-baseline justify-between gap-2 text-small">
                    <span className="text-ardoise-800">{item.name}</span>
                    {item.eligible ? (
                      <StatusPill label="Rétractable" tone="success" />
                    ) : (
                      <span className="text-small text-ardoise-600">Exclu — {item.reason}</span>
                    )}
                  </li>
                ))}
              </ul>
              <div className="mt-3">
                <LegalNote reference={F_WITHDRAWAL}>{view.withdrawalNote}</LegalNote>
              </div>
            </Block>

            <Block title="Prochaines échéances" description="Le calendrier est calculé par le planificateur, pas saisi à la main.">
              <Timeline
                steps={[
                  {
                    label: `Préparation du ${longDate(subscription.nextRunAt)}`,
                    hint: `Montant estimé ${(view.totalCents / 100).toFixed(2).replace(".", ",")} €`,
                    at: subscription.nextRunAt,
                    state: isCancelled ? "todo" : "current",
                  },
                  {
                    label: "Annonce par e-mail",
                    hint: `${NOTICE_DAYS} jours avant, avec le montant et le lien pour sauter le cycle`,
                    state: isCancelled ? "todo" : view.announcementDue ? "current" : "todo",
                  },
                  {
                    label: subscription.mandate.scaAt ? "Mandat en place" : "Première échéance : authentification forte",
                    hint: subscription.mandate.scaAt
                      ? `Mandat ${subscription.mandate.reference} — paiements initiés par le commerçant`
                      : "Vous validez la première échéance dans votre banque ; les suivantes s'appuient sur ce mandat",
                    state: subscription.mandate.scaAt ? "done" : "todo",
                  },
                ]}
              />
            </Block>
          </div>

          <div className="space-y-4">
            <Block title="Le compte du cycle" tone="key">
              <DataList dense>
                <DataRow label="Montant estimé" value={<Money cents={view.totalCents} className="font-semibold text-ardoise-900" />} />
                <DataRow label="Fréquence" value={FREQUENCY_LABEL[subscription.frequency]} />
                <DataRow label="Jour" value={WEEKDAYS[subscription.weekday]} />
                <DataRow label="Boutique" value={storeLabel(view.storeName)} />
                <DataRow label="Créé le" value={shortDate(subscription.createdAt)} />
                {subscription.cancelledAt ? <DataRow label="Résilié le" value={shortDate(subscription.cancelledAt)} /> : null}
              </DataList>
              <div className="mt-3">
                <LegalNote spec="R14">
                  Les montants sont donnés au prix du catalogue au moment de l&apos;affichage. Le montant débité est celui de la pesée
                  réelle, dans la tolérance de ±{view.weighingTolerancePercent}&nbsp;% annoncée sur chaque ligne.
                </LegalNote>
              </div>
            </Block>

            {!isCancelled ? (
              <Block title="Agir sur cet abonnement">
                <div className="space-y-3">
                  {isActive ? (
                    <form action={pauseSubscriptionAction}>
                      <input type="hidden" name="id" value={subscription.id} />
                      <Button type="submit" variant="secondary" size="sm">
                        Mettre en pause
                      </Button>
                      <p className="mt-1 text-small text-ardoise-600">Aucune préparation, aucun débit jusqu'à la reprise.</p>
                    </form>
                  ) : (
                    <form action={resumeSubscriptionAction}>
                      <input type="hidden" name="id" value={subscription.id} />
                      <Button type="submit" variant="secondary" size="sm">
                        Reprendre
                      </Button>
                      <p className="mt-1 text-small text-ardoise-600">La prochaine échéance est recalculée à partir d'aujourd'hui.</p>
                    </form>
                  )}

                  {isActive ? (
                    <form action={skipSubscriptionAction} className="border-t border-lin-200 pt-3">
                      <input type="hidden" name="id" value={subscription.id} />
                      <Button type="submit" variant="secondary" size="sm">
                        Sauter le cycle du {shortDate(subscription.nextRunAt)}
                      </Button>
                      <p className="mt-1 text-small text-ardoise-600">
                        Le cycle suivant est préparé normalement. Possible jusqu'à la coupure de préparation.
                      </p>
                    </form>
                  ) : null}

                  <div className="border-t border-lin-200 pt-3">
                    <PortalLink href={`/account/subscriptions/${subscription.id}/cancel`} variant="quiet">
                      Résilier définitivement
                    </PortalLink>
                    <p className="mt-1 text-small text-ardoise-600">Sans motif, sans frais, avec un e-mail de confirmation immédiat.</p>
                  </div>
                </div>
              </Block>
            ) : (
              <Block title="Abonnement clos">
                <p className="text-small leading-relaxed text-ardoise-700">
                  La résiliation est définitive : elle ne peut pas être annulée depuis cet écran. Si vous voulez repartir, créez un
                  nouvel abonnement à partir d'une commande remise.
                </p>
                <div className="mt-3">
                  <PortalLink href="/account/subscriptions">Créer un abonnement</PortalLink>
                </div>
              </Block>
            )}

            <Block title="Le mandat">
              <DataList dense>
                <DataRow label="Type" value={subscription.mandate.type === "card" ? "Carte bancaire" : "Prélèvement SEPA"} />
                <DataRow label="Référence" value={subscription.mandate.reference} />
                <DataRow
                  label="Authentification forte"
                  value={subscription.mandate.scaAt ? `Faite le ${shortDate(subscription.mandate.scaAt)}` : "À faire à la première échéance"}
                />
                {subscription.mandate.mitReference ? <DataRow label="Mandat MIT" value={subscription.mandate.mitReference} /> : null}
              </DataList>
            </Block>
          </div>
        </div>

        <LegalNote spec="F-17 · R4">
          Les contrats à reconduction tacite sont régis par l'article L. 215-1 du code de la consommation : information préalable,
          résiliation à tout moment, sans pénalité. La résiliation produit une confirmation écrite immédiate, conservée à votre
          dossier.
        </LegalNote>
      </div>
    </PortalPage>
  );
}

const F_WITHDRAWAL = "F-09 · art. L. 221-28 4° C. conso.";
