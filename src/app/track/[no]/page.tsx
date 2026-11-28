import type { Metadata } from "next";
import Link from "next/link";
import { orderAccess } from "@/portal/auth/order-access";
import { requestOrderCodeAction, verifyOrderCodeAction, closeOrderAccessAction, statusAccessAction } from "@/portal/actions/orders";
import { hasLiveOtp } from "@/portal/auth/tokens";
import { previewWithdrawal } from "@/portal/services/withdrawals";
import { claimContext } from "@/portal/services/claims";
import { lotsForOrder } from "@/portal/data/traceability";
import { recallsForOrder } from "@/portal/services/recalls";
import { buildOrderView, findOrder } from "@/portal/services/orders";
import { invoicesForOrders, ensureInvoice } from "@/portal/services/documents";
import { ActionNote, Block, Callout, DataList, DataRow, Deadline, LegalNote, Money, PortalLink, PortalPage, StatusPill, Timeline, longDate, shortDate, storeLabel } from "@/portal/ui/kit";
import { Feedback } from "@/portal/ui/feedback";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { ResendCode } from "@/portal/ui/resend-code";
import { CodeInput } from "@/features/tracking/code-input";
import { CodeStepper } from "@/features/tracking/code-stepper";
import { TrackAdvantages } from "@/features/tracking/track-advantages";
import { masquerEmail } from "@/portal/ui/mask";
import { FieldShell, Input } from "@/shared/ui/field";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ no: string }> }): Promise<Metadata> {
  const { no } = await params;
  return { title: `Commande ${no.toUpperCase()}`, robots: { index: false, follow: false } };
}

/* ── Écran de SAISIE du code ──────────────────────────────────────────────
 *
 * Extrait du corps de la page pour une raison de fond, pas de style : ce
 * bloc était placé APRÈS le garde `access.level === "none"`, qui rend l'écran
 * de demande. Or, juste après l'envoi du code, l'accès n'est pas encore
 * accordé — c'est le code qui l'accordera. Le garde gagnait donc toujours,
 * et l'écran de saisie était **inatteignable** par le parcours normal : il
 * fallait taper `?etape=code` à la main dans l'URL. Le correctif précédent
 * (faire renvoyer `?etape=code` par l'action de demande) ne suffisait pas,
 * précisément pour cette raison.
 *
 * Ce composant est rendu AVANT le garde, dans la branche « accès non prouvé ».
 * Il ne lit rien de sensible : la référence est publique, et l'e-mail n'est
 * affiché que masqué.
 */
function SaisieCode({ reference, email, erreur, ok }: { reference: string; email: string; erreur?: string; ok?: string }) {
  return (
    <PortalPage eyebrow={`Commande ${reference}`} title="Saisir votre code" lead="Six chiffres reçus par e-mail. Ils ne fonctionnent que pour cette commande.">
      {/* Même grille que les captures 17 et 17.2 : le contenu à gauche, le
        * panneau des avantages à droite, qui passe dessous sous 1 024 px. */}
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start lg:gap-10">
        <div className="min-w-0 space-y-5">
        <Feedback erreur={erreur} ok={ok} />
        {/* ── Le plan en trois temps (capture 17.3) ─────────────────────
          * La capture dessine les étapes, elle ne les liste pas. Le composant
          * porte les deux : des disques reliés à l'écran, un `ol` dans le
          * document. On est à l'étape 2 — le code est parti, c'est à vous.
          *
          * Ce que le plan ne dit pas : ni SMS, ni autre canal. La maison n'a
          * pas de fournisseur ; promettre un canal qu'on ne peut pas tenir
          * serait exactement ce que l'incertitude déclarée interdit. */}
        <CodeStepper current={2} />

        <Callout tone="info" title="Où regarder">
          <p>
            Le code part à <strong className="font-semibold">{masquerEmail(email)}</strong> — l&apos;adresse
            utilisée à la commande. S&apos;il n&apos;arrive pas dans la minute, regardez dans les indésirables : nos messages
            en six chiffres y tombent souvent la première fois.
          </p>
        </Callout>

        {/* ── La carte de saisie (capture 17.3) ───────────────────────────
          * Un seul formulaire, et les DEUX actions côte à côte : « Ouvrir ma
          * commande » (principal) et « Recevoir un nouveau code » (secondaire).
          * À la capture, les deux sont dans la même carte, sur la même ligne :
          * renvoyer un code est la réponse évidente quand il n'est pas arrivé,
          * et la mettre à part en ferait une manœuvre cachée. */}
        <Block title="Saisir le code">
          <form action={verifyOrderCodeAction} className="space-y-4">
            <input type="hidden" name="reference" value={reference} />
            <div>
              <p className="mb-2 text-small font-semibold text-ardoise-900">
                Code à six chiffres <span className="text-danger-700" aria-hidden="true">*</span>
              </p>
              <CodeInput invalid={erreur === "code-invalide"} />
            </div>
            <p className="text-caption text-ardoise-600">Valable dix minutes, cinq essais.</p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Button type="submit" variant="primary" size="lg">
                Ouvrir ma commande
              </Button>
              <ResendCode reference={reference} />
            </div>
          </form>
        </Block>
        </div>
        <TrackAdvantages />
      </div>
    </PortalPage>

  );
}

