import type { Metadata } from "next";
import { requireCustomer } from "@/portal/auth/guard";
import { attachGiftCardAction } from "@/portal/actions/wallet";
import { loyaltyFor, loyaltyMovementsFor, walletFor } from "@/portal/services/wallet";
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
  shortDate, plural } from "@/portal/ui/kit";
import { Feedback } from "@/portal/ui/feedback";
import { ProductThumb } from "@/portal/ui/pieces";
import { Button } from "@/shared/ui/button";
import { FieldShell, Input } from "@/shared/ui/field";

export const metadata: Metadata = { title: "Cagnotte" };
export const dynamic = "force-dynamic";

const VOUCHER_TONE = { active: "success", used: "slate", expired: "outline" } as const;
const VOUCHER_LABEL = { active: "Utilisable", used: "Utilisé", expired: "Expiré" } as const;
const REASON_LABEL = { order: "Commande remise", review: "Avis publié", adjust: "Ajustement", expire: "Expiration" } as const;

export default async function WalletPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams;
  const customer = await requireCustomer("/account/wallet");

  const wallet = walletFor(customer.id);
  const loyalty = loyaltyFor(customer.id);
  const movements = await loyaltyMovementsFor(customer.id, customer.email);

  return (
    <PortalPage
      /* Pas de surtitre : il portait « Cagnotte » au-dessus du titre
       * « Cagnotte ». Un surtitre qui répète le titre n'informe pas, il
       * occupe une ligne et fabrique un faux niveau de lecture. */
      title="Cagnotte"
      lead={
        <>
          Trois choses différentes, rangées ensemble parce qu'elles se dépensent au même endroit dans le panier. Chacune a sa règle,
          sa date et son historique : rien n'apparaît ici sans un fait qui le justifie.
        </>
      }
      actions={
        <>
          <StatusPill label={`${wallet.points} points`} tone="brass" />
          <StatusPill label={`${(wallet.giftCardBalanceCents / 100).toFixed(2).replace(".", ",")} € en cartes`} tone="outline" />
        </>
      }
    >
      <div className="space-y-6">
        <Feedback erreur={params.erreur} ok={params.ok} />

        <div className="grid gap-4 sm:grid-cols-3">
          <div className="portal-zone-key p-5">
            <p className="overline-on-zone">Points fidélité</p>
            <p data-typography-role="metric" className="mt-1 font-sans text-h2 tabular-nums text-ardoise-900">{wallet.points}</p>
            <p className="mt-1 text-small leading-relaxed text-ardoise-600">
              {loyalty.earned} gagnés · {loyalty.expired} expirés
            </p>
          </div>
          <div className="card-surface p-5">
            <p className="overline-on-zone">Bons</p>
            <p data-typography-role="metric" className="mt-1 font-sans text-h2 tabular-nums text-ardoise-900">
              <Money cents={wallet.activeVoucherCents} />
            </p>
            <p className="mt-1 text-small leading-relaxed text-ardoise-600">
              {plural(wallet.vouchers.filter((voucher) => voucher.state === "active").length, "bon utilisable", "bons utilisables")}
            </p>
          </div>
          <div className="card-surface p-5">
            <p className="overline-on-zone">Cartes cadeaux</p>
            <p data-typography-role="metric" className="mt-1 font-sans text-h2 tabular-nums text-ardoise-900">
              <Money cents={wallet.giftCardBalanceCents} />
            </p>
            <p className="mt-1 text-small leading-relaxed text-ardoise-600">{plural(wallet.giftCards.length, "carte rattachée", "cartes rattachées")}</p>
          </div>
        </div>

        {wallet.expiringSoon.length > 0 ? (
          <Callout tone="warning" title="Des points vont expirer">
            <ul className="space-y-1">
              {wallet.expiringSoon.map((entry) => (
                <li key={entry.at}>
                  {entry.points} points au {longDate(entry.at)}
                </li>
              ))}
            </ul>
            <p className="mt-1">Les points expirés ne sont pas remboursables : la date est annoncée à l'avance, pas cachée.</p>
          </Callout>
        ) : null}

        <Block title="Cartes cadeaux" description="Le solde affiché est réconcilié : solde initial plus mouvements enregistrés, ligne par ligne.">
          {wallet.giftCards.length === 0 ? (
            <p className="text-small leading-relaxed text-ardoise-700">
              Aucune carte rattachée à ce compte. Si vous en avez reçu une, saisissez son code ci-dessous : le solde apparaîtra
              immédiatement, sans attendre la prochaine commande.
            </p>
          ) : (
            <ul className="space-y-4">
              {wallet.giftCards.map((card) => (
                <li key={card.id} className="rounded-md border border-lin-300 p-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                    <p className="text-h4 font-semibold text-ardoise-900">
                      Carte · <span className="tabular-nums">{card.code}</span>
                    </p>
                    <p className="tabular-nums text-body font-semibold text-ardoise-900">
                      <Money cents={card.balanceCents} />
                      <span className="ml-2 text-small font-normal text-ardoise-500">sur {((card.initialCents) / 100).toFixed(2).replace(".", ",")} €</span>
                    </p>
                  </div>
                  <p className="mt-1 flex flex-wrap items-center gap-2 text-small text-ardoise-600">
                    <StatusPill label={card.reconciled ? "Solde réconcilié" : "Écart détecté"} tone={card.reconciled ? "success" : "danger"} />
                    <span>Émise le {shortDate(card.issuedAt)}</span>
                    {card.expiresAt ? <span>· valable jusqu'au {shortDate(card.expiresAt)}</span> : <span>· sans date d'expiration</span>}
                  </p>
                  <ul className="mt-3 space-y-1.5">
                    {card.transactions.map((transaction, index) => (
                      <li key={`${card.id}-${index}`} className="flex flex-wrap items-baseline justify-between gap-2 text-small text-ardoise-700">
                        <span>
                          {shortDate(transaction.at)} — {transaction.label}
                        </span>
                        <span className={`tabular-nums ${transaction.amountCents < 0 ? "text-bordeaux-800" : "text-sauge-700"}`}>
                          {transaction.amountCents > 0 ? "+" : ""}
                          <Money cents={transaction.amountCents} />
                        </span>
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          )}

          <form action={attachGiftCardAction} className="mt-5 flex flex-wrap items-end gap-3 border-t border-lin-200 pt-4">
            <div className="min-w-56 flex-1">
              <FieldShell id="code" label="Ajouter une carte cadeau" hint="Le code figure sur la carte ou dans l'e-mail d'achat.">
                <Input id="code" name="code" autoComplete="off" spellCheck={false} placeholder="MA-XXXXX-00" />
              </FieldShell>
            </div>
            <Button type="submit" variant="secondary" size="sm">
              Rattacher la carte
            </Button>
          </form>
          <div className="mt-3">
            <LegalNote spec="F-18">
              Une carte cadeau ne peut pas être « transférée » par simple saisie de code si elle est déjà rattachée à un autre
              compte : c'est une opération de service client, tracée. Aucune carte n'est émise depuis cet écran.
            </LegalNote>
          </div>
        </Block>

        <Block title="Bons" description="Un bon naît d'un fait : un geste commercial motivé, une compensation. Jamais d'une campagne.">
          {wallet.vouchers.length === 0 ? (
            <p className="text-small leading-relaxed text-ardoise-700">Aucun bon à ce jour.</p>
          ) : (
            <ul className="divide-y divide-lin-200">
              {wallet.vouchers.map((voucher) => (
                <li key={voucher.id} className="py-3.5 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                    <p className="text-body font-semibold text-ardoise-900">
                      {voucher.label} · <span className="tabular-nums">{voucher.code}</span>
                    </p>
                    <p className="tabular-nums text-body text-ardoise-900">
                      <Money cents={voucher.amountCents} />
                    </p>
                  </div>
                  <p className="mt-1 text-small text-ardoise-600">
                    <StatusPill label={VOUCHER_LABEL[voucher.state]} tone={VOUCHER_TONE[voucher.state]} /> Émis le {shortDate(voucher.issuedAt)} ·{" "}
                    {voucher.usedAt ? `utilisé le ${shortDate(voucher.usedAt)}${voucher.usedOrderRef ? ` (${voucher.usedOrderRef})` : ""}` : `valable jusqu'au ${shortDate(voucher.expiresAt)}`}
                  </p>
                  <p className="mt-1 text-small text-ardoise-700">Fondement : {voucher.basis}</p>
                </li>
              ))}
            </ul>
          )}
        </Block>

        <div className="grid gap-4 lg:grid-cols-2">
          {/* ══ L'HISTORIQUE DES MOUVEMENTS ═══════════════════════════════
           * La référence ne liste pas les points sur une ligne de texte : elle
           * les range en GRILLE, chaque mouvement ancré sur la photo du
           * produit qui l'a valu, avec un signe + ou − en pastille et la
           * date. On lit « +92 pts, côte de bœuf, 12 nov. » d'un regard.
           *
           * Les données viennent de `loyaltyMovementsFor` : la vue ne
           * recalcule ni les points, ni l'image, ni la date. */}
          <Block title="Historique des mouvements" description="Chaque ligne correspond à une commande remise, un avis publié ou une expiration.">
            {movements.length === 0 ? (
              <p className="text-small text-ardoise-700">Aucun point pour l'instant. Ils sont crédités à la remise de la commande.</p>
            ) : (
              <ul className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
                {movements.map((entry) => {
                  const positif = entry.points > 0;
                  return (
                    <li key={entry.id} className="flex items-start gap-3">
                      <ProductThumb
                        src={entry.image}
                        alt={entry.reason === "review" ? "Avis publié" : entry.label}
                        size={56}
                        fallback={positif ? "P" : "E"}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <p className="min-w-0 text-small font-semibold leading-snug text-ardoise-900">{entry.label}</p>
                          <span
                            aria-hidden="true"
                            className={`grid size-5 shrink-0 place-items-center rounded-full text-caption font-bold ${
                              positif ? "bg-sauge-700 text-lin-50" : "bg-ardoise-700 text-lin-50"
                            }`}
                          >
                            {positif ? "+" : "−"}
                          </span>
                        </div>
                        <p className="mt-0.5 text-small text-ardoise-700">
                          <span className={`font-semibold tabular-nums ${positif ? "text-sauge-700" : "text-ardoise-900"}`}>
                            {positif ? "+" : ""}
                            {entry.points} pts
                          </span>{" "}
                          · {shortDate(entry.at)}
                        </p>
                        {entry.expiresAt ? (
                          <p className="text-caption text-ardoise-700">Expire le {shortDate(entry.expiresAt)}</p>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Block>

          <Block title="La règle, en clair">
            <p className="text-small leading-relaxed text-ardoise-700">{wallet.rule}</p>
            <ul className="mt-3 space-y-2 text-small leading-relaxed text-ardoise-700">
              <li>· Les points ne sont pas une monnaie : ils ne s'achètent pas, ne se revendent pas, ne se convertissent pas en euros sur demande.</li>
              <li>· Un bon porte toujours son motif, consultable ici, et sa date d'expiration.</li>
              <li>· Une carte cadeau se réconcilie avec son journal : un écart serait visible, pas absorbé.</li>
            </ul>
            <div className="mt-3">
              <LegalNote spec="F-18 · R11">
                L'affichage du solde est la somme vérifiable des mouvements enregistrés. Aucun solde n'est saisi à la main, ici ni
                ailleurs dans la maison.
              </LegalNote>
            </div>
          </Block>
        </div>

        <Callout tone="info" title="Où ça se dépense">
          <p>
            Les points, les bons et les cartes cadeaux s'appliquent dans le panier de la vitrine, au moment du paiement. Le portail ne
            réserve rien : il affiche ce que vous avez, la boutique décide de l'imputation.
          </p>
          <div className="mt-2">
            <PortalLink href="/panier" variant="quiet">
              Ouvrir mon panier
            </PortalLink>
          </div>
        </Callout>
      </div>
    </PortalPage>
  );
}
