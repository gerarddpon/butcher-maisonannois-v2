/**
 * Liste des commandes — filtrable, cherchable, triable, **sans JavaScript**.
 *
 * L'audit relève l'absence totale de filtre, de recherche et de tri. C'est
 * exact, et cela devenait gênant : avec quatorze commandes, retrouver « la
 * commande de Noël dernière » demandait de faire défiler et de lire des
 * numéros.
 *
 * Le parti pris reste celui du projet (`H6` : les formulaires fonctionnent sans
 * JavaScript) : un formulaire `GET` sur cette même page, des paramètres
 * d'URL lisibles (`?etat=en-cours&tri=montant`), un bouton « Filtrer »
 * explicite. Aucun état local, aucune requête réseau invisible, et l'adresse
 * obtenue se met en favori ou se partage.
 *
 * L'anatomie des cartes est aussi revue : chaque montant porte son étiquette,
 * les chiffres sont alignés en `tabular-nums`, et le créneau est séparé du lieu
 * — « 53,26 € / Solde dû 53,26 € / 31 oct. » ne permettait pas de savoir ce que
 * chaque nombre mesurait.
 */

import type { Metadata } from "next";
import Link from "next/link";
import { requireCustomer } from "@/portal/auth/guard";
import { filterAndSortOrders, ordersForCustomer, summarise } from "@/portal/services/orders";
import { invoicesForOrders } from "@/portal/services/documents";
import { formatEuros } from "@/core/utils/format";
import { Block, LegalNote, Money, PortalPage, StatusPill, plural, shortDate, storeLabel } from "@/portal/ui/kit";
import { Feedback } from "@/portal/ui/feedback";
import { PortalStatus } from "@/portal/ui/portal-status";
import { buttonClasses } from "@/shared/ui/button";
import { IconSearch } from "@/shared/ui/icons";

export const metadata: Metadata = { title: "Mes commandes" };
export const dynamic = "force-dynamic";

/* Libellés courts : dans un `<select>` de 200 px, « Toutes les commandes » et
 * « Sans suite (annulées, non retirées) » s'affichaient tronqués — un filtre
 * qu'on ne peut pas lire ne filtre pas. Le sens complet reste dans le titre du
 * champ et dans l'état vide. */
const STATES = [
  { value: "tous", label: "Toutes" },
  { value: "en-cours", label: "En cours" },
  { value: "terminees", label: "Terminées" },
  { value: "sans-suite", label: "Sans suite" },
] as const;

const SORTS = [
  { value: "recent", label: "Récentes d'abord" },
  { value: "ancien", label: "Anciennes d'abord" },
  { value: "montant", label: "Montant décroissant" },
] as const;

const PERIODS = [
  { value: "tous", label: "Tout l'historique" },
  { value: "30j", label: "30 jours" },
  { value: "12mois", label: "12 mois" },
] as const;

