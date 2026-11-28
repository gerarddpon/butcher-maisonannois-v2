import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireCustomer } from "@/portal/auth/guard";
import { CLAIM_STATUS_LABEL, REASONS, REMEDIES, claimByReference, creditAmountFor } from "@/portal/services/claims";
import { findOrder, lineTotalCents, productShotOf } from "@/portal/services/orders";
import { replyToClaimAction } from "@/portal/actions/support";
import { Block, Callout, DataList, DataRow, LegalNote, Money, PortalLink, PortalPage, longDate, shortDate } from "@/portal/ui/kit";
import { Feedback } from "@/portal/ui/feedback";
import { PortalStatus } from "@/portal/ui/portal-status";
import { Button } from "@/shared/ui/button";
import { FieldShell, Textarea } from "@/shared/ui/field";
import { Check, Clock, MessageSquare, X } from "lucide-react";

export const metadata: Metadata = { title: "Dossier de réclamation", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

/* ══ LE DOSSIER — LA VUE MANQUANTE DE LA CAPTURE 7.3 ═══════════════════════
 * `7.3.Reclamation_details` montre un écran qui n'existait pas : la liste des
 * réclamations (`/account/support`) dépliait chaque dossier en accordéon dans
 * la liste, et l'on ne pouvait nulle part voir un dossier SEUL, avec son fil
 * de discussion à sa taille, son suivi d'étapes et sa carte de résolution.
 *
 * Ce que la capture montre, et qui manquait :
 *
 *   · **le suivi en quatre étapes** — Dossier reçu · Analyse de l'atelier ·
 *     Solution proposée · Clôture du dossier — avec l'étape courante marquée
 *     et les suivantes en retrait (grisées, pas cachées) : un client qui ne
 *     voit que trois étapes se demande si le processus s'arrête là ;
 *   · **la carte de résolution** — solution retenue, avoir, date de validité,
 *     et le téléchargement du justificatif, grisé tant que rien n'est émis ;
 *   · **le fil** — messages client / atelier, avec l'horodatage et l'auteur ;
 *   · **l'en-tête de commande juste au-dessus du détail** : de quoi retrouver
 *     l'article et le lot sans quitter la page.
 *
 * Les états sont tous écrits : reçue, en cours d'examen, résolue (avec avoir),
 * refusée (avec motif), et clôturée sans avoir. Aucun n'est déduit du client.
 */
const STEPS = [
  { key: "received", label: "Dossier reçu", hint: "Nous avons enregistré votre demande." },
  { key: "under_review", label: "Analyse de l'atelier", hint: "Le lot et les photos sont vérifiés." },
  { key: "proposal", label: "Solution proposée", hint: "La boutique vous répond avec une solution." },
  { key: "closed", label: "Clôture du dossier", hint: "Le dossier est clos, les pièces restent consultables." },
] as const;

export default async function ClaimDetailPage({ params, searchParams }: {
  params: Promise<{ ref: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { ref } = await params;
  const query = await searchParams;
  const customer = await requireCustomer(`/account/support/${ref}`);
  const claim = claimByReference(ref);
  /* Un dossier d'autrui n'est pas un 404 : il n'existe pas pour vous. */
  if (!claim || claim.email !== customer.email) notFound();

  const order = await findOrder(claim.orderRef);
  const line = order?.lines.find((candidate) => candidate.id === claim.lineId);
  const shot = line ? await productShotOf(line.slug, line.image) : null;
  const open = claim.status === "received" || claim.status === "under_review";
  const rejected = claim.status === "rejected";

  /* La position dans le suivi se déduit du statut, jamais de l'écran. */
  const reached = claim.status === "received" ? 0 : claim.status === "under_review" ? 1 : claim.status === "resolved" ? 3 : 2;
  /* ── Les dates d'étape, quand elles existent ─────────────────────────────
   * `history` porte chaque passage, horodaté. On lit la date de la DERNIÈRE
   * occurrence d'une étape (un dossier peut repasser par l'analyse). Si une
   * étape franchie n'a pas d'entrée — dossier antérieur à l'ajout du champ —
   * on n'affiche **aucune date** : une date déduite de `updatedAt` serait un
   * mensonge sur le moment où l'étape a eu lieu. */
  const stepAt = (key: (typeof STEPS)[number]["key"]): string | null => {
    const hits = (claim.history ?? []).filter((entry) => entry.step === key);
    return hits.length ? hits[hits.length - 1].at : null;
  };
  /* L'avoir n'est émis que si la solution le prévoit ET que le dossier est
   * résolu : une carte « avoir » vide sur un dossier ouvert ferait croire à un
   * paiement en route. */
  /* Le montant vient de la règle PARTAGÉE avec la route du PDF, et — quand la
   * boutique l'a arrêté — de la donnée du dossier. Un écran ne recalcule pas
   * un montant : il l'affiche. Le calcul local qui vivait ici annonçait le
   * prix de la ligne (50,00 €) là où le fil et le PDF disaient 12,80 €. */
  const creditCents = line ? creditAmountFor(claim, lineTotalCents(line)) : (claim.creditCents ?? 0);

  return (
    <PortalPage
      eyebrow="Réclamations"
      back={{ href: "/account/support", label: "Retour aux réclamations" }}
      title={`Dossier de réclamation : ${claim.reference}`}
      lead={
        <>
          Commande <Link href={`/account/orders/${claim.orderRef}`} className="underline decoration-laiton-500 underline-offset-2 hover:decoration-bordeaux-700">{claim.orderRef}</Link>
          {line ? <> · {line.name}</> : null}
        </>
      }
    >
      <div className="space-y-5">
        <Feedback erreur={query.erreur} ok={query.ok} />

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <PortalStatus tone={claim.status === "resolved" ? "success" : rejected ? "danger" : claim.status === "under_review" ? "info" : "warning"}>
            {CLAIM_STATUS_LABEL[claim.status]}
          </PortalStatus>
          <p className="text-small text-ardoise-600">Ouvert le {longDate(claim.createdAt)} · mis à jour le {longDate(claim.updatedAt)}</p>
        </div>

        {/* ── L'en-tête de commande, comme le bandeau sombre de la capture ── */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md bg-ardoise-900 px-4 py-3 text-lin-50">
          <p className="text-small">
            Commande <span className="font-semibold">{claim.orderRef}</span>
            {order?.createdAt ? <> · {longDate(order.createdAt)}</> : null}
          </p>
          <Link href={`/account/orders/${claim.orderRef}`} className="text-small font-semibold underline decoration-laiton-500 underline-offset-4 hover:decoration-lin-50">
            Voir la commande
          </Link>
        </div>

        <div className="grid gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
          {/* ══ COLONNE GAUCHE — la demande et le fil ══════════════════════ */}
          <div className="space-y-5">
            <Block title="Détail de la demande">
              <div className="flex items-start gap-3">
                {shot ? (
                  /* eslint-disable-next-line @next/next/no-img-element -- vignette de 64 px, déjà optimisée par la source */
                  <img src={shot} alt="" width={64} height={64} className="size-16 shrink-0 rounded-xs object-cover" />
                ) : (
                  <span aria-hidden="true" className="size-16 shrink-0 rounded-xs bg-lin-100" />
                )}
                <div className="min-w-0">
                  <p className="text-body font-medium text-ardoise-900">{line?.name ?? "Article de la commande"}</p>
                  <p className="text-small text-ardoise-600">
                    Lot : {claim.lotCode ?? "—"}{order?.createdAt ? ` · commandé le ${shortDate(order.createdAt)}` : ""}
                  </p>
                </div>
              </div>
              <DataList dense>
                <DataRow label="Motif" value={REASONS.find((reason) => reason.key === claim.reason)?.label ?? claim.reason} />
                <DataRow label="Solution demandée" value={REMEDIES.find((remedy) => remedy.key === claim.remedy)?.label ?? claim.remedy} />
                {claim.photos && claim.photos.length > 0 ? (
                  <DataRow label="Photos jointes" value={`${claim.photos.length} ${claim.photos.length > 1 ? "pièces" : "pièce"}`} />
                ) : null}
              </DataList>
              <div className="mt-3 rounded-md bg-lin-50 p-3">
                <p className="text-small font-semibold text-ardoise-900">Description</p>
                <p className="mt-1 whitespace-pre-line text-small leading-relaxed text-ardoise-800">{claim.message}</p>
              </div>
            </Block>

            {/* ── LE FIL, avec l'auteur et l'heure ──────────────────────── */}
            <Block
              title="Fil de discussion avec l'atelier"
              description={open ? "Chaque message est transmis à l'atelier ; la réponse s'affiche ici." : "Le dossier est clos : le fil reste consultable."}
            >
              {/* ══ D4 — L'AVATAR EST HORS DE LA BULLE ══════════════════════
                * Le fil avait déjà le bon squelette (atelier à gauche en clair,
                * client à droite en ardoise) mais les messages se lisaient
                * comme des blocs plats : l'auteur n'était qu'une mention de
                * 12,5 px dans le coin d'un rectangle, et rien ne distinguait
                * « qui parle » avant de lire.
                *
                * La référence pose un avatar CIRCULAIRE À L'EXTÉRIEUR de la
                * bulle — à droite pour la cliente, à gauche pour l'atelier —
                * et c'est ce qui donne au fil sa lecture en conversation :
                * l'œil suit une colonne de visages, pas une colonne de boîtes.
                *
                * Deux choix d'implémentation, tous deux volontaires :
                *   · **pas d'image de personne.** Le projet n'a ni portrait de
                *     la cliente, ni photo d'équipe : une photo d'inconnu
                *     inventerait une personne. L'avatar porte donc une
                *     INITIALE (celle du compte, celui qui est connecté) et un
                *     pictogramme d'atelier — deux identités distinctes,
                *     reconnaissables sans jamais prétendre à un visage.
                *   · `aria-hidden` : le nom de l'auteur reste écrit dans la
                *     bulle. L'avatar illustre, il n'informe pas seul.
                */}
              <ol className="space-y-3">
                {claim.messages.map((message) => {
                  const fromStore = message.author === "store";
                  return (
                    <li key={message.id} className={fromStore ? "flex items-start gap-2.5" : "flex flex-row-reverse items-start gap-2.5"}>
                      <span
                        aria-hidden="true"
                        className={
                          fromStore
                            ? "grid size-8 shrink-0 place-items-center rounded-full bg-[var(--color-zone-150)] text-ardoise-900"
                            : "grid size-8 shrink-0 place-items-center rounded-full bg-ardoise-800 text-caption font-semibold text-lin-50"
                        }
                      >
                        {fromStore ? (
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M3 20.5V9.5l2.5-1.6V6.2a1.2 1.2 0 0 1 2.4 0v.8h8.2V6.2a1.2 1.2 0 0 1 2.4 0v1.7L21 9.5v11Z" />
                            <path d="M7 20.5v-3.2h10v3.2" />
                            <path d="M9.6 12.4h.9m3 0h.9" />
                          </svg>
                        ) : (
                          (customer.firstName?.[0] ?? "V").toUpperCase()
                        )}
                      </span>
                      <div className={fromStore ? "max-w-[85%] rounded-md rounded-tl-none border border-lin-200 bg-white px-3 py-2" : "max-w-[85%] rounded-md rounded-tr-none bg-ardoise-800 px-3 py-2 text-lin-50"}>
                        <p className={fromStore ? "text-caption font-semibold text-ardoise-700" : "text-caption font-semibold text-lin-200"}>
                          {fromStore ? "L'atelier" : "Vous"} · {longDate(message.at)}
                        </p>
                        <p className="portal-conversation mt-1 whitespace-pre-line text-small leading-relaxed">{message.body}</p>
                      </div>
                    </li>
                  );
                })}
              </ol>

              {open ? (
                <form action={replyToClaimAction} className="mt-4 space-y-3">
                  <input type="hidden" name="claimId" value={claim.id} />
                  <input type="hidden" name="retour" value={`/account/support/${claim.reference}`} />
                  <FieldShell id="reply" label="Ajouter un message">
                    <Textarea id="reply" name="message" rows={3} placeholder="Précisez votre demande…" required minLength={2} className="portal-conversation" />
                  </FieldShell>
                  <Button type="submit" variant="secondary" size="sm">Envoyer</Button>
                </form>
              ) : (
                <p className="mt-4 flex items-center gap-2 text-small text-ardoise-600">
                  <MessageSquare aria-hidden="true" size={16} /> Ce dossier est clos. Pour un nouveau problème, ouvrez une réclamation depuis
                  {" "}<Link href={`/account/orders/${claim.orderRef}/claim`} className="underline decoration-laiton-500 underline-offset-2">la commande {claim.orderRef}</Link>.
                </p>
              )}
            </Block>
          </div>

          {/* ══ COLONNE DROITE — le suivi et la résolution ═════════════════ */}
          <div className="space-y-5">
            <Block title="Suivi de statut">
              <ol className="space-y-0">
                {STEPS.map((step, index) => {
                  const done = index <= reached || (index === 2 && reached === 3);
                  const current = index === reached;
                  const isRejectedStep = rejected && index === reached;
                  return (
                    <li key={step.key} className="relative flex gap-3 pb-4 last:pb-0">
                      {index < STEPS.length - 1 ? (
                        <span aria-hidden="true" className={`absolute left-[13px] top-7 h-[calc(100%-1.25rem)] w-0.5 ${done && !current ? "bg-ardoise-800" : "bg-lin-300"}`} />
                      ) : null}
                      <span
                        aria-hidden="true"
                        className={`relative z-10 grid size-7 shrink-0 place-items-center rounded-full border-2 ${
                          isRejectedStep
                            ? "border-danger-700 bg-danger-100 text-danger-700"
                            : done
                              ? "border-ardoise-900 bg-ardoise-900 text-lin-50"
                              : "border-lin-400 bg-white text-ardoise-400"
                        }`}
                      >
                        {isRejectedStep ? <X size={14} strokeWidth={2.5} /> : done ? <Check size={14} strokeWidth={2.5} /> : index === 1 ? <Clock size={13} /> : null}
                      </span>
                      <div className="min-w-0 pb-1">
                        <p className={`text-small ${current ? "font-semibold text-ardoise-900" : done ? "font-medium text-ardoise-800" : "text-ardoise-500"}`}>
                          {isRejectedStep ? "Dossier refusé" : step.label}
                        </p>
                        <p className="text-caption leading-snug text-ardoise-600">
                          {isRejectedStep ? "La boutique a répondu ; le motif est ci-dessous." : done || current ? step.hint : "À venir."}
                        </p>
                        {(() => {
                          const at = stepAt(step.key);
                          if (!at) return null;
                          /* ── « En cours » n'est PAS « dernière étape datée » ─
                           * Bug corrigé ici, vu à l'écran : sur un dossier
                           * résolu, la ligne « Clôture du dossier » portait
                           * « 1 nov. 2026 · étape en cours ». La clôture
                           * n'est jamais en cours — elle est faite.
                           *
                           * Une étape est EN COURS quand elle est la dernière
                           * atteinte ET que le dossier attend encore quelque
                           * chose. Un dossier résolu ou refusé n'attend plus
                           * rien : aucune de ses étapes ne peut être « en
                           * cours », la dernière est un aboutissement. */
                          const enCours = current && !isRejectedStep && open && claim.status !== "resolved";
                          return (
                            <p className="mt-0.5 text-caption text-ardoise-700">
                              {shortDate(at)}
                              {enCours ? " · étape en cours" : null}
                            </p>
                          );
                        })()}
                      </div>
                    </li>
                  );
                })}
              </ol>
            </Block>

            <Block title="Carte de résolution">
              <DataList dense>
                <DataRow
                  label="Résolution"
                  value={
                    claim.status === "resolved"
                      ? REMEDIES.find((remedy) => remedy.key === claim.remedy)?.label ?? claim.remedy
                      : rejected
                        ? "Refusée"
                        : "En attente"
                  }
                />
                <DataRow label="Avoir" value={creditCents > 0 ? <Money cents={creditCents} /> : <span className="text-ardoise-500">0,00 €</span>} />
                <DataRow label="Validité" value={creditCents > 0 ? "12 mois à compter de l'émission" : "—"} />
              </DataList>

              {creditCents > 0 ? (
                /* ══ L'AVOIR EXISTE, LE BOUTON LE TÉLÉCHARGE ═══════════════
                 * Il était grisé faute de document (GAP-01). Il pointe
                 * maintenant sur `/support/[ref]/avoir`, qui rend un PDF réel
                 * — et qui refuse (404 / 409) si le dossier n'est pas résolu
                 * ou si la solution n'est pas pécuniaire. Le bouton ne décide
                 * pas ce qu'il a le droit de produire : la route le décide. */
                <div className="mt-3 space-y-2">
                  <a
                    href={`/account/support/${claim.reference}/avoir`}
                    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md border border-ardoise-900 bg-white px-3.5 text-small font-semibold text-ardoise-900 transition-colors hover:bg-lin-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700"
                  >
                    Télécharger mon avoir PDF
                  </a>
                  <PortalLink href="/account/wallet">Voir ma cagnotte</PortalLink>
                </div>
              ) : (
                /* Sans avoir : le bouton est DÉSACTIVÉ, pas absent — il montre
                 * ce qu'on obtiendra un jour, et son explication évite qu'un
                 * lecteur d'écran annonce une action qui ne fait rien.
                 * `replacement` est le cas particulier : la solution existe
                 * mais elle n'est pas pécuniaire, donc il n'y aura jamais
                 * d'avoir, et le texte le dit au lieu de laisser espérer. */
                <p className="mt-3">
                  <button
                    type="button"
                    disabled
                    aria-describedby="avoir-attente"
                    className="inline-flex min-h-11 items-center justify-center rounded-md border border-lin-300 bg-lin-100 px-3.5 text-small font-semibold text-ardoise-500"
                  >
                    Télécharger mon avoir PDF
                  </button>
                  <span id="avoir-attente" className="mt-1.5 block text-caption text-ardoise-600">
                    {claim.status === "resolved"
                      ? "La solution retenue est un remplacement : elle ne donne pas lieu à un avoir."
                      : "Disponible dès que la solution est arrêtée et l'avoir émis."}
                  </span>
                </p>
              )}
            </Block>

            {rejected ? (
              <Callout tone="danger" title="Motif du refus">
                <p>{claim.rejectionReason ?? "La boutique a refusé la demande et n'a pas saisi de motif. Écrivez-nous : un refus sans motif ne clôt rien."}</p>
                <p className="pt-1">
                  Le refus ne ferme ni la garantie légale de conformité (deux ans), ni la médiation (art. L. 612-1 C. conso.).
                </p>
              </Callout>
            ) : null}

            <LegalNote spec="F-10 / R18 / R19">
              Une réponse est apportée sous deux jours ouvrés. Les pièces (lot, photos, échanges) restent consultables après la clôture : c&apos;est
              ce qui permet de vérifier la chaîne jusqu&apos;à l&apos;atelier.
            </LegalNote>
          </div>
        </div>
      </div>
    </PortalPage>
  );
}
