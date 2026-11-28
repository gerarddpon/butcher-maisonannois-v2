import type { Metadata } from "next";
import Link from "next/link";
import { requireCustomer } from "@/portal/auth/guard";
import { CLAIM_STATUS_LABEL, REASONS, REMEDIES, claimsFor } from "@/portal/services/claims";
import { withdrawalsFor } from "@/portal/services/withdrawals";
import { walletFor } from "@/portal/services/wallet";
import { StatCard, StatusTable } from "@/portal/ui/pieces";
import { CheckCircle2 as IconCheckCircle, Inbox as IconInbox, Ticket as IconTicket } from "lucide-react";
import { Block, Callout, DataList, DataRow, LegalNote, Money, PortalLink, PortalPage, shortDate } from "@/portal/ui/kit";
import { Feedback } from "@/portal/ui/feedback";
import { PortalStatus } from "@/portal/ui/portal-status";
import { Button } from "@/shared/ui/button";

export const metadata: Metadata = { title: "Réclamations" };
export const dynamic = "force-dynamic";

export default async function SupportPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams;
  const customer = await requireCustomer("/account/support");
  const claims = claimsFor(customer.email);
  const withdrawals = withdrawalsFor(customer.email);

  /* Les quatre compteurs de tête. Calculés ici, à partir du service : la vue
   * n'a pas à savoir ce qu'est un dossier « ouvert ». */
  const openClaims = claims.filter((c) => c.status !== "resolved" && c.status !== "rejected");
  const resolvedClaims = claims.filter((c) => c.status === "resolved");
  /* « Avoirs disponibles » = les bons utilisables + les cartes cadeaux, c'est
   * à-dire tout ce qui se dépense au panier. On additionne depuis le service
   * du portefeuille, jamais depuis le rendu. */
  const wallet = walletFor(customer.id);
  const creditCents = wallet.activeVoucherCents + wallet.giftCardBalanceCents;

  return (
    <PortalPage
      /* Pas de lien « Retour aux commandes » au-dessus du titre : la page est
       * atteignable depuis la navigation du compte, qui reste visible à
       * gauche. Un retour placé AVANT le titre fait douter de ce qu'on va
       * lire — il suggère une page de second niveau qu'on aurait pu éviter
       * d'ouvrir. Les réclamations sont une destination, pas une annexe. */
      title="Mes réclamations & SAV"
      lead={
        <>
          Une réclamation porte toujours sur un article identifié par son lot : c'est ce qui nous permet de vérifier la chaîne
          jusqu'à l'atelier, et de vous répondre précisément.
        </>
      }
    >
      <div className="space-y-6">
        <Feedback erreur={params.erreur} ok={params.ok} />

        {/* ══ QUATRE CARTES, COMME LA RÉFÉRENCE ═════════════════════════════
         * La référence ouvre « Mes réclamations & SAV » sur quatre cartes :
         * dossiers en cours, dossiers résolus, avoirs disponibles, et une
         * carte d'action qui pousse « Nouveau problème ? ». Quatre nombres
         * qu'on lit d'un regard avant de lire une seule ligne de dossier.
         *
         * Les chiffres sont calculés ici, à partir du service — la vue ne
         * recompte rien. */}
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            icon={<IconInbox size={20} />}
            label="Dossiers en cours"
            value={openClaims.length}
            footnote={openClaims.length > 0 ? `${openClaims.length} dossier actif${openClaims.length > 1 ? "s" : ""}` : "Aucun dossier ouvert"}
            action={
              openClaims.length > 0 ? (
                <ul className="space-y-0.5 text-small text-ardoise-700">
                  {openClaims.slice(0, 2).map((c) => (
                    <li key={c.id} className="truncate">
                      {c.reference} · {REASONS.find((r) => r.key === c.reason)?.label ?? c.reason}
                    </li>
                  ))}
                </ul>
              ) : null
            }
          />
          <StatCard
            icon={<IconCheckCircle size={20} />}
            label="Dossiers résolus"
            value={resolvedClaims.length}
            footnote={`${resolvedClaims.length} dossier${resolvedClaims.length > 1 ? "s" : ""} clos`}
          />
          <StatCard
            tone="key"
            icon={<IconTicket size={20} />}
            label="Avoirs disponibles"
            value={<Money cents={creditCents} />}
            footnote="dans votre cagnotte"
            action={<PortalLink href="/account/wallet">Voir ma cagnotte</PortalLink>}
          />
          {/* La carte d'action n'est pas un cinquième chiffre : c'est le
           * geste. Elle porte un titre, une phrase et un bouton plein — la
           * référence fait exactement cela. */}
          <div className="flex flex-col rounded-lg border border-ardoise-900 bg-[var(--color-zone-100)] p-4 sm:p-5">
            <p className="text-small font-semibold uppercase tracking-[0.08em] text-ardoise-700">Action principale</p>
            <p className="mt-2 font-sans text-[1.25rem] leading-tight text-ardoise-900">Nouveau problème ?</p>
            {/* ── Ce bouton renvoyait vers la LISTE des commandes ────────
              * « Ouvrir une réclamation » menait à `/account/orders`, d'où
              * l'on rouvrait la commande, d'où « Signaler un problème »
              * ramenait ici : trois écrans, aucune action accomplie.
              *
              * Une réclamation se rattache TOUJOURS à une commande — le
              * produit n'en connaît pas d'autre forme. Le bouton mène donc
              * aux commandes qui peuvent réellement en porter une (remises),
              * et la phrase dit pourquoi. Ce n'est plus un cul-de-sac : la
              * liste atteinte ne contient que des commandes actionnables. */}
            <p className="mt-1 text-small leading-snug text-ardoise-700">
              Un dossier se rattache toujours à une commande remise. Choisissez-la dans votre liste.
            </p>
            <div className="mt-auto pt-3">
              <Link
                href="/account/orders?etat=terminees"
                className="inline-flex min-h-11 w-full items-center justify-center rounded-md bg-bordeaux-700 px-3 text-small font-semibold text-lin-50 transition-colors hover:bg-bordeaux-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ardoise-900"
              >
                Ouvrir une réclamation
              </Link>
            </div>
          </div>
        </div>

        {/* ══ LA TABLE DES DERNIÈRES DEMANDES ═══════════════════════════════
         * La référence range les dossiers dans une table à six colonnes.
         * C'est plus dense qu'une pile de cartes, et c'est comparable : la
         * colonne Statut se lit verticalement. Sur téléphone, `StatusTable`
         * replie la même information en fiches — aucune colonne perdue. */}
        {claims.length > 0 ? (
          <Block title="Mes dernières demandes">
            <StatusTable
              caption="Vos réclamations, de la plus récente à la plus ancienne"
              columns={[
                { key: "ref", label: "N° dossier" },
                { key: "order", label: "Commande" },
                { key: "product", label: "Produit" },
                { key: "reason", label: "Motif" },
                { key: "date", label: "Date" },
                { key: "status", label: "Statut" },
              ]}
              rows={claims.map((claim) => ({
                id: claim.id,
                cells: {
                  /* La référence mène au dossier : sans ce lien, la vue de la
                   * capture 7.3 restait inatteignable depuis la liste, et le
                   * seul moyen de lire un fil était de déplier l'accordéon
                   * au milieu des autres dossiers. */
                  ref: (
                    <Link
                      href={`/account/support/${claim.reference}`}
                      className="inline-flex min-h-6 items-center font-medium tabular-nums underline decoration-laiton-500 underline-offset-2 hover:decoration-bordeaux-700"
                    >
                      {claim.reference}
                    </Link>
                  ),
                  /* 17 px de haut pour un lien dans une cellule : sous le
                   * plancher de 24 px (WCAG 2.5.8 AA) que la suite mesure.
                   * On ne l'agrandit pas en police — on lui donne une cible
                   * en ligne de 24 px, sans casser l'alignement de la ligne
                   * de table. */
                  order: (
                    <Link
                      href={`/account/orders/${claim.orderRef}`}
                      className="inline-flex min-h-6 items-center underline decoration-laiton-500 underline-offset-2 hover:decoration-bordeaux-700"
                    >
                      {claim.orderRef}
                    </Link>
                  ),
                  product: claim.lotCode ? `Lot ${claim.lotCode}` : "—",
                  reason: REASONS.find((r) => r.key === claim.reason)?.label ?? claim.reason,
                  date: shortDate(claim.createdAt),
                  status: (
                    <span
                      className={`inline-flex rounded-full px-2 py-0.5 text-caption font-semibold ${
                        claim.status === "resolved"
                          ? "bg-sauge-100 text-sauge-800"
                          : claim.status === "rejected"
                            ? "bg-ardoise-100 text-ardoise-800"
                            : "bg-laiton-100 text-laiton-800"
                      }`}
                    >
                      {CLAIM_STATUS_LABEL[claim.status]}
                    </span>
                  ),
                },
              }))}
            />
          </Block>
        ) : null}

        {/* ══ C4 (DÉFAUT) — PAS DE DOSSIER DÉPLIÉ DANS LA LISTE ══════════════
          * Le rendu ajoutait, sous la table, QUATRE blocs de dossier complets
          * (REC-2026-0114, -0111, -0104, -0097) avec leur fil de discussion et
          * leur zone de réponse. La référence s'arrête au tableau.
          *
          * Ce n'était pas seulement une question de densité (3 852 px de page,
          * noté aussi en C4) : c'était un défaut de parcours. Chaque dossier
          * était rendu DEUX fois — une ligne cliquable dans la table, puis un
          * bloc déplié plus bas — avec deux zones de réponse au même fil. Le
          * client qui répondait depuis la liste écrivait dans un dossier dont
          * il ne voyait pas le statut, et le lien de la table menait à la même
          * conversation sous une autre forme.
          *
          * La navigation reste entière : la référence de chaque ligne mène au
          * dossier (capture 7.3), qui porte le fil, les pièces et le formulaire
          * de réponse. C'est là que la conversation vit, à un seul endroit.
          *
          * Une seule chose est conservée ici, parce qu'elle n'existe QUE sur
          * cet écran : l'état vide, avec le geste qui fait avancer.
          */}
        {claims.length === 0 ? (
          <Block title="Aucune réclamation" description="Vous pouvez en ouvrir une depuis le détail d'une commande remise.">
            <PortalLink href="/account/orders">Voir mes commandes</PortalLink>
          </Block>
        ) : null}

        <Block title="Rétractations" description="Une rétractation est un droit, pas une réclamation : elle n'a pas à être motivée ni acceptée.">
          {withdrawals.length === 0 ? (
            <p className="text-small text-ardoise-600">Aucune rétractation enregistrée.</p>
          ) : (
            <DataList dense>
              {withdrawals.map((withdrawal) => (
                <DataRow
                  key={withdrawal.id}
                  label={
                    <>
                      {withdrawal.reference} · commande {withdrawal.orderRef}
                      <span className="block text-small text-ardoise-600">
                        Accusé du {shortDate(withdrawal.submittedAt)} · remboursement dû le {shortDate(withdrawal.refundDueAt)}
                      </span>
                    </>
                  }
                  value={<Money cents={withdrawal.amountCents} />}
                />
              ))}
            </DataList>
          )}
        </Block>

        <Callout tone="legal" title="Si le désaccord persiste">
          <p>
            La médiation de la consommation est gratuite pour vous (art. L. 612-1 C. conso.). Vous pouvez aussi saisir la DGCCRF
            (SignalConso) ou la juridiction compétente. Aucune de ces démarches ne dépend de notre accord.
          </p>
        </Callout>

        <LegalNote spec="F-10 / R18 / R19">
          Délai de réponse : deux jours ouvrés pour un premier retour. La garantie légale de conformité reste ouverte deux ans à
          compter de la remise, indépendamment du délai qualité du rayon.
        </LegalNote>
      </div>
    </PortalPage>
  );
}
