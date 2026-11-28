import type { Metadata } from "next";
import { requireCustomer } from "@/portal/auth/guard";
import { createSubscriptionAction } from "@/portal/actions/subscriptions";
import { ordersForCustomer } from "@/portal/services/orders";
import { NOTICE_DAYS, subscriptionCategories } from "@/portal/services/subscriptions";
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
  longDate,
  storeLabel, plural } from "@/portal/ui/kit";
import { Feedback } from "@/portal/ui/feedback";
import { Button } from "@/shared/ui/button";
import { FieldShell, Input, Select, Textarea } from "@/shared/ui/field";

export const metadata: Metadata = { title: "Abonnements" };
export const dynamic = "force-dynamic";

const FREQUENCY_LABEL = { weekly: "Chaque semaine", fortnightly: "Toutes les deux semaines" } as const;
const WEEKDAYS = ["", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"];

const TONE = { active: "success", paused: "warning", cancelled: "slate" } as const;
const STATUS_LABEL = { active: "Actif", paused: "En pause", cancelled: "Résilié" } as const;

export default async function SubscriptionsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams;
  const customer = await requireCustomer("/account/subscriptions");

  const { live, ended, activeCount } = await subscriptionCategories(customer.id);
  const eligibleOrders = (await ordersForCustomer(customer.email)).filter((order) => ["collected", "closed"].includes(order.status));
  const preselected = params.commande?.toUpperCase();

  return (
    <PortalPage
      title="Vos commandes récurrentes"
      lead={
        <>
          Un abonnement se crée à partir d'une commande que vous avez déjà retirée ou reçue : nous reprenons ses articles, pas un
          panier hypothétique. Il est annoncé {NOTICE_DAYS} jours avant chaque échéance, et se suspend, saute un cycle ou se résilie
          en un geste.
        </>
      }
        actions={
          <StatusPill label={plural(activeCount, "actif", "actifs")} tone="outline" />
        }
    >
      <div className="space-y-6">
        <Feedback erreur={params.erreur} ok={params.ok} />

        {live.length === 0 && ended.length === 0 ? (
          <Callout tone="info" title="Aucun abonnement pour l'instant">
            <p>
              Si vous commandez régulièrement le même panier, l'abonnement évite de le refaire. Vous gardez la main : c'est vous
              qui sautez un cycle, et la résiliation n'est jamais retenue par un formulaire.
            </p>
          </Callout>
        ) : (
          <>
          {live.length > 0 ? (
          <Block title="En cours" description="Chaque échéance est annoncée par e-mail avant d'être préparée.">
            <ul className="divide-y divide-lin-200">
              {live.map((view) => (
                <li key={view.subscription.id} className="py-4 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2">
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-2 text-h4 font-semibold text-ardoise-900">
                        <PortalLink href={`/account/subscriptions/${view.subscription.id}`} variant="quiet">
                          {view.subscription.reference}
                        </PortalLink>
                        <StatusPill label={STATUS_LABEL[view.subscription.status]} tone={TONE[view.subscription.status]} />
                      </p>
                      <p className="mt-1 text-small text-ardoise-600">
                        {FREQUENCY_LABEL[view.subscription.frequency]} · {WEEKDAYS[view.subscription.weekday]} · {storeLabel(view.storeName)} ·{" "}
                        {plural(view.itemCount, "article")}
                      </p>
                      <p className="mt-1 text-small text-ardoise-700">
                        {view.subscription.status === "cancelled"
                          ? view.blockReason
                          : `Prochaine préparation : ${longDate(view.subscription.nextRunAt)}`}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="tabular-nums text-body font-semibold text-ardoise-900">
                        <Money cents={view.totalCents} />
                      </p>
                      <p className="text-small text-ardoise-600">par cycle, prix actuel</p>
                    </div>
                  </div>
                  {view.announcementDue ? (
                    <p className="mt-2 text-small text-bordeaux-800">
                      Échéance dans moins de {NOTICE_DAYS} jours : l'annonce vient de partir. Vous pouvez encore sauter ce cycle.
                    </p>
                  ) : null}
                </li>
              ))}
            </ul>
          </Block>
          ) : null}

          {ended.length > 0 ? (
            <Block
              title="Terminés"
              description="Ces abonnements ont été résiliés : aucune commande ne sera plus créée. Les références restent consultables."
            >
              <ul className="divide-y divide-lin-200">
                {ended.map((view) => (
                  <li key={view.subscription.id} className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2 py-3.5 first:pt-0 last:pb-0">
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-2 text-body font-semibold text-ardoise-900">
                        <PortalLink href={`/account/subscriptions/${view.subscription.id}`} variant="quiet">
                          {view.subscription.reference}
                        </PortalLink>
                        <StatusPill label={STATUS_LABEL[view.subscription.status]} tone={TONE[view.subscription.status]} />
                      </p>
                      <p className="mt-1 text-small text-ardoise-600">
                        {FREQUENCY_LABEL[view.subscription.frequency]} · {WEEKDAYS[view.subscription.weekday]} · {storeLabel(view.storeName)} ·{" "}
                        {plural(view.itemCount, "article")}
                      </p>
                      <p className="mt-1 text-small text-ardoise-700">{view.blockReason}</p>
                    </div>
                    <p className="shrink-0 tabular-nums text-body font-semibold text-ardoise-900">
                      <Money cents={view.totalCents} />
                    </p>
                  </li>
                ))}
              </ul>
            </Block>
          ) : null}
          </>
        )}

        {eligibleOrders.length > 0 ? (
          <Block
            title="Créer un abonnement"
            description="Choisissez la commande à reprendre, la fréquence et le jour de retrait. Les articles se modifient ensuite, à tout moment."
          >
            <form action={createSubscriptionAction} className="space-y-4">
              <FieldShell id="orderRef" label="Commande à reprendre" required hint="Seules les commandes remises peuvent servir de modèle.">
                <Select id="orderRef" name="orderRef" defaultValue={preselected ?? eligibleOrders[0].reference} required>
                  {eligibleOrders.map((order) => (
                    <option key={order.reference} value={order.reference}>
                      {order.reference} — {longDate(order.createdAt)} · {plural(order.lines.length, "article")}
                    </option>
                  ))}
                </Select>
              </FieldShell>

              <div className="grid gap-4 sm:grid-cols-2">
                <FieldShell id="frequency" label="Fréquence" required>
                  <Select id="frequency" name="frequency" defaultValue="weekly">
                    <option value="weekly">Chaque semaine</option>
                    <option value="fortnightly">Toutes les deux semaines</option>
                  </Select>
                </FieldShell>
                <FieldShell id="weekday" label="Jour de la semaine" required>
                  <Select id="weekday" name="weekday" defaultValue="3">
                    {[1, 2, 3, 4, 5, 6, 7].map((day) => (
                      <option key={day} value={day}>
                        {WEEKDAYS[day]}
                      </option>
                    ))}
                  </Select>
                </FieldShell>
              </div>

              <FieldShell id="note" label="Consigne pour l'atelier" hint="Facultatif — 280 caractères.">
                <Textarea id="note" name="note" rows={2} maxLength={280} />
              </FieldShell>

              <fieldset className="rounded-md border border-lin-300 p-4">
                <legend className="px-1 text-small font-semibold text-ardoise-900">Moyen de paiement récurrent</legend>
                <div className="mt-2 space-y-2 text-small text-ardoise-700">
                  <label className="flex items-start gap-2">
                    <input type="radio" name="mandateType" value="card" defaultChecked className="mt-1 size-6 shrink-0 accent-bordeaux-700" />
                    <span>
                      Carte bancaire — <strong className="font-semibold">la première échéance demande une authentification
                      forte</strong> (3-D Secure), les suivantes s'appuient sur ce mandat.
                    </span>
                  </label>
                  <label className="flex items-start gap-2">
                    <input type="radio" name="mandateType" value="sepa" className="mt-1 size-6 shrink-0 accent-bordeaux-700" />
                    <span>Prélèvement SEPA — mandat signé électroniquement, référence conservée et affichée.</span>
                  </label>
                </div>
                <div className="mt-3">
                  <LegalNote spec="R14" reference="DSP2">
                    Un abonnement n'autorise pas un débit sans limite : chaque échéance est un paiement distinct, dont le montant
                    est annoncé à l'avance. Vous pouvez résilier à tout moment, sans motif ni pénalité (art. L. 215-1 C. conso.).
                  </LegalNote>
                </div>
              </fieldset>

              <Button type="submit" variant="primary">
                Créer l'abonnement
              </Button>
            </form>
          </Block>
        ) : (
          <Block title="Créer un abonnement" description="Il faut une commande déjà remise pour servir de modèle.">
            <p className="text-small leading-relaxed text-ardoise-700">
              Aucune commande remise pour l'instant. Après votre premier retrait, l'abonnement devient disponible ici.
            </p>
            <div className="mt-3">
              <PortalLink href="/account/orders">Voir mes commandes</PortalLink>
            </div>
          </Block>
        )}

        <Block title="Ce que vous gardez quoi qu'il arrive" description="Les droits d'un abonnement ne se perdent pas dans les conditions générales.">
          <DataList>
            <DataRow label="Préavis avant chaque échéance" value={`${NOTICE_DAYS} jours`} hint="Avec le montant estimé et un lien pour sauter le cycle." />
            <DataRow label="Résiliation" value="À tout moment, sans frais" hint="Effet immédiat : plus aucune commande n'est créée." />
            <DataRow label="Rétractation" value="14 jours après chaque livraison" hint="Sur les articles éligibles ; les denrées périssables en sont exclues (art. L. 221-28 4°)." />
          </DataList>
        </Block>

        <LegalNote spec="F-17 · R4 · R14">
          La résiliation produit un e-mail immédiat et une trace horodatée. Aucune commande ne peut être créée par un abonnement
          résilié, y compris si une exécution était déjà en file : le statut est relu au moment de l'exécution.
        </LegalNote>
      </div>
    </PortalPage>
  );
}
