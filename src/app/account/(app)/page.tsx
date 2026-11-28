/**
 * Vue d'ensemble de l'espace client.
 * ────────────────────────────────────────────────────────────────────────────
 * L'ordre de lecture est celui du rendu :
 *
 *   1. « Où en suis-je ? » — les repères disponibles (commandes, solde, factures
 *      déjà émises et fidélité) ; un indicateur à zéro n'est pas inventé.
 *   2. « Qu'est-ce qui arrive ensuite ? » — le prochain retrait/livraison, son
 *      créneau, le solde associé et le laissez-passer QR s'il est pertinent.
 *   3. « Qu'est-ce qu'il reste à régler ou à consulter ? » — le détail du solde
 *      et les documents de compte, sans recomposer les données d'un service.
 *   4. « Vos préférences » — les préférences d'atelier,
 *      le statut de fidélité et son critère.
 *   5. « Et si je veux autre chose ? » — les accès rapides, avec leurs compteurs.
 *
 * Ce que cette page refuse : recalculer un prix (`H4`), empiler des tuiles sans
 * hiérarchie, et afficher un montant sans dire ce qu'il paie.
 */

import * as React from "react";
import Link from "next/link";
import {
  Briefcase,
  CalendarRange,
  ChefHat,
  FileText,
  ShoppingBag,
  Wallet,
} from "lucide-react";
import { requireCustomer } from "@/portal/auth/guard";
import { recallsForOrder } from "@/portal/services/recalls";
import { buildOrderView } from "@/portal/services/orders";
import { portalOrdersForCustomer, portalStoreInfo } from "@/portal/services/portal-orders";
import { invoicesForOrders } from "@/portal/services/documents";
import { claimsFor } from "@/portal/services/claims";
import { withdrawalsFor } from "@/portal/services/withdrawals";
import { depositsSummary, depositLedger } from "@/portal/services/deposits";
import {
  Block,
  Callout,
  DataList,
  DataRow,
  LegalNote,
  Money,
  PortalLink,
  PortalPage,
  Stat,
  StatStrip,
  Tile,
  TileGrid,
  Timeline,
  longDate,
  shortDate,
  storeLabel, plural } from "@/portal/ui/kit";
import { subscriptionsFor, viewOf } from "@/portal/services/subscriptions";
import { walletFor } from "@/portal/services/wallet";
import { preferencesFor } from "@/portal/services/butchery";
import type { ButcheryPreference } from "@/portal/data/store";
import { reviewsFor } from "@/portal/services/reviews";
import { businessFor } from "@/portal/services/business";
import { loyaltyFor } from "@/portal/services/loyalty";
import { passIsRelevant, pickupPassFor } from "@/portal/services/pickup-pass";
import { Feedback } from "@/portal/ui/feedback";
import { buttonClasses } from "@/shared/ui/button";
import { PassZoom } from "@/portal/ui/pass-zoom";
import { ChangeFulfilmentDialog } from "./orders/[no]/change-fulfilment-dialog";
import { availableOrderChangeSlotsFromRepositories, slotChoiceValue } from "@/portal/services/order-slots";
import { PortalStatus } from "@/portal/ui/portal-status";
import { env } from "@/core/config/env";
import { formatEuros } from "@/core/utils/format";
import { IconColdChain, IconPhone, IconPickup } from "@/shared/ui/icons";

export const dynamic = "force-dynamic";

const STEPS = ["Commande reçue", "En préparation", "Prête", "Retirée"] as const;

const phoneHref = `tel:${env.brand.phone.replace(/\s/g, "")}`;

/** « samedi 31 octobre » — le jour compte plus que le millésime sur un retrait. */
const dayFormatter = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long" });
const dayDate = (value: string | Date): string => dayFormatter.format(typeof value === "string" ? new Date(value) : value);

/** « Retrait — 9 h 30 à 10 h » → « 9 h 30 à 10 h ». On garde l'heure, on jette le mot. */
const slotTime = (label: string): string => label.replace(/^[^—·–]*[—·–]\s*/, "").trim() || label;

/**
 * Une préférence d'atelier se raconte en une ligne, pas en huit champs : c'est
 * ce que le boucher lit à l'écran de préparation, dans cet ordre — épaisseur,
 * parage, désossage, ficelage, conditionnement. On ne montre que ce qui est
 * renseigné : « 3 cm, parée, sous vide » vaut mieux que six cases vides.
 */
const preferenceSummary = (preference: ButcheryPreference): string => {
  const parts = [
    preference.thicknessMm ? `${preference.thicknessMm} mm` : null,
    preference.trim,
    preference.boneless ? "désossée" : null,
    preference.roastTying !== "non ficelée" ? preference.roastTying : null,
    preference.packaging,
    preference.bonesForStock ? "os pour le fond" : null,
  ].filter((part): part is string => Boolean(part));
  return parts.join(", ");
};

