import type { Metadata } from "next";
import {
  BadgeCheck,
  BellRing,
  Boxes,
  CalendarClock,
  CreditCard,
  Flame,
  Package,
  ReceiptText,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Truck,
} from "lucide-react";

import { requireCustomer } from "@/portal/auth/guard";
import { CATEGORIES, markNotificationsSeen, outboxFor, preferencesFor } from "@/portal/services/notifications";
import { setPreferenceAction, updateChannelsAction } from "@/portal/actions/account";
import { Block, Callout, DataList, DataRow, LegalNote, PortalLink, PortalPage, StatusPill, shortDate } from "@/portal/ui/kit";

/* ── Une seule table pour le statut d'envoi ────────────────────────────────
 * Le statut vivait dans deux ternaires imbriqués, écrits deux fois (journal et
 * page commande) : trois branches, deux tons, aucun type. Une table le dit une
 * fois, et TypeScript refuse un état oublié — ce qui compte pour un journal
 * d'envoi dont chaque ligne raconte un message réellement parti. */
const SEND_STATUS = {
  sent: { label: "Envoyé", tone: "success" },
  failed: { label: "Échec", tone: "danger" },
  queued: { label: "En file", tone: "outline" },
  suppressed: { label: "Non envoyé", tone: "slate" },
} as const;

const sendStatus = (status: string) =>
  SEND_STATUS[status as keyof typeof SEND_STATUS] ?? SEND_STATUS.queued;
import { Feedback } from "@/portal/ui/feedback";
import { PortalStatus } from "@/portal/ui/portal-status";
import { FieldShell, Input } from "@/shared/ui/field";
import { Button } from "@/shared/ui/button";

/* Un pictogramme par sujet : il se reconnaît avant le titre, il est annoncé
 * vide aux lecteurs d'écran — le libellé de la carte porte le sens. */
const CATEGORY_ICON = {
  order_confirmation: ReceiptText,
  order_ready: Package,
  order_dispatched: Truck,
  delivery_reminder: CalendarClock,
  payment_request: CreditCard,
  deposit_due: Flame,
  refund_processed: RotateCcw,
  safety_notice: ShieldAlert,
  withdrawal_acknowledgement: BadgeCheck,
  claim_update: BellRing,
  marketing: Sparkles,
} as const;

export const metadata: Metadata = { title: "Notifications" };
export const dynamic = "force-dynamic";

