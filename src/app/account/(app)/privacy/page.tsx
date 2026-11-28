import type { Metadata } from "next";
import { Lock } from "lucide-react";
import Link from "next/link";
import { requireCustomer } from "@/portal/auth/guard";
import { CONSENT_COMMUNICATION, CONSENT_TRACKERS, PORTAL_LEGAL_VERSION, consentHistory, consentsFor } from "@/portal/services/account";
import { privacyOverview } from "@/portal/services/privacy";
import { cancelErasureAction, exportDataAction, requestDataActionAction, requestErasureAction, setAllConsentsAction, setConsentAction } from "@/portal/actions/account";
import { ActionNote, Block, Callout, DataList, DataRow, LegalNote, PortalLink, PortalPage, StatusPill, shortDate } from "@/portal/ui/kit";

/* ── Une seule table pour le statut d'une demande RGPD ────────────────────
 * Quatre états, un seul endroit. Le délai légal d'un mois donne son sens à la
 * distinction entre « Reçue » et « En cours » : le client doit pouvoir lire où
 * en est sa demande sans interpréter une couleur. */
const PRIVACY_STATUS = {
  completed: { label: "Traitée", tone: "success" },
  cancelled: { label: "Annulée", tone: "outline" },
  in_progress: { label: "En cours", tone: "info" },
  received: { label: "Reçue", tone: "info" },
} as const;

const privacyStatus = (status: string) =>
  PRIVACY_STATUS[status as keyof typeof PRIVACY_STATUS] ?? PRIVACY_STATUS.received;
import { Feedback } from "@/portal/ui/feedback";
import { DeleteAccount } from "./delete-account";
import { CLOSURE_KEEPS, closureCheck } from "@/portal/services/closure";
import { PortalStatus } from "@/portal/ui/portal-status";
import { Button } from "@/shared/ui/button";
import { FieldShell, Input, Select, Textarea } from "@/shared/ui/field";

export const metadata: Metadata = { title: "Vie privée" };
export const dynamic = "force-dynamic";