/* ── « Un code vivant existe-t-il pour cette commande ? » ─────────────────
 *
 * L'écran de SAISIE ne doit s'ouvrir que si un code peut réellement être
 * saisi. Deux tentatives précédentes se sont cassées au même endroit, et
 * chacune a laissé une leçon :
 *
 *   1. Sans condition, `?etape=code` affichait la saisie à qui connaissait
 *      l'URL — un lien partagé suffisait, et la vérification d'identité
 *      déposait l'invité sur un champ qu'il n'avait jamais demandé.
 *   2. Avec un simple marqueur d'onglet (cookie « une demande a eu lieu »),
 *      la condition ne parlait pas de la vie du code : après dix minutes, le
 *      marqueur tenait encore et l'écran s'ouvrait sur un champ devenu
 *      invalide. Aligner la durée du cookie sur celle du code ne réglait que
 *      la moitié du problème, et faisait dépendre l'affichage d'un état
 *      navigateur au lieu de l'état réel.
 *
 * La bonne question n'est ni « a-t-on cliqué ? » ni « le cookie est-il
 * frais ? », mais « **y a-t-il un code en cours de validité pour cette
 * commande ?** » — c'est une donnée que le serveur possède déjà. On la lui
 * demande, et l'affichage suit la vérité métier au lieu de la deviner.
 */
async function codeVivant(reference: string): Promise<boolean> {
  const cmd = await findOrder(reference);
  if (!cmd) return false;
  return hasLiveOtp(cmd.customerEmail, cmd.reference);
}