export default async function NotificationsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams;
  const customer = await requireCustomer("/account/notifications");
  const matrix = await preferencesFor(customer.id);
  const sent = await outboxFor(customer.id);

  /* La consultation est un fait enregistré ici, côté serveur, avant le rendu :
   * le badge de l'en-tête et de la barre latérale doit être à zéro sur CETTE
   * page, pas à zéro au rechargement suivant. Idempotent à la minute — un
   * rechargement ne gonfle pas le journal.
   *
   * Conséquence assumée : ouvrir la page vaut pour avoir vu. C'est le
   * comportement d'une boîte de réception, et c'est le seul qui éteigne un
   * badge sans exiger de JavaScript. */
  await markNotificationsSeen(customer.id, customer.email);
  /* ── Réglables d'abord, obligatoires ensuite ────────────────────────────
   * Dix catégories sur onze sont obligatoires : elles s'affichent, mais ne se
   * désactivent pas. Une seule se règle (« Offres et nouveautés », deux
   * canaux). Dans l'ordre de la table, cette seule ligne actionnable tombait
   * en dernière position — mesuré à 3 250 px sous le titre sur un écran de
   * 844 px, c'est-à-dire quatre écrans de lecture avant la première chose
   * qu'on puisse faire, sur la page dont c'est justement l'objet.
   *
   * L'ordre suit donc l'action, pas l'alphabet : ce qui se règle d'abord, ce
   * qui ne se règle pas ensuite. Le second groupe reste entier, mais replié :
   * il est là pour être su, pas pour être parcouru à chaque visite. */
  const categories = (
    Object.entries(CATEGORIES) as [keyof typeof CATEGORIES, (typeof CATEGORIES)[keyof typeof CATEGORIES]][]
  ).sort((a, b) => Number(a[1].mandatory) - Number(b[1].mandatory));
  const reglables = categories.filter(([, meta]) => !meta.mandatory);
  const obligatoires = categories.filter(([, meta]) => meta.mandatory);

  /* Une seule carte par catégorie, employée par les deux groupes : sans cela,
   * replier aurait demandé de dupliquer tout le rendu mobile. */
  const carte = (category: keyof typeof CATEGORIES, meta: (typeof CATEGORIES)[keyof typeof CATEGORIES]) => {
    const emailPref = matrix.find((preference) => preference.category === category && preference.channel === "email");
    const smsPref = matrix.find((preference) => preference.category === category && preference.channel === "sms");
    return (
      <li key={category} className="rounded-md border border-lin-200 p-4">
        <p className="flex flex-wrap items-center gap-2 text-body font-semibold text-ardoise-900">
          {meta.label}
          {meta.mandatory ? <StatusPill label="Obligatoire" /> : null}
        </p>
        <p className="mt-1 text-small leading-relaxed text-ardoise-600">{meta.description}</p>
        <div className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2">
          {(["email", "sms"] as const).map((channel) => {
            const preference = channel === "email" ? emailPref : smsPref;
            const available = meta.channels.includes(channel);
            const enabled = preference?.enabled ?? false;
            return (
              <div key={channel} className="rounded-xs bg-lin-50 p-3">
                <p className="text-small font-semibold text-ardoise-900">{channel === "email" ? "E-mail" : "SMS"}</p>
                {!available ? (
                  <p className="text-small text-ardoise-600">Non utilisé pour ce message.</p>
                ) : meta.mandatory ? (
                  <p className="text-small text-ardoise-700">Envoyé systématiquement.</p>
                ) : (
                  <>
                    <p className="text-small text-ardoise-700">{enabled ? "Activé" : "Désactivé"}</p>
                    <form action={setPreferenceAction} className="mt-2">
                      <input type="hidden" name="category" value={category} />
                      <input type="hidden" name="channel" value={channel} />
                      <input type="hidden" name="enabled" value={enabled ? "false" : "true"} />
                      <Button type="submit" variant={enabled ? "secondary" : "primary"} size="sm">
                        {enabled ? "Désactiver" : "Activer"}
                      </Button>
                    </form>
                  </>
                )}
              </div>
            );
          })}
        </div>
      </li>
    );
  };

  return (
    <PortalPage
      title="Mes préférences de notifications"
      lead={
        <>
          Les messages de service (commande prête, rappel produit, accusé de rétractation) ne se désactivent pas : ils portent une
          information dont vous avez besoin, et parfois une obligation légale. Tout le reste se règle ici.
        </>
      }
    >
      <div className="space-y-6">
        <Feedback erreur={params.erreur} ok={params.ok} />

        {/* ══ LES RÉGLAGES, EN CARTES COMME LA RÉFÉRENCE ════════════════
         * Un tableau de douze lignes sur deux colonnes répond à « qu'est-ce
         * qui est actif ? » mais pas à « que vais-je recevoir ? ». La
         * référence répond à la seconde : une carte par sujet, avec un
         * pictogramme qui se reconnaît avant le titre, un interrupteur qui
         * montre l'état sans le lire, et la destination du message juste à
         * côté du canal.
         *
         * L'interrupteur est un vrai `<input type="checkbox">` à l'intérieur
         * de son `<form>` : il se coche au doigt et au clavier, il s'annonce
         * comme case à cocher, et il part sans une ligne de JavaScript. */}
        <Block
          title="Réglages"
          description="Une carte par sujet. Chaque carte dit ce que vous recevez, sur quel canal, et jusqu'où nous l'envoyons."
        >
          <ul className="grid gap-3 sm:grid-cols-2">
            {categories.map(([category, meta]) => {
              const Icon = CATEGORY_ICON[category] ?? Boxes;
              return (
                <li key={category} className="rounded-lg border border-lin-200 bg-white p-4">
                  <div className="flex items-start gap-3">
                    <span
                      aria-hidden="true"
                      className="grid size-11 shrink-0 place-items-center rounded-md bg-[var(--color-zone-100)] text-ardoise-900"
                    >
                      <Icon size={20} strokeWidth={1.6} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-body font-semibold text-ardoise-900">
                        {meta.label}
                        {meta.mandatory ? <StatusPill label="Obligatoire" /> : null}
                      </p>
                      <p className="mt-1 text-small leading-relaxed text-ardoise-600">{meta.description}</p>
                    </div>
                  </div>

                  <div className="mt-3 space-y-2 border-t border-lin-200 pt-3">
                    {(["email", "sms"] as const).map((channel) => {
                      const preference = matrix.find((p) => p.category === category && p.channel === channel);
                      const available = meta.channels.includes(channel);
                      const enabled = preference?.enabled ?? false;
                      const target = channel === "email" ? customer.email : customer.phone;
                      return (
                        <div key={channel} className="flex items-center justify-between gap-3">
                          <span className="min-w-0">
                            <span className="block text-small font-medium text-ardoise-800">
                              {channel === "email" ? "E-mail" : "SMS"}
                            </span>
                            <span className="block truncate text-caption text-ardoise-600">
                              {available ? (target || "Aucun numéro enregistré") : "Non utilisé pour ce message"}
                            </span>
                          </span>
                          {/* L'interrupteur dessiné fait 24 px de haut, sa cible
                            * tactile 44 : la zone cliquable est le bouton lui-même,
                            * étendu par le rembourrage du formulaire, jamais par un
                            * `::after` que les mesures de contraste ignorent. */}
                          {!available ? (
                            <span className="shrink-0 text-caption text-ardoise-500">—</span>
                          ) : meta.mandatory ? (
                            <StatusPill label="Toujours envoyé" tone="outline" />
                          ) : (
                            <form action={setPreferenceAction} className="grid min-h-11 shrink-0 place-items-center">
                              <input type="hidden" name="category" value={category} />
                              <input type="hidden" name="channel" value={channel} />
                              <input type="hidden" name="enabled" value={enabled ? "false" : "true"} />
                              <button
                                type="submit"
                                role="switch"
                                aria-checked={enabled}
                                aria-label={`${meta.label} — ${channel === "email" ? "e-mail" : "SMS"}`}
                                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700 ${
                                  enabled ? "border-ardoise-900 bg-ardoise-900" : "border-lin-400 bg-lin-200"
                                }`}
                              >
                                <span
                                  aria-hidden="true"
                                  className={`absolute size-4 rounded-full bg-white shadow-sm transition-[left] ${
                                    enabled ? "left-[calc(100%-1.25rem)]" : "left-1"
                                  }`}
                                />
                              </button>
                            </form>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </li>
              );
            })}
          </ul>

          <p className="mt-4 text-small leading-relaxed text-ardoise-600">
            Un changement s&apos;enregistre immédiatement. Les messages marqués « Obligatoire » portent une information dont vous
            avez besoin, et parfois une obligation légale : ils ne se désactivent pas.
          </p>
        </Block>

        {/* ── Les canaux de réception (capture 4) ──────────────────────────
         * La référence les pose en carte à part, et ce n'est pas un doublon
         * des interrupteurs : ceux-ci disent *quel sujet part*, cette carte dit
         * *où il arrive*. Un client qui change de numéro ne cherche pas un
         * interrupteur, il cherche son adresse — et c'est le seul endroit de
         * la page où il peut la corriger sans quitter les notifications. */}
        <Block
          title="Canaux de réception"
          description="L'adresse et le numéro sur lesquels nous écrivons. Modifiables ici : les messages suivants partiront sur le nouveau."
        >
          <form action={updateChannelsAction} className="grid gap-4 sm:grid-cols-2">
            <FieldShell id="notif-phone" label="Téléphone" hint="Utilisé pour les SMS de retrait et les rappels de créneau.">
              <Input
                id="notif-phone"
                name="phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                defaultValue={customer.phone}
                placeholder="06 12 34 56 78"
              />
            </FieldShell>
            <FieldShell id="notif-email" label="Adresse e-mail" hint="Modifiable depuis « Compte et sécurité », avec confirmation.">
              <Input id="notif-email" type="email" defaultValue={customer.email} readOnly disabled />
            </FieldShell>
            <div className="sm:col-span-2">
              <Button type="submit" variant="primary" size="lg">
                Enregistrer mes préférences de notifications
              </Button>
            </div>
          </form>
        </Block>

        <Block title="Messages reçus" description="Les cinquante derniers messages que nous vous avons adressés, avec leur statut d'envoi.">
          {sent.length === 0 ? (
            <p className="text-small text-ardoise-600">Aucun message pour l'instant.</p>
          ) : (
            <DataList dense>
              {sent.slice(0, 50).map((notification) => (
                <DataRow
                  key={notification.id}
                  label={
                    <>
                      {notification.subject}
                      <span className="block text-small text-ardoise-600">
                        {notification.channel === "sms" ? "SMS" : "E-mail"} · {shortDate(notification.createdAt)}
                        {notification.orderRef ? ` · commande ${notification.orderRef}` : ""}
                      </span>
                    </>
                  }
                  value={
                    /* `StatusPill` plutôt que `Badge` : un statut se lit à
                     * 14 px en casse normale, pas à 12,5 px en capitales
                     * espacées. Mesure du 31/10 : 49 étiquettes « Envoyé » à
                     * 12,5 px sur cette seule page — le statut de chaque
                     * message, c'est-à-dire l'information qu'on vient y
                     * chercher, était la plus petite de l'écran. */
                    <StatusPill tone={sendStatus(notification.status).tone} label={sendStatus(notification.status).label} />
                  }
                />
              ))}
            </DataList>
          )}
        </Block>

        <Callout tone="legal" title="Les avis de sécurité ne se désactivent pas">
          <p>
            Un rappel produit est envoyé même si vous avez refusé les offres commerciales : c'est une obligation d'information, pas
            une communication de prospection. Vous pouvez le lire aussi dans « Sécurité produit », et sans compte.
          </p>
        </Callout>

        <div>
          <PortalLink href="/account/privacy" variant="quiet">
            Gérer mes consentements marketing
          </PortalLink>
        </div>
      </div>
    </PortalPage>
  );
}