export default async function PrivacyPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams;
  const customer = await requireCustomer("/account/privacy");
  const overview = await privacyOverview(customer);
  const consents = await consentsFor(customer.id);
  const history = await consentHistory(customer.id);
  const closure = await closureCheck(customer);

  return (
    <PortalPage
      title="Vie privée"
      lead={
        <>
          Contrôlez l’utilisation de vos données personnelles, vos préférences de communication et vos consentements RGPD en toute transparence.
          Vous pouvez tout voir, tout exporter et tout retirer ; ce qui ne peut pas être effacé tout de suite est expliqué avec sa date et sa base légale.
        </>
      }
    >
      <div className="space-y-6">
        <Feedback erreur={params.erreur} ok={params.ok} />

        {/* ── Bandeau d'état (référence 10) ───────────────────────────────
         * Il répond à la question qu'on se pose en quittant la page : « est-ce
         * que mon choix a été retenu, et quand ? ». La date n'est affichée que
         * si un choix existe — un bandeau qui annoncerait une « dernière mise
         * à jour » sans qu'aucun choix n'ait été fait inventerait un événement. */}
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg bg-[var(--color-zone-100)] px-4 py-2.5 text-small text-ardoise-800">
          <span className="font-semibold">Vos choix sont enregistrés</span>
          {overview.lastConsentUpdate ? (
            <>
              <span aria-hidden="true">·</span>
              <span>Dernière mise à jour : {shortDate(overview.lastConsentUpdate)}</span>
            </>
          ) : (
            <>
              <span aria-hidden="true">·</span>
              <span>Aucun choix facultatif enregistré à ce jour</span>
            </>
          )}
        </p>

        {/* ══ LES CONSENTEMENTS, EN LIGNES À INTERRUPTEUR ═════════════════
         * La liste disait l'état en trois badges et proposait un bouton
         * « Donner / Retirer ». Sur une page où l'on vient précisément
         * décider ce qu'on accorde, l'état et le geste doivent être la même
         * chose : un interrupteur dans la ligne du consentement.
         *
         * Ce qui n'est pas un choix ne prend pas la forme d'un choix : les
         * finalités nécessaires au service affichent « Nécessaire au service »
         * et un cadenas, sans interrupteur — un interrupteur qu'on ne peut pas
         * bouger est un mensonge d'interface. */}
        <Block
          title="Préférences de communication"
          description="Chaque octroi et chaque retrait est daté et conservé : c'est une preuve, dans les deux sens."
        >
          <ul>
            {consents.filter((consent) => CONSENT_COMMUNICATION.includes(consent.purpose)).map((consent) => {
              /* ── Un interrupteur ne montre QUE ce qui est vrai ──────────
               * `pending` signifiait « demande partie, en attente du clic
               * dans le message ». Le peindre allumé revenait à afficher
               * « activé » avant la confirmation — exactement ce qu'on
               * s'interdit ailleurs. Le bouton reste donc éteint, et une
               * étiquette dit pourquoi : le client voit qu'il a fait sa
               * part sans croire que tout est déjà en place. */
              const on = consent.granted;
              return (
                <li
                  key={consent.purpose}
                  className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3 border-b border-lin-200 py-3.5 first:pt-0 last:border-0 last:pb-0"
                >
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2 text-body font-semibold text-ardoise-900">
                      {consent.label}
                      {consent.pending ? <PortalStatus tone="warning">En attente de confirmation</PortalStatus> : null}
                    </p>
                    <p className="mt-0.5 text-small leading-relaxed text-ardoise-600">{consent.description}</p>
                    {consent.grantedAt ? (
                      <p className="mt-1 text-caption text-ardoise-600">Accordé le {shortDate(consent.grantedAt)}</p>
                    ) : null}
                    {consent.withdrawnAt ? (
                      <p className="mt-1 text-caption text-ardoise-600">Retiré le {shortDate(consent.withdrawnAt)}</p>
                    ) : null}
                    {consent.pending ? (
                      <p className="mt-1 inline-flex items-center gap-1.5 text-caption font-semibold text-bordeaux-800">
                        En attente de confirmation — ouvrez le message reçu et cliquez sur le lien.
                      </p>
                    ) : null}
                  </div>
                  {consent.required ? (
                    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-lin-300 bg-[var(--color-zone-100)] px-3 py-1 text-caption font-semibold text-ardoise-800">
                      <Lock size={13} strokeWidth={1.9} aria-hidden="true" />
                      Indispensable
                    </span>
                  ) : (
                    <form action={setConsentAction} className="grid min-h-11 shrink-0 place-items-center">
                      <input type="hidden" name="purpose" value={consent.purpose} />
                      <input type="hidden" name="granted" value={on ? "false" : "true"} />
                      <button
                        type="submit"
                        role="switch"
                        aria-checked={on}
                        aria-label={`${consent.label} — ${on ? "accordé, appuyer pour retirer" : "retiré, appuyer pour accorder"}`}
                        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700 ${
                          on ? "border-ardoise-900 bg-ardoise-900" : "border-lin-400 bg-lin-200"
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className={`absolute size-4 rounded-full bg-white shadow-sm transition-[left] ${on ? "left-[calc(100%-1.25rem)]" : "left-1"}`}
                        />
                      </button>
                    </form>
                  )}
                </li>
              );
            })}
          </ul>

          {/* ── Les deux gestes de la capture 10 ──────────────────────────
            * Refuser doit coûter autant qu'accepter. Sans ces boutons, dire
            * non demandait d'éteindre chaque interrupteur un par un, face à
            * un « oui » qui tenait en un clic : la friction orientait le
            * choix, ce que le RGPD interdit explicitement.
            *
            * Les traitements nécessaires n'y figurent pas : ils ne reposent
            * pas sur le consentement, et aucun bouton ne peut retirer un
            * droit que la loi impose. */}
          <div className="mt-5 flex flex-col gap-2 border-t border-lin-200 pt-5 sm:flex-row">
            <form action={setAllConsentsAction} className="sm:flex-1">
              <input type="hidden" name="granted" value="false" />
              <Button type="submit" variant="secondary" className="w-full">
                Tout refuser (hors essentiels)
              </Button>
            </form>
            <form action={setAllConsentsAction} className="sm:flex-1">
              <input type="hidden" name="granted" value="true" />
              <Button type="submit" variant="primary" className="w-full">
                Tout accepter
              </Button>
            </form>
          </div>

          {history.length > 0 ? (
            <details className="mt-4">
              <summary className="flex min-h-11 cursor-pointer items-center text-small font-semibold text-ardoise-800">Historique détaillé des consentements</summary>
              <DataList dense>
                {history.map((record) => (
                  <DataRow
                    key={record.id}
                    label={
                      <>
                        {record.purpose} · {record.channel}
                        <span className="block text-small text-ardoise-600">
                          Notice {record.noticeVersion} · source {record.source.startsWith("pending:") ? "demande" : record.source}
                        </span>
                      </>
                    }
                    value={record.withdrawnAt ? `Retiré ${shortDate(record.withdrawnAt)}` : record.grantedAt ? `Accordé ${shortDate(record.grantedAt)}` : "En attente"}
                  />
                ))}
              </DataList>
            </details>
          ) : null}
          <div className="mt-3">
            <LegalNote spec="F-07 /" reference="art. 7 RGPD">
              Le retrait est aussi simple que l'octroi : un bouton, aucune justification, effet immédiat.
            </LegalNote>
          </div>
        </Block>

        {/* ── Cookies et traceurs (capture 10) ────────────────────────────
          * Même registre que ci-dessus, autre lecture : le client cherche
          * « cookies », pas « marketing_email ». Les lignes sont dérivées des
          * mêmes consentements — pas une seconde liste à tenir à jour, qui
          * finirait par contredire la première. */}
        <Block
          title="Gestion des cookies et traceurs"
          description="Ce que le site dépose sur votre appareil, et ce que vous pouvez en retirer."
        >
          <ul>
            <li className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2 border-b border-lin-200 py-3.5 first:pt-0">
              <div className="min-w-0 flex-1">
                <p className="text-body font-semibold text-ardoise-900">Cookies strictement nécessaires</p>
                <p className="mt-0.5 text-small leading-relaxed text-ardoise-600">
                  Panier, session sécurisée, choix de boutique. Sans eux, le site ne peut pas fonctionner.
                </p>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-lin-300 bg-[var(--color-zone-100)] px-3 py-1 text-caption font-semibold text-ardoise-800">
                <Lock size={13} strokeWidth={1.9} aria-hidden="true" />
                Toujours actifs
              </span>
            </li>
            {consents
              .filter((entry) => CONSENT_TRACKERS.includes(entry.purpose))
              .map((consent) => {
              /* Une seule source : le libellé vient du service, comme dans le
               * bloc communication. Recopier un libellé ici finirait par le
               * faire diverger de celui d'en face. */
              const row = { purpose: consent.purpose, label: consent.label, text: consent.description };
              const on = Boolean(consent.granted);
              return (
                <li key={row.purpose} className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2 border-b border-lin-200 py-3.5 last:border-0">
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2 text-body font-semibold text-ardoise-900">
                      {row.label}
                      {consent.pending ? <PortalStatus tone="warning">En attente de confirmation</PortalStatus> : null}
                    </p>
                    <p className="mt-0.5 text-small leading-relaxed text-ardoise-600">{row.text}</p>
                  </div>
                  <form action={setConsentAction} className="grid min-h-11 shrink-0 place-items-center">
                    <input type="hidden" name="purpose" value={row.purpose} />
                    <input type="hidden" name="granted" value={on ? "false" : "true"} />
                    <button
                      type="submit"
                      role="switch"
                      aria-checked={on}
                      aria-label={`${row.label} — ${on ? "actif, appuyer pour désactiver" : "inactif, appuyer pour activer"}`}
                      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700 ${
                        on ? "border-ardoise-900 bg-ardoise-900" : "border-lin-400 bg-lin-200"
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`absolute size-4 rounded-full bg-white shadow-sm transition-[left] ${on ? "left-[calc(100%-1.25rem)]" : "left-1"}`}
                      />
                    </button>
                  </form>
                </li>
              );
            })}
          </ul>
        </Block>

        {/* ── Les deux documents de la capture 10 ──────────────────────────
          * L'attestation est un VRAI pdf, produit à la demande depuis les
          * mêmes lignes que l'écran : elle ne peut pas affirmer autre chose
          * que ce que le client voit. */}
        <Block
          title="Vos droits RGPD & Registre des consentements"
          description="Les trois gestes de la page, en documents : ce que vous avez décidé, et ce que la maison en fait."
        >
          <DataList dense>
            <DataRow label="Base légale" value="Exécution du contrat et consentement explicite" />
            <DataRow label="Durée de conservation" value="3 ans après le dernier contact" />
            <DataRow label="Version du document" value={PORTAL_LEGAL_VERSION} />
          </DataList>
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            <Link href="/confidentialite" className="inline-flex min-h-11 items-center justify-center rounded-full border border-ardoise-900 px-4 py-2 text-center text-small font-semibold text-ardoise-900 transition-colors hover:bg-lin-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700">
              Consulter notre politique de confidentialité
            </Link>
            <a
              href="/account/privacy/attestation"
              className="inline-flex min-h-11 items-center justify-center rounded-full border border-ardoise-900 px-4 py-2 text-center text-small font-semibold text-ardoise-900 transition-colors hover:bg-lin-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700"
            >
              Télécharger mon attestation de consentements (PDF)
            </a>
          </div>
        </Block>

        <div className="grid gap-4 md:grid-cols-2">
          <Block title="Ce que nous détenons" tone="key">
            <DataList dense>
              <DataRow label="Commandes" value={overview.orders} />
              <DataRow label="Factures" value={overview.invoices} />
              <DataRow label="Réclamations" value={overview.claims} />
              <DataRow label="Rétractations" value={overview.withdrawals} />
              <DataRow label="Adresses" value={overview.addresses} />
              <DataRow label="Consentements enregistrés" value={overview.consents} />
              <DataRow label="Sessions actives" value={overview.sessions} />
              <DataRow label="Messages envoyés" value={overview.notifications} />
            </DataList>
          </Block>

          <Block
            title="Combien de temps"
            description="Chaque catégorie de donnée, sa durée de conservation et ce qui l'impose. Une durée sans base légale n'est qu'une promesse."
          >
            {/* Le détail était rendu en 12,5 px dans une rangée de tableau : deux
              * des cinq lignes étaient coupées (« 10 ans à compter de la clôture
              * de l'exerci… »). Ici, la durée est un titre et la justification un
              * paragraphe qui se lit en entier. */}
            <ul className="space-y-3">
              {overview.retention.map((entry) => (
                <li key={entry.label} className="border-b border-lin-200 pb-3 last:border-0 last:pb-0">
                  <p className="text-small font-semibold text-ardoise-900">{entry.label}</p>
                  <p className="mt-0.5 text-small leading-relaxed text-ardoise-700">{entry.detail}</p>
                </li>
              ))}
            </ul>
          </Block>
        </div>

        <Block title="Exporter mes données" description="Un fichier JSON lisible par une machine, et une synthèse en français lisible par vous.">
          <form action={exportDataAction} className="flex flex-wrap items-center gap-3">
            <Button type="submit" variant="primary" size="sm">
              Préparer mon export
            </Button>
            <Link href="/account/privacy/export" className="inline-flex min-h-11 items-center text-small underline decoration-laiton-500 underline-offset-4" prefetch={false}>
              Télécharger le fichier JSON
            </Link>
          </form>
          <div className="mt-3">
            <LegalNote spec="F-07 /" reference="art. 20 RGPD">
              L'export contient aussi ce qui est désagréable : historique de connexions, réclamations, consentements retirés. Il ne
              contient rien d'autre que vos données.
            </LegalNote>
          </div>
        </Block>

        <Block title="Rectifier, objecter, restreindre" description="Si quelque chose est inexact, ou si vous vous opposez à un traitement, dites-le ici.">
          <form action={requestDataActionAction} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <FieldShell id="type" label="Nature de la demande">
                <Select id="type" name="type" defaultValue="rectification">
                  <option value="rectification">Rectification d'une donnée</option>
                  <option value="objection">Opposition à un traitement</option>
                  <option value="restriction">Limitation d'usage</option>
                </Select>
              </FieldShell>
              <FieldShell id="detail" label="Précisez" hint="Une phrase suffit.">
                <Input id="detail" name="detail" />
              </FieldShell>
            </div>
            <Button type="submit" variant="secondary" size="sm">
              Envoyer la demande
            </Button>
          </form>
          {overview.requests.length > 0 ? (
            <div className="mt-5">
              <DataList dense>
                {overview.requests.map((request) => (
                  <DataRow
                    key={request.id}
                    label={
                      <>
                        {request.type}
                        <span className="block text-small text-ardoise-600">
                          Demandée le {shortDate(request.requestedAt)} · réponse due le {shortDate(request.dueAt)}
                        </span>
                      </>
                    }
                    value={
                      /* Même correctif que le journal des notifications :
                       * 24 badges « Traitée » à 12,5 px en capitales sur
                       * cette seule page, alors que le statut d'une demande
                       * RGPD est ce qu'on vient vérifier (et que la loi
                       * donne un mois pour y répondre : « reçue » et
                       * « traitée » ne veulent pas dire la même chose). */
                      <StatusPill tone={privacyStatus(request.status).tone} label={privacyStatus(request.status).label} />
                    }
                  />
                ))}
              </DataList>
            </div>
          ) : null}
        </Block>

        <Block title="Supprimer mon compte" description="Ce qui peut l'être, quand, et ce qui ne peut pas — avec la raison.">
          {customer.status === "deletion_requested" ? (
            <div className="space-y-4">
              <Callout tone="warning" title="Demande enregistrée">
                {overview.erasure.blocked ? (
                  <ul className="list-disc space-y-1 pl-4">
                    {overview.erasure.reasons.map((reason) => (
                      <li key={reason}>{reason}</li>
                    ))}
                  </ul>
                ) : (
                  <p>
                    Votre compte sera anonymisé le{" "}
                    {overview.erasure.anonymiseAt ? shortDate(overview.erasure.anonymiseAt) : "dans trente jours"}. Une connexion d'ici
                    là annule la demande.
                  </p>
                )}
              </Callout>
              <form action={cancelErasureAction}>
                <Button type="submit" variant="secondary" size="sm">
                  Annuler ma demande de suppression
                </Button>
              </form>
            </div>
          ) : (
            <div className="space-y-4">
              <Callout tone="legal" title="Ce qui ne s'efface pas immédiatement">
                <ul className="list-disc space-y-1 pl-4">
                  {CLOSURE_KEEPS.map((item) => (
                    <li key={item.label}>
                      <strong className="font-semibold text-ardoise-900">{item.label} :</strong> {item.reason}
                    </li>
                  ))}
                </ul>
              </Callout>
              <p className="text-small leading-relaxed text-ardoise-700">
                Le geste lui-même se fait dans une fenêtre qui rappelle d&apos;abord ce qui reste en suspens, puis demande votre mot de
                passe. Ce n&apos;est pas une formalité : une session ouverte sur un poste partagé ne doit pas suffire à fermer un compte.
              </p>
              <DeleteAccount check={closure} pending={false} />
            </div>
          )}
        </Block>

        <div className="flex flex-wrap gap-4 text-small text-ardoise-600">
          <PortalLink href="/legal/notices" variant="quiet">
            Mentions légales et politique de confidentialité
          </PortalLink>
          <PortalLink href="/account/settings" variant="quiet">
            Compte et sécurité
          </PortalLink>
        </div>
      </div>
    </PortalPage>
  );
}