export default async function TrackOrderPage({
  params,
  searchParams,
}: {
  params: Promise<{ no: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { no } = await params;
  const query = await searchParams;
  const reference = no.toUpperCase();
  const access = await orderAccess(reference);
  const etapeCode = query.etape === "code";

  /* ── Écran de SAISIE du code, testé AVANT toute répartition d'accès ─────
   *
   * Deux emplacements se sont révélés faux avant celui-ci, et il faut dire
   * pourquoi, parce que les deux erreurs se ressemblaient :
   *
   *   · Dans la branche `access.level === "none"` d'abord : l'invité qui a
   *     VÉRIFIÉ SON IDENTITÉ possède déjà un accès « statut », il n'entre
   *     donc jamais dans cette branche — et l'écran de saisie restait
   *     inatteignable pour lui, alors que c'est précisément le parcours
   *     normal (« Recevoir mon code » depuis l'écran de statut).
   *   · Après la répartition d'accès ensuite : un membre connecté tombait
   *     sur la saisie au lieu de sa commande.
   *
   * La condition qui reste est la seule qui vaille, et elle ne dépend pas de
   * QUI regarde mais de l'ÉTAT du code : on affiche la saisie si `?etape=code`
   * est demandé ET qu'un code vivant existe pour cette commande. Pas de code
   * vivant → l'écran de saisie n'a rien à saisir, et on retombe sur l'écran
   * de demande (ou de statut), ce qui est le comportement voulu.
   *
   * Un membre connecté n'a pas besoin de code : il est servi plus bas.
   */
  if (etapeCode && access.level !== "member" && (await codeVivant(reference))) {
    const cmd = await findOrder(reference);
    return (
      <SaisieCode
        reference={reference}
        email={cmd?.customerEmail ?? "votre adresse"}
        erreur={query.erreur}
        ok={query.ok}
      />
    );
  }

  /* ── Commande introuvable ou accès non prouvé : écran de demande ──────── */
  if (access.level === "none") {
    return (
      <PortalPage
        eyebrow={`Commande ${reference}`}
        title="Vérifier l'accès"
        lead="Pour afficher cette commande, nous devons nous assurer qu'elle est bien la vôtre. Deux moyens, selon ce que vous cherchez."
      >
        <div className="space-y-5">
          <Feedback erreur={query.erreur} ok={query.ok} />
          <Block title="Recevoir un code à six chiffres" description="Envoyé à l'adresse e-mail de la commande, valable dix minutes.">
            <form action={requestOrderCodeAction} className="space-y-3">
              <input type="hidden" name="reference" value={reference} />
              <Button type="submit" variant="primary">
                Envoyer le code
              </Button>
            </form>
            {/* TRK-02 — cette note n'est pas de la décoration : elle énonce un
              * droit (l'anti-énumération vous protège) et une garantie (la
              * réponse ne variera pas). Le plan est formel : la replier
              * pourquoi pas, l'amputer jamais. Elle reste donc intégralement
              * lisible, en accordéon natif (`details`) — sans JavaScript, et
              * dépliée d'office par les lecteurs d'écran qui la cherchent. */}
            <details className="mt-3 rounded-md bg-lin-100 px-3 py-2">
              <summary className="cursor-pointer text-caption font-semibold text-ardoise-800">
                Pourquoi le message est le même dans tous les cas
              </summary>
              <p className="mt-2 text-caption leading-relaxed text-ardoise-600">
                Aucun message n&apos;indique si la commande existe : la réponse est identique dans tous les cas. C&apos;est
                volontaire — sans cela, n&apos;importe qui pourrait deviner quels numéros correspondent à de vraies
                commandes. Vous pouvez donc saisir un numéro sans risque : rien ne dira s&apos;il est bon ou non, seul
                l&apos;e-mail de la commande recevra le code.
              </p>
            </details>
          </Block>
          <Block title="Vérifier avec mes coordonnées" description="Statut seul : de quoi savoir où en est la commande, sans dévoiler son contenu.">
            <form action={statusAccessAction} className="space-y-3">
              <input type="hidden" name="reference" value={reference} />
              <FieldShell id="identity" label="E-mail ou téléphone de la commande" required>
                <Input id="identity" name="identity" required autoComplete="email" />
              </FieldShell>
              <Button type="submit" variant="secondary">
                Voir le statut
              </Button>
            </form>
          </Block>
          <PortalLink href="/track" variant="quiet">
            Essayer un autre numéro
          </PortalLink>
        </div>
      </PortalPage>
    );
  }

  const order = access.order;
  const view = await buildOrderView(order);
  const recalls = recallsForOrder(order);
  const member = access.level === "member";

  /* ── Accès « statut » : on montre l'essentiel, et on propose le détail ── */
  if (access.level === "status") {
    return (
      <PortalPage
        eyebrow={`Commande ${order.reference}`}
        title={view.status.label}
        lead={view.status.hint}
        actions={<StatusPill label={order.mode === "pickup" ? "Retrait" : "Livraison"} tone="outline" />}
      >
        {/* Deux colonnes comme la capture 17.2 : la chronologie et le geste du
          * code à gauche, le panneau d'avantages à droite. Le panneau passe
          * dessous sous 1 024 px — c'est le statut qu'on est venu chercher. */}
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start lg:gap-10">
        <div className="min-w-0 space-y-5">
          <Feedback erreur={query.erreur} ok={query.ok} />
          {recalls.length > 0 ? (
            <Callout tone="danger" title="Avis de sécurité sur cette commande">
              <p>
                {recalls[0].recall.productName} — lot {recalls[0].recall.lotCode}. {recalls[0].recall.reason}
              </p>
            </Callout>
          ) : null}
          <Block title="Où en est la commande" tone="key">
            <Timeline
              steps={view.timeline.map((step) => ({
                label: step.label,
                hint: step.detail,
                at: step.at,
                state: step.state === "skipped" ? "done" : step.state,
              }))}
            />
            <p className="mt-4 text-small text-ardoise-700">
              {order.mode === "pickup" ? "Retrait" : "Livraison"} · {storeLabel(view.store?.name ?? order.storeName)}
              <span className="block text-small text-ardoise-600">{order.slotLabel}</span>
            </p>
          </Block>
          <Block title="Voir le détail" description="Contenu, lots, factures, réclamation et rétractation : un code à six chiffres vous est envoyé.">
            <form action={requestOrderCodeAction} className="space-y-3">
              <input type="hidden" name="reference" value={order.reference} />
              <Button type="submit" variant="primary">
                Recevoir mon code
              </Button>
            </form>
          </Block>
          <form action={closeOrderAccessAction}>
            <Button type="submit" variant="ghost" size="sm">
              Fermer cet accès
            </Button>
          </form>
        </div>
        <TrackAdvantages />
        </div>
      </PortalPage>
    );
  }

  /* ── Détail complet (membre ou invité vérifié) ────────────────────────── */
  const invoice = await ensureInvoice(order);
  const lots = lotsForOrder(order.lines, order.createdAt);
  const withdrawal = previewWithdrawal(order);
  const claim = claimContext(order);

  return (
    <PortalPage
      eyebrow={`Commande ${order.reference}`}
      title={view.status.label}
      lead={view.status.hint}
      actions={<StatusPill label={member ? "Compte connecté" : "Accès invité"} tone={member ? "success" : "outline"} />}
    >
      <div className="space-y-6">
        <Feedback erreur={query.erreur} ok={query.ok} />

        {recalls.length > 0 ? (
          <Callout tone="danger" title="Avis de sécurité">
            <p>
              {recalls[0].recall.productName} — lot {recalls[0].recall.lotCode}. Ne consommez pas ce produit, rapportez-le en boutique.
            </p>
          </Callout>
        ) : null}

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
          <Block title="Contenu et traçabilité" description="Ce qui a été pesé, d'où cela vient, jusqu'à quand le consommer.">
            <ul className="space-y-4">
              {lots.map((lot, index) => {
                const line = order.lines[index];
                return (
                  <li key={line.id} className="border-b border-lin-200 pb-3 last:border-0 last:pb-0">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <p className="text-body font-semibold text-ardoise-900">{lot.productName}</p>
                      <p className="text-body text-ardoise-900">
                        <Money cents={line.finalTotalCents ?? line.estimatedTotalCents} />
                      </p>
                    </div>
                    <p className="text-small text-ardoise-600">
                      {line.saleMode !== "weight" || (!line.realGrams && !line.estimatedGrams)
                        ? `${line.quantity} × ${((line.finalTotalCents ?? line.estimatedTotalCents) / Math.max(1, line.quantity) / 100).toFixed(2).replace(".", ",")} €`
                        : line.realGrams
                          ? `${(line.realGrams / 1000).toFixed(3).replace(".", ",")} kg pesés`
                          : `≈ ${((line.estimatedGrams ?? 0) / 1000).toFixed(2).replace(".", ",")} kg`}
                    </p>
                    <p className="mt-1 flex flex-wrap items-center gap-2 text-small text-ardoise-600">
                      <Badge tone="outline">Lot {lot.lotCode}</Badge>
                      <span>Découpe {shortDate(lot.cutDate)}</span>
                      {lot.bestBefore ? (
                        <>
                          <span aria-hidden="true" className="text-ardoise-300">·</span>
                          <span>À consommer jusqu'au {shortDate(lot.bestBefore)}</span>
                        </>
                      ) : null}
                    </p>
                    <p className="mt-1 text-small text-ardoise-600">
                      {lot.storage.fridge}
                    </p>
                    {lot.storage.freezer ? (
                      <p className="mt-1 text-small text-ardoise-600">
                        {lot.storage.freezer}
                      </p>
                    ) : null}
                    {lot.origin ? (
                      <p className="mt-0.5 text-small text-ardoise-600">
                        {lot.origin.country}
                        {lot.origin.region ? ` · ${lot.origin.region}` : ""}
                        {lot.origin.producer ? ` · ${lot.origin.producer}` : ""}
                      </p>
                    ) : null}
                    {lot.allergens.length > 0 ? (
                      <p className="mt-0.5 text-small text-ardoise-700">
                        Allergènes : {lot.allergens.map((allergen) => `${allergen.label} (${allergen.presence === "contains" ? "présent" : "traces"})`).join(", ")}
                      </p>
                    ) : null}
                  </li>
                );
              })}
            </ul>
            <DataList dense>
              <DataRow label="Total TTC" value={<Money cents={view.totals.totalCents} className="font-semibold text-ardoise-900" />} />
              <DataRow label="Arrhes" value={<Money cents={view.paidCents} />} />
              <DataRow label="Solde" value={view.balanceDueCents > 0 ? <Money cents={view.balanceDueCents} /> : "Réglé"} />
            </DataList>
          </Block>

          <div className="space-y-4">
            <Block title="La suite" tone="key">
              <Timeline
                steps={view.timeline.map((step) => ({
                  label: step.label,
                  hint: step.detail,
                  at: step.at,
                  state: step.state === "skipped" ? "done" : step.state,
                }))}
              />
              <p className="mt-3 text-small text-ardoise-700">
                {storeLabel(view.store?.name ?? order.storeName)}
                <span className="block text-small text-ardoise-600">{order.slotLabel}</span>
                {view.store?.phone ? <span className="block text-small text-ardoise-600">{view.store.phone}</span> : null}
              </p>
            </Block>

            <Block title="Mes recours">
              <div className="space-y-4">
                <div>
                  {withdrawal.open ? (
                    <PortalLink href={`/account/orders/${order.reference}/withdraw`}>Me rétracter</PortalLink>
                  ) : (
                    <ActionNote reason={withdrawal.closedReason ?? undefined} nextStep="La garantie de conformité de deux ans reste ouverte." />
                  )}
                </div>
                <div className="border-t border-lin-200 pt-3">
                  {claim.accepted ? (
                    <PortalLink href={`/account/orders/${order.reference}/claim`}>Signaler un problème</PortalLink>
                  ) : (
                    <ActionNote reason={claim.blockedReason ?? undefined} />
                  )}
                </div>
                <div className="border-t border-lin-200 pt-3">
                  {invoice ? (
                    <p className="text-small text-ardoise-700">
                      Facture {invoice.number} —{" "}
                      <Link href={`/track/${order.reference}/invoice`} className="underline decoration-laiton-500 underline-offset-4" prefetch={false}>
                        télécharger le XML
                      </Link>
                    </p>
                  ) : (
                    <p className="text-small text-ardoise-600">La facture sera émise à la remise.</p>
                  )}
                </div>
              </div>
            </Block>

            <Block title="Cet accès">
              <p className="text-small leading-relaxed text-ardoise-700">
                {member
                  ? "Vous êtes connecté à votre compte : cet accès couvre toutes vos commandes, pas seulement celle-ci."
                  : "Cet accès ne concerne que cette commande, et expire dans trente minutes. Aucun mot de passe n'est créé."}
              </p>
              <div className="mt-3 flex flex-wrap gap-3">
                {!member ? (
                  <form action={closeOrderAccessAction}>
                    <Button type="submit" variant="ghost" size="sm">
                      Fermer cet accès
                    </Button>
                  </form>
                ) : null}
                <PortalLink href="/account/register" variant="quiet">
                  Créer un compte (facultatif)
                </PortalLink>
              </div>
            </Block>
          </div>
        </div>

        <LegalNote spec="R6 / R7 / R8 / R9 / C-10">
          Lot, origine, conservation et allergènes proviennent du système de traçabilité de la boutique. L'accès invité donne les mêmes
          informations que l'accès membre, sur cette seule commande.
        </LegalNote>
        {withdrawal.handoverAt ? <Deadline at={withdrawal.windowEndsAt} label="Rétractation possible jusqu'au" /> : null}
      </div>
    </PortalPage>
  );
}