/** Barre de filtres : un `GET`, quatre paramètres, un bouton. */
function FilterBar({ params, total, shown }: { params: Record<string, string | undefined>; total: number; shown: number }) {
  const filtered = ["q", "etat", "tri", "periode"].some((key) => Boolean(params[key] && params[key] !== "tous" && params[key] !== "recent"));
  return (
    <form method="get" action="/account/orders" className="rounded-lg border border-lin-200 bg-white p-4 sm:p-5">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.1fr)]">
        <div>
          <label htmlFor="q" className="block text-small font-semibold text-ardoise-800">
            Numéro ou produit
          </label>
          <div className="relative mt-1">
            <IconSearch aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ardoise-500" />
            <input
              id="q"
              name="q"
              type="search"
              defaultValue={params.q ?? ""}
              placeholder="Une référence de commande ou un produit…"
              className="h-11 w-full rounded-control border border-lin-400 bg-white pl-9 pr-3 text-body text-ardoise-900 placeholder:text-ardoise-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700"
            />
          </div>
        </div>
        <div>
          <label htmlFor="etat" className="block text-small font-semibold text-ardoise-800">
            État
          </label>
          <select
            id="etat"
            name="etat"
            defaultValue={params.etat ?? "tous"}
            className="mt-1 h-11 w-full rounded-control border border-lin-400 bg-white px-3 text-body text-ardoise-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700"
          >
            {STATES.map((state) => (
              <option key={state.value} value={state.value}>
                {state.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="periode" className="block text-small font-semibold text-ardoise-800">
            Période
          </label>
          <select
            id="periode"
            name="periode"
            defaultValue={params.periode ?? "tous"}
            className="mt-1 h-11 w-full rounded-control border border-lin-400 bg-white px-3 text-body text-ardoise-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700"
          >
            {PERIODS.map((period) => (
              <option key={period.value} value={period.value}>
                {period.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="tri" className="block text-small font-semibold text-ardoise-800">
            Tri
          </label>
          <select
            id="tri"
            name="tri"
            defaultValue={params.tri ?? "recent"}
            className="mt-1 h-11 w-full rounded-control border border-lin-400 bg-white px-3 text-body text-ardoise-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700"
          >
            {SORTS.map((sort) => (
              <option key={sort.value} value={sort.value}>
                {sort.label}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <button
          type="submit"
          className="inline-flex min-h-11 items-center rounded-md bg-ardoise-900 px-4 text-small font-semibold text-lin-50 transition-colors hover:bg-ardoise-800"
        >
          Filtrer
        </button>
        {filtered ? (
          <Link href="/account/orders" className="inline-flex min-h-11 items-center text-small font-medium text-ardoise-800 underline decoration-lin-400 underline-offset-4 hover:text-bordeaux-700">
            Réinitialiser les filtres
          </Link>
        ) : null}
        {/* Le compte-rendu est dans la page, pas dans une annonce live : sans
          * JavaScript, il n'y a pas d'annonce à faire — seulement un résultat
          * lisible. */}
        <p aria-live="polite" className="text-small text-ardoise-600">
          {shown === total ? `${plural(total, "commande")} au total` : `${plural(shown, "commande")} sur ${total}`}
        </p>
      </div>
    </form>
  );
}

import { anchorId } from "@/core/http/anchor-id";
import { ProductThumb } from "@/portal/ui/pieces";

export default async function OrdersPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams;
  const customer = await requireCustomer("/account/orders");
  const orders = await ordersForCustomer(customer.email);
  const invoices = invoicesForOrders(orders.map((order) => order.reference));
  const allRows = await Promise.all(orders.map((order) => summarise(order)));

  const result = filterAndSortOrders(allRows, {
    state: (params.etat ?? "tous") as import("@/portal/services/orders").OrderFilterState,
    period: (params.periode ?? "tous") as import("@/portal/services/orders").OrderPeriod,
    sort: (params.tri ?? "recent") as import("@/portal/services/orders").OrderSort,
    query: (params.q ?? "").trim().toLowerCase(),
  });

  const { rows, groups, shown, total, filtered } = result;

  return (
    <PortalPage
      title="Vos commandes"
      lead="Chaque commande garde son détail : ce qui a été pesé, d'où vient la pièce, quel lot, quelle facture. C'est ce qui permet de traiter une réclamation sans vous demander de tout réexpliquer."
      actions={
        <Link
          href="/account/orders?etat=en-cours"
          className="inline-flex min-h-11 items-center gap-1.5 text-small font-medium text-ardoise-700 hover:text-bordeaux-700 hover:underline hover:decoration-laiton-500 hover:underline-offset-4"
        >
          <span aria-hidden="true">↻</span> Suivre un retrait
        </Link>
      }
    >
      <div className="space-y-7">
        <Feedback erreur={params.erreur} ok={params.ok} />

        {allRows.length === 0 ? (
          <Block title="Aucune commande" description="Vos commandes apparaîtront ici dès la première commande, avec ou sans compte.">
            <Link href="/boutiques" className="text-body text-ardoise-800 underline decoration-laiton-500 underline-offset-4">
              Choisir une boutique
            </Link>
          </Block>
        ) : (
          <FilterBar params={params} total={total} shown={shown} />
        )}

        {allRows.length > 0 && rows.length === 0 && (params.etat ?? "tous") === "en-cours" ? (
          <Block title="Aucune commande à retirer" description="Aucune commande n'est en cours de préparation ou d'attente au comptoir.">
            <Link href="/account/orders" className="text-body text-ardoise-800 underline decoration-laiton-500 underline-offset-4">
              Voir toutes mes commandes
            </Link>
          </Block>
        ) : null}
        {allRows.length > 0 && rows.length === 0 && (params.etat ?? "tous") !== "en-cours" ? (
          <Block title="Aucune commande ne correspond" description="Vos filtres sont peut-être trop étroits.">
            <Link href="/account/orders" className="text-body text-ardoise-800 underline decoration-laiton-500 underline-offset-4">
              Voir toutes mes commandes
            </Link>
          </Block>
        ) : null}

        {groups.map((group) =>
          group.items.length === 0 ? null : (
            <section key={group.title} aria-labelledby={anchorId(`g-${group.title}`)} className="space-y-3">
              <div>
                <h2 id={anchorId(`g-${group.title}`)} className="text-h3 text-ardoise-900">
                  {group.title}
                  <span className="ml-2 align-middle font-sans text-small font-normal text-ardoise-600">{plural(group.items.length, "commande")}</span>
                </h2>
                <p className="text-small text-ardoise-600">{group.hint}</p>
              </div>
              <ul className="space-y-2.5">
                {group.items.map((row) => {
                  const hasInvoice = invoices.some((invoice) => invoice.orderRef === row.reference);
                  return (
                    <li key={row.reference} className="card-interactive overflow-hidden">
                      <Link
                        href={`/account/orders/${row.reference}`}
                        className="block p-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700 sm:p-5"
                      >
                        {/* Vignette produit à gauche, comme la référence : sur une
                          * liste de commandes, c'est la pièce qu'on reconnaît en
                          * premier — le numéro ne dit rien de ce qu'on a acheté.
                          * `ProductThumb` dessine un médaillon quand la ligne n'a
                          * pas de photo, jamais un cadre vide. */}
                        <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
                          <div className="flex min-w-0 items-start gap-3.5">
                            <ProductThumb src={row.firstProductImage} alt="" size={56} className="shrink-0" />
                            <div className="min-w-0 space-y-1.5">
                            <p className="flex flex-wrap items-center gap-2">
                              <span className="text-h4 text-ardoise-900">{row.reference}</span>
                              {/* Écart A4 : dans une LISTE, l'état se balaye du
                                * regard — pastille compacte, capitales, fond
                                * opaque par état. La version `md` reste pour
                                * les en-têtes où l'état se lit comme une phrase. */}
                              <StatusPill label={row.status.label} tone={row.status.tone} size="sm" />
                              {hasInvoice ? <PortalStatus tone="outline">Facture</PortalStatus> : null}
                            </p>
                            {/* Lieu et créneau sur deux lignes distinctes : « Retrait ·
                              * Boutique de Sannois · Samedi 10h – 10h30 » se lisait
                              * comme une seule chaîne, et on cherchait l'heure. */}
                            <p className="text-small text-ardoise-700">
                              {row.mode === "pickup" ? "Retrait" : "Livraison"} · {storeLabel(row.storeName)}
                            </p>
                            <p className="text-small text-ardoise-700">{row.slotLabel}</p>
                            <p className="text-small text-ardoise-600">
                              {row.firstProductNames.join(" · ")}
                            </p>
                            {row.itemCount > row.firstProductNames.length ? (
                              <p className="mt-0.5 text-small text-ardoise-600">
                                +{row.itemCount - row.firstProductNames.length} autre(s)
                              </p>
                            ) : null}
                            </div>
                          </div>
                          <div className="shrink-0 space-y-0.5 text-right">
                            <p className="text-small text-ardoise-600">
                              Total <span className="text-body font-semibold tabular-nums text-ardoise-900">{formatEuros(row.totalCents)}</span>
                            </p>
                            {/* Une cagnotte imputée se voit ici aussi : sans
                              * cette ligne, la commande annonce « Réglée » sans
                              * dire comment, et le client qui compte ses
                              * débits carte ne retrouve pas le total. */}
                            {(row.walletCents ?? 0) > 0 ? (
                              <p className="text-small text-sauge-700">
                                Cagnotte imputée <span className="font-semibold tabular-nums">{formatEuros(row.walletCents ?? 0)}</span>
                              </p>
                            ) : null}
                            <p className="text-small text-ardoise-600">
                              {row.balanceDueCents > 0 ? (
                                <>
                                  Reste à régler <span className="font-semibold tabular-nums text-bordeaux-800">{formatEuros(row.balanceDueCents)}</span>
                                </>
                              ) : (
                                <span className="text-sauge-700">Réglée</span>
                              )}
                            </p>
                            <p className="text-small text-ardoise-600">Commandé le {shortDate(row.createdAt)}</p>
                          </div>
                        </div>
                      </Link>
                      {/* Réassort — disponible dès que les lignes existent, pas
                        * seulement après la remise : c'est justement avant la
                        * remise qu'on veut « la même chose la semaine prochaine ». */}
                      <div className="flex flex-wrap items-center gap-x-4 border-t border-lin-200 px-4 py-1 sm:px-5">
                        {/* Écart A3 — deux actions, une seule primaire.
                          * Dans la référence, « Recommander ces articles » est
                          * PLEIN (bordeaux) et à gauche, « Voir le détail »
                          * est au trait et à droite : c'est l'action qu'on
                          * répète d'une commande à l'autre qui porte la
                          * couleur, la consultation reste discrète. Les deux
                          * étaient en `secondary` — même poids, même filet,
                          * aucune hiérarchie, et l'œil ne savait pas par où
                          * commencer. */}
                        <Link
                          href={`/account/orders/${row.reference}/reorder`}
                          className={buttonClasses("primary", "sm")}
                        >
                          Recommander ces articles
                        </Link>
                        <Link
                          href={`/account/orders/${row.reference}`}
                          className={buttonClasses("secondary", "sm")}
                        >
                          Voir le détail
                        </Link>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          ),
        )}

        <LegalNote spec="F-02">
          Une action absente n'est jamais une erreur d'affichage : le détail de chaque commande indique, pour chaque geste
          impossible, la raison et l'étape suivante.
        </LegalNote>
      </div>
    </PortalPage>
  );
}
