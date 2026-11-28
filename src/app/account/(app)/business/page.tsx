import type { Metadata } from "next";
import { requireCustomer } from "@/portal/auth/guard";
import { cancelTotpAction, confirmTotpAction, removeBusinessProfileAction, saveBusinessProfileAction, startTotpAction } from "@/portal/actions/business";
import { answerQuoteAction } from "@/portal/actions/account";
import { ROLE_LABEL, businessFor, invoiceModeFor, readiness, withdrawalApplies } from "@/portal/services/business";
import { QUOTE_STATUS_LABEL, quotesFor } from "@/portal/services/quotes";
import { requestQuoteAction } from "@/portal/actions/account";
import { pendingEnrolment, provisioningUri } from "@/portal/auth/totp";
import {
  Block,
  Callout,
  DataList,
  DataRow,
  LegalNote,
  PortalLink,
  PortalPage,
  StatusPill,
  longDate,
  shortDate,
} from "@/portal/ui/kit";
import { Feedback } from "@/portal/ui/feedback";
import { formatEuros } from "@/core/utils/format";
import { Button } from "@/shared/ui/button";
import { FieldShell, Input, Select, Textarea } from "@/shared/ui/field";

export const metadata: Metadata = { title: "Compte professionnel" };
export const dynamic = "force-dynamic";

const ROLE_IDS = Object.keys(ROLE_LABEL) as (keyof typeof ROLE_LABEL)[];