export default async function DashboardPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams;
  const customer = await requireCustomer();
  const orders = await portalOrdersForCustomer(customer.email);
  const claims = claimsFor(customer.email);
  const withdrawals = withdrawalsFor(customer.email);
  const invoices = invoicesForOrders(orders.map((order) => order.reference));
  const deposits = depositsSummary(orders);
  const ledger = depositLedger(orders);

  /* Vagues S6/S7 : les compteurs de la vue d'ensemble viennent des mêmes
   * services que les écrans détaillés — jamais d'un chiffre recalculé ici. */
  const subscriptions = await Promise.all(subscriptionsFor(customer.id).map((subscription) => viewOf(subscription)));
  const wallet = walletFor(customer.id);
  const butcheryPreferences = await preferencesFor(customer.id);
  const mine = reviewsFor(customer.id);
  const business = businessFor(customer.id);

  const live = orders.filter((order) => !["collected", "closed", "cancelled", "no_show"].includes(order.status));
  /* Le « prochain » retrait est celui dont le créneau arrive le plus tôt, pas
   * celui de la commande la plus récemment passée : les deux ordres coïncident
   * tant que les commandes sont créées dans l'ordre de leurs créneaux, et
   * divergent dès qu'une commande ancienne attend encore son créneau. Trier par
   * date de créneau rend le titre vrai par construction — l'écran ne promet
   * « votre prochain retrait » que sur un rendez-vous qui n'est pas dépassé
   * par un autre. Les commandes sans créneau lisible passent en dernier. */
  const slotAt = (order: (typeof orders)[number]): number => {
    const at = new Date(order.slotDate).getTime();
    return Number.isNaN(at) ? Number.POSITIVE_INFINITY : at;
  };
  const bySlot = [...live].sort((a, b) => slotAt(a) - slotAt(b));
  const next = bySlot[0] ?? orders[0] ?? null;
  const selectedStore = next ? await portalStoreInfo(next.storeId) : undefined;
  const view = next ? await buildOrderView(next, { claims, withdrawals, invoices, store: selectedStore }) : null;
  const recalls = live.flatMap((order) => recallsForOrder(order));
  const pendingBalance = ledger.filter((line) => line.status === "due");
  const pendingTotal = pendingBalance.reduce((sum, line) => sum + line.amountCents, 0);

  const loyalty = loyaltyFor(customer, orders);
  const payments = view ? view.payments : [];
  const lastPayment = payments.length > 0 ? payments[payments.length - 1] : null;

  /* Le laissez-passer n'est calculé que s'il sert : pas de QR sur une commande
   * remise, et pas de génération d'image inutile à chaque affichage. */
  const pass = view && passIsRelevant(view.order) && view.order.mode === "pickup" ? await pickupPassFor(view.order) : null;

  /* Écart F1 — le déplacement du créneau se fait DEPUIS LE TABLEAU DE BORD.
   * Les créneaux ne sont calculés que si la commande les autorise
   * (`change_fulfilment.available`, la même porte que le détail de commande :
   * préparation non commencée, créneau pas encore passé) ET que le laissez-
   * passer est encore pertinent. Deux règles, une seule source. */
  const changeableSlots =
    view && view.entitlements.items.change_fulfilment.available
      ? await availableOrderChangeSlotsFromRepositories(view.order)
      : [];

  const stepIndex = next
    ? ["confirmed", "paid_deposit", "pending_payment"].some((status) => next.status === status)
      ? 0
      : ["in_preparation", "weighed"].some((status) => next.status === status)
        ? 1
        : next.status === "ready" || next.status === "shipped"
          ? 2
          : 3
    : 0;

  /* L'atelier : ce que l'équipe relit avant de préparer. On montre ce qui est
   * réellement enregistré, et rien d'autre — une préférence vide ne s'invente
   * pas. */
  const workbench = [
    customer.allergens.filter((allergen) => allergen.toLowerCase() !== "aucune").join(", ") || null,
    customer.allergyNotes || null,
    customer.butcheryNotes || null,
    ...butcheryPreferences.slice(0, 3).map(preferenceSummary),
  ].filter((line): line is string => Boolean(line));

  return (
    <PortalPage
      title={`Votre maison, ${customer.firstName}`}
      lead="Vos commandes, vos documents et vos préférences d'atelier. Tout ce que la maison sait de vous est ici, et rien d'autre."
    >
      <div className="space-y-6">
        <Feedback erreur={params.erreur} ok={params.ok} />

        {/* ── 0. Repères disponibles, avant tout le reste ─────────────────
          * Mesuré à 390 × 844 : sans cette rangée, « Solde à régler au
          * retrait » commençait à 1 643 px — deux écrans sous la ligne de
          * flottaison — alors que c'est la deuxième question qu'on se pose en
          * ouvrant son compte. Le hero du prochain retrait, lui, occupe 1 119 px
          * d'affilée et repousse tout ce qui suit.
          *
          * La rangée passe donc en tête, et le hero garde son rôle : il raconte
          * le rendez-vous, la rangée dit où l'on en est. Aucune donnée n'est
          * recalculée ici : chaque indicateur affiché vient du même service que
          * son écran détaillé (jamais un chiffre recomposé pour l'affichage).
          *
          * La rangée varie selon les données : commandes en cours et factures
          * n'apparaissent que lorsqu'elles existent; solde et fidélité restent
          * qualifiés plutôt que remplacés par des zéros sans contexte. */}
        <section aria-labelledby="reperes">
          <h2 id="reperes" className="sr-only">
            Où vous en êtes
          </h2>
          <StatStrip>
            {live.length > 0 ? (
              <Stat
                href="/account/orders"
                label={live.length > 1 ? "Commandes en cours" : "Commande en cours"}
                value={live.length}
                detail={
                  view
                    ? `${view.order.mode === "pickup" ? "Retrait" : "Livraison"} ${shortDate(view.order.slotDate)}`
                    : "Suivre l'avancement"
                }
              />
            ) : null}

            {pendingTotal > 0 ? (
              <Stat
                href="/account/deposits"
                label="Reste à régler au retrait"
                value={<Money cents={pendingTotal} />}
                /* Les quatre lignes du ledger portent toutes le même libellé
                 * (« Solde à régler au retrait ») et se distinguent par leur
                 * commande : « 4 sommes » ne disait donc rien d'utile. Ce qui
                 * aide, c'est *sur combien de commandes* se répartit la dette. */
                detail={`sur ${plural(pendingBalance.length, "commande")}`}
                tone="attention"
              />
            ) : (
              <Stat
                href="/account/deposits"
                label="Reste à régler au retrait"
                value="Rien"
                detail="Tout est réglé"
                tone="clear"
              />
            )}

            {invoices.length > 0 ? (
              <Stat
                href="/account/documents"
                label={invoices.length > 1 ? "Factures disponibles" : "Facture disponible"}
                value={invoices.length}
                detail="Archives et justificatifs"
              />
            ) : null}

            {/* La cagnotte n'est pas une somme : elle est faite de points et de
              * bons, qui ne s'additionnent pas. On montre donc les points — la
              * monnaie de fidélité, la seule qui ne varie pas de nature — et le
              * détail des bons reste dans la page dédiée. Afficher un total en
              * euros demanderait un taux de conversion que le service ne
              * fournit pas : le fabriquer ici serait un prix recalculé (H4). */}
            <Stat
              href="/account/wallet"
              /* « 150 points » en corps de titre serif donnait un nombre trois
               * fois plus large que le « 2 » et le « 3 » des tuiles voisines :
               * la rangée n'avait plus d'échelle commune. La valeur redevient un
               * nombre seul, l'unité passe dans le libellé — comme sur les trois
               * autres tuiles, où « € », « commandes » et « factures » sont
               * toujours hors du chiffre. */
              label="Points de fidélité"
              value={wallet.points}
              detail={
                wallet.activeVoucherCents > 0
                  ? `Dont ${formatEuros(wallet.activeVoucherCents)} en bons`
                  : "Aucun avoir en attente"
              }
            />
          </StatStrip>
        </section>

        {recalls.length > 0 ? (
          <Callout tone="danger" title="Un avis de sécurité concerne l'une de vos commandes">
            <p>
              {recalls[0].recall.productName} — lot {recalls[0].recall.lotCode}. Ne consommez pas ce produit.
            </p>
            <Link href="/account/safety" className="font-semibold underline underline-offset-2">
              Voir l'avis complet
            </Link>
          </Callout>
        ) : null}

        {customer.status === "deletion_requested" ? (
          <Callout tone="warning" title="Suppression demandée">
            <p>
              Votre demande est enregistrée.{" "}
              <Link href="/account/privacy" className="font-semibold underline underline-offset-2">
                Voir ce qui la retient, et l'annuler
              </Link>
              .
            </p>
          </Callout>
        ) : null}

        {/* ── 1. Le prochain retrait ───────────────────────────────────────── */}
        {view ? (
          /* ══ LE KRAFT CONTIENT LE QR ═══════════════════════════════════════
           * Le QR était une carte blanche DÉTACHÉE à droite, sur le fond de
           * page : deux surfaces, deux bords, et un laissez-passer qui se
           * lisait comme un encart voisin plutôt que comme la pièce de CETTE
           * commande. Or c'est exactement ce qu'il est : le code qui ouvre le
           * retrait annoncé à gauche, pour ce créneau-là.
           *
           * La référence les tient dans un même cadre kraft. Le QR y devient
           * une carte blanche INTÉRIEURE — il reste détachable visuellement
           * (blanc sur beige), mais il appartient au bloc. Une phrase le dit
           * au comptoir : c'est le laissez-passer de ce retrait.
           *
           * `items-stretch` et non `items-start` : la carte blanche du QR
           * prend la hauteur de la colonne, elle ne flotte plus au milieu du
           * vide sur les grands écrans.
           */
          <section className="portal-zone-key p-4 sm:p-5" aria-labelledby="prochain-retrait">
            {/* ── La colonne du laissez-passer n'existe QUE s'il existe ──────
              * La grille était figée à `minmax(0,1fr) 248px`, c'est-à-dire à
              * deux colonnes quoi qu'il arrive. Or `pass` vaut `null` dès que
              * le retrait n'est plus d'actualité (commande annulée, réglée,
              * livrée) : la colonne de droite restait alors réservée et VIDE,
              * et la colonne de gauche s'arrêtait à 248 px du bord.
              *
              * Mesuré avant correction, commande annulée à 1 280 px : la carte
              * de gauche s'arrêtait à 800 px au lieu de 864 px utiles.
              *
              * Deux colonnes s'il y a un laissez-passer, une seule sinon —
              * décidé par la donnée, pas par un point de rupture d'écran. */}
            <div
              className={`grid gap-4 lg:items-stretch ${
                pass ? "lg:grid-cols-[minmax(0,1fr)_248px]" : "lg:grid-cols-1"
              }`}
            >
              {/* Colonne gauche : l'en-tête du retrait, le solde, la frise. */}
              <div className="min-w-0">
              <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0 space-y-1.5">
                <p className="overline-on-zone">{view.order.mode === "pickup" ? "Votre prochain retrait" : "Votre prochaine livraison"}</p>
                <h2 id="prochain-retrait" className="text-h3 leading-tight text-ardoise-900">
                  {/* La date reste d'un seul tenant, et l'heure aussi : sur
                    * 390 px, le titre se cassait après « samedi 31 » — le
                    * lecteur voyait « samedi 31 / octobre · 10h00 – 10h30 »,
                    * deux informations séparées au lieu d'une. Un retrait est
                    * un rendez-vous : la date et l'heure se lisent ensemble.
                    *
                    * `nowrap` sur la date ne peut pas déborder : la plus longue
                    * (« mercredi 30 septembre ») mesure 21 caractères, soit
                    * ~230 px en text-h3 — la colonne utile en fait 330. */}
                  {/* Sur 360 px, la date et l'heure ne tiennent pas sur une
                    * ligne : « samedi 31 octobre · 10h00 – 10h30 » mesure
                    * 345 px en text-h3 pour 320 utiles, et le titre débordait
                    * de 15 px hors de l'écran. On empile donc les deux
                    * informations — mais chacune d'un seul tenant, et jamais
                    * coupées par le séparateur : une date, puis son heure. */}
                  <span className="block whitespace-nowrap sm:inline">{dayDate(view.order.slotDate)}</span>
                  <span className="block whitespace-nowrap sm:inline">
                    <span className="hidden sm:inline">{"\u00a0·\u00a0"}</span>
                    {slotTime(view.order.slotLabel)}
                  </span>
                </h2>
                <p className="text-small text-ardoise-700">
                  {view.order.mode === "pickup" ? (
                    <IconPickup aria-hidden="true" className="mr-1 inline size-4" />
                  ) : (
                    <IconColdChain aria-hidden="true" className="mr-1 inline size-4" />
                  )}
                  {storeLabel(view.store?.name ?? view.order.storeName)}
                  <span className="px-1.5 text-ardoise-300" aria-hidden="true">
                    ·
                  </span>
                  Commande {view.order.reference}
                  <span className="px-1.5 text-ardoise-300" aria-hidden="true">
                    ·
                  </span>
                  {view.status.label}
                </p>
                {view.order.readyAt ? (
                  <p className="text-small text-ardoise-700">Prête depuis le {longDate(view.order.readyAt)} — en chambre froide, à votre nom.</p>
                ) : null}
              </div>
              <PortalStatus tone={view.balanceDueCents > 0 ? "warning" : "success"}>
                {view.balanceDueCents > 0 ? `${formatEuros(view.balanceDueCents)} à régler` : "Réglée"}
              </PortalStatus>
            </div>

            {/* Ordre mobile : ce qu'il faut faire (payer) → la pièce à montrer
              * (le QR) → l'explication (la frise). Mesuré sur 390 px : la frise
              * passait avant le bouton, et le laissez-passer arrivait après
              * deux écrans de défilement — au moment où on en a besoin, on est
              * déjà au comptoir. */}
            <div className="mt-5 space-y-5">
              <div className="space-y-4">
                {view.balanceDueCents > 0 ? (
                  <div className="rounded-md border border-lin-300 bg-white p-4">
                    {/* Écart F3 : « En préparation » existait (93 × 16 px) mais
                      * avec un fond `rgba(0,0,0,0)` — du texte nu. L'état perdait
                      * sa mise en évidence au moment précis où il rassure : la
                      * commande avance. `PortalStatus` porte la pastille, le ton
                      * vient du statut, jamais d'une décision d'écran.
                      *
                      * Il est posé en tête de la carte BLANCHE, en haut à
                      * droite, comme la référence — pas dans le kraft, où il
                      * concurrencerait le sur-titre du retrait. */}
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <p className="text-small font-semibold text-ardoise-900">
                        {formatEuros(view.balanceDueCents)} à régler {view.order.mode === "pickup" ? "au retrait" : "à la livraison"}
                      </p>
                      <PortalStatus tone={view.status.tone}>{view.status.label}</PortalStatus>
                    </div>
                    <p className="mt-1 text-small leading-relaxed text-ardoise-600">
                      {view.order.deposit ? `Arrhes de ${formatEuros(view.order.deposit.amountCents)} déjà versées, déduites de ce montant. ` : ""}
                      Réglable sur place par carte ou en espèces
                      {lastPayment ? `, comme le ${longDate(lastPayment.createdAt)}` : ""}. Le montant définitif est celui du pesage,
                      imprimé sur le ticket.
                    </p>
                    {/* ══ F1 — DEUX GESTES, PAS UN ═════════════════════════
                      * La référence pose sous le montant une action primaire
                      * pleine (« Payer et suivre la commande ») et une action
                      * au trait (« Modifier le créneau »). Le rendu n'avait que
                      * la première, et changer son créneau de retrait exigeait
                      * d'ouvrir la commande — alors que c'est la deuxième
                      * question qu'on se pose devant « samedi 31 octobre,
                      * 10h00 – 10h30 ».
                      *
                      * Les deux gestes sont ici, dans l'ordre de la référence :
                      * payer/suivre d'abord (bordeaux plein), modifier ensuite
                      * (contour). Le second ouvre le MÊME dialogue que le
                      * détail de commande — même règle de disponibilité, mêmes
                      * créneaux, même action serveur. Aucune logique dupliquée.
                      *
                      * Quand le créneau n'est plus modifiable (commande prête,
                      * créneau passé), le bouton cède la place à rien : la
                      * référence ne promet pas un geste impossible, et le détail
                      * de la commande dit pourquoi (`ActionNote`).
                      */}
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <Link
                        href={`/account/orders/${view.order.reference}`}
                        className={buttonClasses("primary", "sm")}
                      >
                        Payer et suivre la commande
                      </Link>
                      {view.entitlements.items.change_fulfilment.available ? (
                        <ChangeFulfilmentDialog
                          reference={view.order.reference}
                          currentLabel={view.order.slotLabel}
                          currentMode={view.order.mode}
                          currentChoiceValue={slotChoiceValue({
                            mode: view.order.mode,
                            date: view.order.slotDate,
                            startTime: view.order.slotStartTime,
                          })}
                          phoneHref={phoneHref}
                          triggerLabel="Modifier le créneau"
                          triggerVariant="secondary"
                          choices={changeableSlots.map((slot) => ({
                            value: slotChoiceValue(slot),
                            label: slot.label,
                            mode: slot.mode,
                            date: slot.date,
                            startTime: slot.startTime,
                            endTime: slot.endTime,
                            shortLabel: slot.shortLabel,
                            status: slot.status,
                          }))}
                        />
                      ) : (
                        /* Le créneau n'est plus modifiable (préparation commencée,
                         * coupure passée) : le bouton disparaît, mais le GESTE
                         * reste expliqué — règle du projet, « une action absente
                         * n'est jamais une erreur d'affichage ». Le client
                         * apprend pourquoi, et à qui parler. */
                        <p className="text-small leading-relaxed text-ardoise-700">
                          {view.entitlements.items.change_fulfilment.reason ??
                            "Le créneau n'est plus modifiable depuis cet écran."}{" "}
                          {view.entitlements.items.change_fulfilment.nextStep ?? ""}
                        </p>
                      )}
                      <a
                        href={phoneHref}
                        className="inline-flex min-h-11 items-center gap-2 px-1 text-small font-medium text-ardoise-800 underline decoration-lin-400 underline-offset-4"
                      >
                        <IconPhone aria-hidden="true" size={16} />
                        {env.brand.phone}
                      </a>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-3 rounded-md border border-lin-300 bg-white p-4">
                    <p className="w-full text-small text-ardoise-700">
                      Commande réglée : rien à préparer de votre côté, le laissez-passer suffit.
                    </p>
                    <a
                      href={`/account/orders/${view.order.reference}`}
                      className="inline-flex min-h-11 items-center rounded-md bg-ardoise-900 px-4 text-small font-semibold text-lin-50 transition-colors hover:bg-ardoise-800"
                    >
                      Ouvrir la commande
                    </a>
                    <Link
                      href={`/account/orders/${view.order.reference}/reorder`}
                      className="inline-flex min-h-11 items-center text-small font-medium text-ardoise-800 underline decoration-lin-400 underline-offset-4 hover:text-bordeaux-700"
                    >
                      Commander les mêmes pièces
                    </Link>
                  </div>
                )}
              </div>

              <div>
                {/* Un titre, pas un simple libellé : c'est la seule partie du
                  * panneau qu'on relit au fil des jours, et un lecteur d'écran
                  * doit pouvoir y sauter. Il reste visuellement discret, comme
                  * dans la référence. */}
                <h3 className="mb-3 text-small font-semibold text-ardoise-900">Où en est la commande</h3>
                <Timeline
                  orientation="horizontal"
                  steps={STEPS.map((label, index) => ({
                    label,
                    state: index < stepIndex ? "done" : index === stepIndex ? "current" : "todo",
                  }))}
                />
                {view.order.readyAt && stepIndex >= 2 ? (
                  <p className="mt-3 text-center text-caption text-ardoise-600">En chambre froide, à votre nom.</p>
                ) : null}
              </div>
            </div>
              </div>

              {/* ══ LE LAISSEZ-PASSER, DANS LE CADRE ═════════════════════════
                * Il était frère de la section. Il en devient l'enfant : même
                * kraft, même bord, et la carte blanche intérieure dit qu'on
                * peut la présenter seule.
                *
                * Écart F2 : sous le code de secours, la référence pose un
                * bouton « Agrandir le code » — le client présente son écran au
                * comptoir, et 168 px ne se lisent pas à un mètre de distance
                * sur un téléphone posé à plat. Il ouvre le QR en plein écran
                * (`<dialog>` natif, sans JavaScript : le projet tient à ses
                * formulaires sans script, un dialogue natif suit la même
                * règle et reste accessible au clavier).
                */}
              {pass ? (
                <aside
                  className="flex flex-col rounded-md border border-lin-300 bg-white p-4 text-center"
                  aria-label="Laissez-passer de retrait"
                >
                  <p className="text-caption font-semibold uppercase tracking-[0.08em] text-ardoise-600">
                    Pour ce retrait
                  </p>
                  {/* eslint-disable-next-line @next/next/no-img-element -- image
                    * générée à la volée par le service, jamais indexée : le
                    * chargeur d'images de Next n'apporterait rien. */}
                  <img
                    src={pass.dataUrl}
                    alt={`Laissez-passer de retrait de la commande ${view.order.reference}. Code de secours : ${pass.code}.`}
                    width={200}
                    height={200}
                    className="mx-auto mt-2 size-[168px]"
                  />
                  <p className="mt-2 text-small font-semibold leading-snug text-ardoise-900">Laissez-passer de retrait</p>
                  <p className="text-small leading-snug text-ardoise-600">À présenter au comptoir Click &amp; Collect, au fond à gauche.</p>
                  <p className="mt-2 rounded-xs bg-lin-100 px-2 py-1.5 text-small font-semibold tracking-[0.08em] tabular-nums text-ardoise-900">
                    {pass.code}
                  </p>
                  <p className="mt-1 text-caption text-ardoise-600">Code à énoncer si le scan échoue.</p>

                  {/* F2 — le bouton et son dialogue vivent dans un composant
                    * CLIENT (`pass-zoom.tsx`) : cette page est un composant
                    * serveur, et un `onClick` posé ici casse le rendu. Le
                    * composant ne reçoit que quatre chaînes — le QR reste
                    * rendu côté serveur. */}
                  <PassZoom
                    src={pass.dataUrl}
                    code={pass.code}
                    reference={view.order.reference}
                    alt={`Laissez-passer agrandi de la commande ${view.order.reference}. Code de secours : ${pass.code}.`}
                  />
                </aside>
              ) : null}
            </div>
          </section>
        ) : (
          <Block
            title="Aucune commande pour l'instant"
            description="Vos commandes apparaîtront ici, avec leurs documents et leurs échéances."
          >
            <PortalLink href="/boutique">Composer une commande</PortalLink>
          </Block>
        )}

        {/* ── 2. Le solde, qualifié ───────────────────────────────────────────
          * DEUX sections pleine largeur, toujours.
          *
          * Elles étaient dans une grille `md:grid-cols-2` : « Solde à régler
          * au retrait » et « Vos documents » se partageaient la largeur en
          * deux colonnes. Sur un écran large, chacune laissait donc la moitié
          * de la page vide dès qu'elle portait peu de lignes — le cas exact
          * que décrit la consigne : quand le prochain retrait vient d'être
          * annulé, la section 1 disparaît, et les deux suivantes restaient
          * pourtant côte à côte, comme deux moitiés d'une rangée orpheline.
          *
          * Empilées, elles occupent la largeur disponible quelle que soit la
          * situation — présence ou absence de la section 1, nombre de
          * documents, solde vide ou non. Le contenu décide de la hauteur, plus
          * la grille. */}
        <div className="grid gap-4">
          <Block title="Solde à régler au retrait" tone="plain">
            {pendingBalance.length === 0 ? (
              <p className="text-small leading-relaxed text-ardoise-600">
                Rien à régler : aucun solde de commande ni arrhes en attente. Ce que vous avez versé est déduit de chaque commande.
              </p>
            ) : (
              <>
                <p className="mb-3 text-h3 text-ardoise-900">{formatEuros(pendingTotal)}</p>
                <DataList dense>
                  {pendingBalance.slice(0, 4).map((line) => (
                    <DataRow
                      key={line.id}
                      label={
                        <>
                          {line.label}
                          {/* Une ligne de solde sans date ni lieu ne se contrôle
                            * pas : on ne sait ni quand, ni où se présente. */}
                          <span className="block text-small text-ardoise-600">
                            {line.orderRef}
                            {line.dueDate ? ` · ${shortDate(line.dueDate)}` : ""}
                          </span>
                        </>
                      }
                      value={<Money cents={line.amountCents} />}
                    />
                  ))}
                </DataList>
              </>
            )}
            <div className="mt-4">
              {/* ACC-02 / C-06 — on ne fusionne pas « arrhes » et « acompte » :
                * ce sont deux qualifications juridiques distinctes (L. 214-1,
                * double restitution pour les arrhes, simple restitution pour
                * l'acompte). La page traite les deux ; le libellé du lien le
                * dit tel quel, sans les confondre en un mot-valise. Le menu,
                * lui, garde « Arrhes & consignes » et sa glose. */}
              <PortalLink href="/account/deposits" variant="quiet">
                Arrhes et acomptes : ce qui vous est dû
              </PortalLink>
            </div>
          </Block>

          <Block title="Vos documents" tone="plain">
            <DataList dense>
              <DataRow label="Factures disponibles" value={`${invoices.length}`} />
              <DataRow label="Arrhes versées" value={<Money cents={deposits.paidCents} />} />
              <DataRow
                label="Réclamations ouvertes"
                value={`${claims.filter((claim) => claim.status !== "resolved").length}`}
              />
              <DataRow label="Commandes depuis l'ouverture du compte" value={`${orders.length}`} />
            </DataList>
            <div className="mt-4">
              <PortalLink href="/account/documents" variant="quiet">
                Ouvrir l'archive des factures
              </PortalLink>
            </div>
          </Block>
        </div>

        {/* ── 3. Vos préférences ─────────────────────────────── */}
        <section className="grid gap-4 md:grid-cols-2" aria-labelledby="comptoir">
          {/* Écart F12 — la carte portait `portal-zone-key` (fond rgb(207,188,145),
            * bordure rgb(182,162,118)), sa voisine « Votre statut » était blanche :
            * deux cartes de même rang, deux traitements, et le beige donnait à la
            * gauche un poids de mise en avant que rien ne justifie — les
            * préférences d'atelier ne sont pas plus importantes que le statut de
            * fidélité, elles sont l'autre moitié de la même réponse (« ce que la
            * maison sait de vous »).
            *
            * La référence les pose côte à côte sur fond blanc, toutes deux à
            * liseré clair. Le kraft reste réservé au bloc du prochain retrait,
            * où il porte une échéance — c'est son rôle, et il le garde seul. */}
          <div className="rounded-lg border border-lin-200 bg-white p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="comptoir" className="text-h3 text-ardoise-900">
                Vos préférences
              </h2>
              <Link
                href="/account/preferences"
                className="inline-flex min-h-11 items-center text-small font-medium text-ardoise-800 underline decoration-lin-400 underline-offset-4 hover:text-bordeaux-700"
              >
                Modifier
              </Link>
            </div>
            {workbench.length > 0 ? (
              <>
                <p className="mt-1 text-small leading-relaxed text-ardoise-600">
                  L'atelier relit ces consignes avant chaque préparation. Elles ne sont jamais un diagnostic : en cas d'allergie
                  sévère, parlez-en au boucher au moment de la commande.
                </p>
                <ul className="mt-3 flex flex-wrap gap-2">
                  {workbench.map((line, index) => (
                    <li
                      key={`${line}-${index}`}
                      className="rounded-full border border-lin-400 bg-white px-3 py-1 text-small text-ardoise-800"
                    >
                      {line}
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="mt-1 text-small leading-relaxed text-ardoise-600">
                Aucune consigne enregistrée pour l'instant. Vous pouvez déclarer une allergie, une épaisseur de coupe ou un parage
                préféré — le boucher les lira sur la prochaine commande.
              </p>
            )}
          </div>

          <div className="rounded-lg border border-lin-200 bg-white p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-h3 text-ardoise-900">Votre statut</h2>
              <PortalStatus tone={loyalty.tier === "confiance" ? "success" : loyalty.tier === "fiable" ? "info" : "slate"}>
                {loyalty.label}
              </PortalStatus>
            </div>
            {/* Le critère est affiché : un statut sans règle visible se lit comme
              * un arbitrage du commerçant. */}
            <p className="mt-2 text-small leading-relaxed text-ardoise-700">{loyalty.benefit}</p>
            <p className="mt-3 text-small text-ardoise-600">{loyalty.criteria}</p>
            {loyalty.nextStep ? <p className="mt-1 text-small text-ardoise-600">{loyalty.nextStep}</p> : null}

            <hr className="my-4 border-lin-200" />
            <p className="text-small font-semibold text-ardoise-900">Une question, un imprévu ?</p>
            <p className="mt-1 text-small leading-relaxed text-ardoise-600">
              Le comptoir répond de 8h à 19h30, dimanche matin compris. C'est plus rapide que le formulaire pour un créneau à
              déplacer.
            </p>
            <a
              href={phoneHref}
              className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-pill border border-ardoise-900/25 bg-white px-4 text-small font-semibold text-ardoise-900 transition-colors hover:border-ardoise-900"
            >
              <IconPhone aria-hidden="true" size={17} />
              Appeler le comptoir · <span className="tabular-nums">{env.brand.phone}</span>
            </a>
          </div>
        </section>

        {/* ── 4. Les accès, avec leurs compteurs ────────────────────────────── */}
        <section aria-labelledby="acces-rapide">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="acces-rapide" className="text-h3 text-ardoise-900">
              Accès rapide
            </h2>
            <Link href="/boutique" className="inline-flex min-h-11 items-center text-small font-medium text-ardoise-800 underline decoration-lin-400 underline-offset-4 hover:text-bordeaux-700">
              Composer une commande
            </Link>
          </div>
          <TileGrid>
            <Tile
              href="/account/orders"
              icon={<ShoppingBag size={17} strokeWidth={1.7} />}
              title="Mes commandes"
              detail="Statut, détail, lots, factures et recours, commande par commande."
              meta={`${live.length} en cours · ${orders.length} au total`}
            />
            <Tile
              href="/account/wallet"
              icon={<Wallet size={17} strokeWidth={1.7} />}
              title="Cagnotte"
              detail="Points fidélité, bons motivés et cartes cadeaux, chacun avec son historique."
              meta={`${wallet.points} points · ${formatEuros(wallet.giftCardBalanceCents)}`}
            />
            <Tile
              href="/account/subscriptions"
              icon={<CalendarRange size={17} strokeWidth={1.7} />}
              title="Abonnements"
              detail="Reprendre une commande chaque semaine, sauter un cycle, résilier sans condition."
              meta={plural(subscriptions.filter((item) => item.subscription.status === "active").length, "actif", "actifs")}
            />
            <Tile href="/account/documents" title="Factures" detail="Chaque facture, son détail et son XML structuré." meta={plural(invoices.length, "document")} />
            <Tile
              href="/account/preferences"
              icon={<ChefHat size={17} strokeWidth={1.7} />}
              title="Préférences d'atelier"
              detail="Allergies déclarées, consignes de découpe et de cuisson."
              meta={customer.allergens.length > 0 ? `${plural(customer.allergens.length, "allergène")} déclaré${customer.allergens.length > 1 ? "s" : ""}` : "Aucune allergie déclarée"}
            />
            <Tile
              href="/account/business"
              icon={<Briefcase size={17} strokeWidth={1.7} />}
              title="Compte professionnel"
              detail="SIREN, numéro de commande et facture structurée — double facteur obligatoire."
              meta={business ? (business.totpEnabledAt ? "Double facteur actif" : "Double facteur à activer") : "Compte particulier"}
            />
          </TileGrid>
        </section>

        <LegalNote spec="F-01 / F-05">
          Les statuts affichés sont ceux de la commande de la boutique, projetés dans le vocabulaire du client. Aucun montant n'est
          recalculé ici : les prix, la TVA et les arrhes viennent de la commande.
        </LegalNote>
      </div>
    </PortalPage>
  );
}