export default async function BusinessPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams;
  const customer = await requireCustomer("/account/business");

  const profile = businessFor(customer.id);
  const state = readiness(customer.id);
  const quotes = quotesFor(customer.id);
  const invoice = invoiceModeFor(customer.id);
  const withdrawal = withdrawalApplies(customer.id);
  const secret = pendingEnrolment(customer.id);

  return (
    <PortalPage
      title="Compte professionnel"
      lead={
        <>
          Un compte professionnel change trois choses : la facture (SIREN, numéro de commande, catégorie d'opération), le mode de
          règlement (comptant ou échéance après vérification de solvabilité) et la sécurité (double facteur obligatoire). Rien de tout
          cela n'est déduit d'une adresse e-mail : c'est ce formulaire, et lui seul, qui déclare l'activité.
        </>
      }
      actions={<StatusPill label={profile ? "Compte professionnel" : "Compte particulier"} tone={profile ? "brass" : "outline"} />}
    >
      <div className="space-y-6">
        <Feedback erreur={params.erreur} ok={params.ok} />

        {state.blocked && state.blockReason ? (
          <Callout tone="warning" title="Facturation professionnelle suspendue">
            <p>{state.blockReason}</p>
          </Callout>
        ) : null}

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
          <div className="space-y-4">
            <Block
              title={profile ? "Informations de facturation" : "Devenir un compte professionnel"}
              description="Ces mentions sont portées sur la facture. Elles ne modifient ni les prix affichés, ni la disponibilité."
            >
              <form action={saveBusinessProfileAction} className="space-y-4">
                <FieldShell id="companyName" label="Raison sociale" required>
                  <Input id="companyName" name="companyName" defaultValue={profile?.companyName ?? ""} autoComplete="organization" required />
                </FieldShell>

                <div className="grid gap-4 sm:grid-cols-2">
                  <FieldShell id="siren" label="SIREN" required hint="Neuf chiffres ; les espaces sont acceptés.">
                    <Input
                      id="siren"
                      name="siren"
                      defaultValue={profile?.siren ?? ""}
                      inputMode="numeric"
                      placeholder="123 456 789"
                      required
                    />
                  </FieldShell>
                  <FieldShell id="vatId" label="TVA intracommunautaire" hint="Facultative en franchise, exigée pour l'autoliquidation.">
                    <Input id="vatId" name="vatId" defaultValue={profile?.vatId ?? ""} placeholder="FR 12 345678901" />
                  </FieldShell>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <FieldShell id="role" label="Votre rôle dans les achats">
                    <Select id="role" name="role" defaultValue={profile?.role ?? "buyer"}>
                      {ROLE_IDS.map((role) => (
                        <option key={role} value={role}>
                          {ROLE_LABEL[role].label}
                        </option>
                      ))}
                    </Select>
                  </FieldShell>
                  <FieldShell id="poNumber" label="Numéro de commande interne (PO)" hint="Reporté sur chaque facture si renseigné.">
                    <Input id="poNumber" name="poNumber" defaultValue={profile?.poNumber ?? ""} />
                  </FieldShell>
                </div>

                <FieldShell
                  id="paymentTerms"
                  label="Mode de règlement"
                  hint="Le paiement à échéance demande une vérification de solvabilité effectuée par la maison."
                >
                  <Select id="paymentTerms" name="paymentTerms" defaultValue={profile?.paymentTerms ?? "card"}>
                    <option value="card">Carte, au comptant</option>
                    <option value="invoice">Facture, au comptant</option>
                    <option value="account">À échéance 30 jours (après vérification)</option>
                  </Select>
                </FieldShell>

                <p className="text-small leading-relaxed text-ardoise-600">
                  <strong className="font-semibold">{ROLE_LABEL[profile?.role ?? "buyer"].label}</strong> —{" "}
                  {ROLE_LABEL[profile?.role ?? "buyer"].detail}
                </p>

                <div className="flex flex-wrap items-center gap-3">
                  <Button type="submit" variant="primary">
                    {profile ? "Enregistrer les informations" : "Activer le compte professionnel"}
                  </Button>
                  <PortalLink href="/account/addresses" variant="quiet">
                    Adresse de livraison
                  </PortalLink>
                </div>
              </form>
              <div className="mt-4">
                <LegalNote spec="F-19 · R17">
                  Si l'adresse de livraison diffère du siège, elle figure en toutes lettres sur la facture : c'est le cas pour toute
                  livraison sur un chantier ou un second établissement. Elle se règle dans « Adresses ».
                </LegalNote>
              </div>
            </Block>

            <Block title="Double facteur" description="Obligatoire pour un compte professionnel : il protège la facturation, pas seulement la connexion.">
              {profile?.totpEnabledAt ? (
                <div className="space-y-2">
                  <p className="flex flex-wrap items-center gap-2 text-small text-ardoise-700">
                    <StatusPill label="Activé" tone="success" />
                    Depuis le {shortDate(profile.totpEnabledAt)}.
                  </p>
                  <p className="text-small leading-relaxed text-ardoise-700">
                    Le code à six chiffres vous est demandé pour chaque facture professionnelle et pour toute modification du profil
                    de facturation.
                  </p>
                </div>
              ) : secret ? (
                <div className="space-y-4">
                  <p className="text-small leading-relaxed text-ardoise-700">
                    Scannez ce code avec votre application d'authentification, puis saisissez le code à six chiffres qu'elle affiche.
                    L'enrôlement expire au bout de quinze minutes.
                  </p>
                  <div className="rounded-md border border-lin-300 p-3">
                    <p className="overline">Clé de provisionnement</p>
                    <p className="mt-1 break-all font-mono text-small text-ardoise-900">{secret}</p>
                    <details className="mt-2">
                      <summary className="flex min-h-11 cursor-pointer items-center text-small text-ardoise-600">URI otpauth (à copier dans l'application)</summary>
                      <p className="mt-1 break-all font-mono text-small text-ardoise-700">{provisioningUri(secret, customer.email)}</p>
                    </details>
                  </div>
                  <form action={confirmTotpAction} className="flex flex-wrap items-end gap-3">
                    <div className="w-40">
                      <FieldShell id="code" label="Code à six chiffres" required>
                        <Input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required />
                      </FieldShell>
                    </div>
                    <Button type="submit" variant="primary" size="sm">
                      Activer le double facteur
                    </Button>
                  </form>
                  <form action={cancelTotpAction}>
                    <Button type="submit" variant="link" size="sm">
                      Annuler l'enrôlement
                    </Button>
                  </form>
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="text-small leading-relaxed text-ardoise-700">
                    {profile
                      ? "Le double facteur n'est pas encore activé : la facture structurée ne peut pas être émise tant qu'il ne l'est pas."
                      : "Le double facteur devient obligatoire dès l'activation du compte professionnel."}
                  </p>
                  <form action={startTotpAction}>
                    <Button type="submit" variant="secondary" size="sm" disabled={!profile}>
                      Générer ma clé d'authentification
                    </Button>
                  </form>
                  {!profile ? (
                    <p className="text-small text-ardoise-600">Enregistrez d'abord les informations de facturation.</p>
                  ) : null}
                </div>
              )}
            </Block>
          </div>

          <div className="space-y-4">
            <Block title="Ce que portera la facture" tone="key">
              <DataList dense>
                <DataRow label="Format" value={invoice.structured ? "Facture électronique structurée" : "Facture lisible (PDF)"} />
                <DataRow label="Profil" value={invoice.eInvoiceProfile ?? "—"} hint={invoice.eInvoiceProfile ? "Factur-X / CII" : "Non applicable"} />
                <DataRow label="SIREN" value={invoice.siren ?? "—"} />
                <DataRow label="Catégorie d'opération" value={`${invoice.operationCategory} — livraison de biens`} />
                <DataRow label="Adresse de livraison" value="Portée sur la facture si différente du siège" />
                <DataRow label="E-reporting" value={invoice.eReportingOnly ? "Seul mode de transmission" : "Complémentaire"} />
              </DataList>
              <div className="mt-3">
                <LegalNote>{invoice.mention}</LegalNote>
              </div>
            </Block>

            {state.active ? (
              <Block title="État de préparation" description="Ce qui est prêt, et ce qui manque.">
                <ul className="space-y-2.5">
                  {state.checks.map((check) => (
                    <li key={check.label} className="flex items-start gap-2.5">
                      <span className={`mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-full text-caption font-bold ${check.ok ? "bg-sauge-100 text-sauge-700" : "bg-ocre-100 text-ocre-700"}`}>
                        {check.ok ? "✓" : "!"}
                      </span>
                      <span className="min-w-0 text-small leading-relaxed text-ardoise-700">
                        <strong className="font-semibold text-ardoise-900">{check.label}</strong>
                        <span className="block text-small text-ardoise-600">{check.detail}</span>
                      </span>
                    </li>
                  ))}
                </ul>

                {/* ── Ce que le contrôle de forme ne prouve PAS ──────────────
                  * GAP-20. Le SIREN et la TVA sont désormais éprouvés par leur
                  * clé de contrôle : une faute de frappe ne passe plus. Mais
                  * aucun annuaire n'est interrogé, et il faut le dire au-dessus
                  * de la signature, pas dans une note de bas de page : c'est
                  * cette information qui décide si le client peut nous
                  * facturer sans crainte.
                  *
                  * Le texte ne s'affiche que si le profil est actif : sur un
                  * formulaire vide, il n'y a rien à qualifier. */}
                <div className="mt-3">
                  <LegalNote>
                    <span className="font-semibold text-ardoise-900">Déclaratif, non vérifié.</span> Le SIREN et le
                    numéro de TVA sont contrôlés par leur clé (Luhn pour le SIREN, clé calculée depuis le SIREN pour la
                    France) : une erreur de saisie est donc refusée. En revanche, aucun registre public (INSEE SIRENE,
                    VIES) n&apos;est interrogé à ce jour — nous ne savons pas encore si l&apos;entreprise existe, est en
                    activité, ni si le numéro lui appartient. La facture portera ces numéros tels que vous les avez
                    déclarés : vérifiez-les avant la première commande.
                  </LegalNote>
                </div>
              </Block>
            ) : null}

            {/* ── Devis & commandes groupées (capture 11) ────────────────
              * Le geste qui manquait : un traiteur ne remplit pas un panier
              * de particulier pour 45 personnes, il demande un devis. Sans
              * ce bloc, la page décrivait le régime professionnel sans jamais
              * offrir ce que ce régime sert à obtenir. */}
            <span id="devis" />
            <Block
              title="Devis & commandes groupées"
              description="Un événement à servir ? Décrivez le besoin : l'atelier chiffre, et vous répondez quand le devis vous convient."
            >
              {quotes.length > 0 ? (
                <ul className="mb-5 space-y-2.5">
                  {quotes.map((quote) => (
                    <li key={quote.id} className="rounded-md border border-lin-200 p-3.5">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-small font-semibold text-ardoise-900">
                            {quote.id} — {quote.subject}
                          </p>
                          <p className="text-caption text-ardoise-600">
                            {quote.headcount} personne{quote.headcount > 1 ? "s" : ""} · le {longDate(quote.eventDate)}
                          </p>
                        </div>
                        <StatusPill
                          tone={quote.status === "quoted" ? "success" : quote.status === "declined" ? "outline" : "warning"}
                          label={QUOTE_STATUS_LABEL[quote.status]}
                        />
                      </div>
                      {quote.totalCents !== null ? (
                        <p className="mt-1.5 text-small text-ardoise-800">
                          Chiffrage proposé : <strong className="tabular-nums">{formatEuros(quote.totalCents)}</strong>
                        </p>
                      ) : (
                        <p className="mt-1.5 text-small text-ardoise-600">
                          Pas encore chiffré : l&apos;atelier répond sous deux jours ouvrés.
                        </p>
                      )}

                      {/* ── La réponse au devis (GAP-21) ──────────────────────
                        * Un devis chiffré qui ne pouvait pas recevoir de
                        * réponse montait jusqu'à « Devis prêt » et y restait
                        * pour toujours. Les deux gestes sont ici, sur le
                        * devis lui-même, avec la valeur portée par CHAQUE
                        * bouton : un seul formulaire, deux issues.
                        *
                        * Les deux boutons ont le même poids visuel. Un
                        * « Accepter » plein et un « Décliner » en lien
                        * discret ne proposeraient pas un choix, ils le
                        * suggéreraient. */}
                      {quote.status === "quoted" ? (
                        <form action={answerQuoteAction} className="mt-3 flex flex-wrap items-center gap-2.5">
                          <input type="hidden" name="reference" value={quote.id} />
                          <button
                            type="submit"
                            name="reply"
                            value="accepted"
                            className="inline-flex min-h-10 items-center justify-center rounded-md border border-ardoise-900 bg-ardoise-900 px-3.5 text-small font-semibold text-lin-50 transition-colors hover:bg-ardoise-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700"
                          >
                            Accepter le devis
                          </button>
                          <button
                            type="submit"
                            name="reply"
                            value="declined"
                            className="inline-flex min-h-10 items-center justify-center rounded-md border border-ardoise-900 bg-transparent px-3.5 text-small font-semibold text-ardoise-900 transition-colors hover:bg-ardoise-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700"
                          >
                            Décliner
                          </button>
                        </form>
                      ) : null}
                      {quote.status === "accepted" ? (
                        <p className="mt-2.5 text-caption text-ardoise-600">
                          Accepté{quote.answeredAt ? ` le ${shortDate(quote.answeredAt)}` : ""} — l&apos;atelier vous rappelle
                          pour arrêter le menu et le créneau.
                        </p>
                      ) : null}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mb-5 text-small leading-relaxed text-ardoise-700">
                  Aucune demande pour l&apos;instant. Un devis n&apos;engage rien : il chiffre, vous décidez ensuite.
                </p>
              )}

              <form action={requestQuoteAction} className="grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <FieldShell id="quote-subject" label="Intitulé" required hint="« Buffet d'entreprise », « Séminaire de décembre »…">
                    <Input id="quote-subject" name="subject" required maxLength={180} />
                  </FieldShell>
                </div>
                <FieldShell id="quote-headcount" label="Effectif" required hint="Nombre de personnes à servir.">
                  <Input id="quote-headcount" name="headcount" type="number" min={1} max={5000} required />
                </FieldShell>
                <FieldShell id="quote-date" label="Date de l'événement" required hint="Au moins un jour à l'avance.">
                  <Input id="quote-date" name="eventDate" type="date" required />
                </FieldShell>
                <div className="sm:col-span-2">
                  <FieldShell
                    id="quote-details"
                    label="Votre besoin"
                    required
                    hint="Découpes, produits, contraintes alimentaires, lieu de livraison : ce qui n'est pas dit ne sera pas chiffré."
                  >
                    <Textarea id="quote-details" name="details" rows={4} minLength={20} maxLength={2000} required />
                  </FieldShell>
                </div>
                <div className="sm:col-span-2">
                  <Button type="submit" variant="primary" size="lg">
                    Demander un devis sur-mesure
                  </Button>
                </div>
              </form>
            </Block>

            <Block title="Rétractation">
              <p className="text-small leading-relaxed text-ardoise-700">
                {withdrawal.applies
                  ? "Votre compte est un compte particulier : le délai de quatorze jours s'applique aux articles éligibles de chaque commande."
                  : withdrawal.reason}
              </p>
              <div className="mt-3">
                <LegalNote reference="art. L. 221-3 C. conso.">
                  La qualité de professionnel est celle du contrat, pas celle du moyen de paiement : elle s'apprécie au moment de la
                  commande, sur la base de ce profil.
                </LegalNote>
              </div>
            </Block>

            {profile ? (
              <Block title="Revenir au régime particulier">
                <p className="text-small leading-relaxed text-ardoise-700">
                  La suppression du profil professionnel retire le SIREN des factures suivantes et rétablit le droit de rétractation.
                  Les factures déjà émises ne changent pas.
                </p>
                <form action={removeBusinessProfileAction} className="mt-3 space-y-2">
                  <FieldShell id="confirm" label="Saisissez SUPPRIMER" required>
                    <Input id="confirm" name="confirm" autoComplete="off" spellCheck={false} required />
                  </FieldShell>
                  <Button type="submit" variant="destructive" size="sm">
                    Supprimer le profil professionnel
                  </Button>
                </form>
              </Block>
            ) : null}
          </div>
        </div>
      </div>
    </PortalPage>
  );
}
