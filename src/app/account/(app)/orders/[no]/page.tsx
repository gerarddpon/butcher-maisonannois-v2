import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireCustomer } from "@/portal/auth/guard";
import { buildOrderView } from "@/portal/services/orders";
import { portalOrdersForCustomer, portalStoreInfo } from "@/portal/services/portal-orders";
import { ensureInvoice, invoicesForOrders } from "@/portal/services/documents";
import { claimsFor } from "@/portal/services/claims";
import { withdrawalForOrder, withdrawalByReference } from "@/portal/services/withdrawals";
import { recallsForOrder } from "@/portal/services/recalls";
import { outboxForOrder } from "@/portal/services/notifications";
import { pfandPolicy } from "@/portal/services/deposits";
import { POD_RETENTION_DAYS, trackFor } from "@/portal/services/delivery";
import { availableOrderChangeSlotsFromRepositories, slotChoiceValue } from "@/portal/services/order-slots";
import { cancelOrderAction, payBalanceAction } from "@/portal/actions/orders";
import { CancelOrder } from "@/features/account/components/cancel-order";
import { BasketBridge } from "@/portal/ui/basket-bridge";
import { basketPayload, buildReorderPlan } from "@/portal/services/reorder";
import { passIsRelevant, pickupPassFor } from "@/portal/services/pickup-pass";
import { env } from "@/core/config/env";
import {
  ActionNote,
  Block,
  Callout,
  DataList,
  DataRow,
  Deadline,
  LegalNote,
  Money,
  PortalLink,
  EmptyState,
  PortalPage,
  StatusPill,
  Timeline,
  longDate,
  longDateTime,
  shortDate,
  storeLabel, plural } from "@/portal/ui/kit";
import { Feedback } from "@/portal/ui/feedback";
import { AtelierMessageButton } from "@/portal/ui/atelier-message";
import { atelierMessagesFor, describeAtelierMessage } from "@/portal/services/atelier";
import { sendAtelierMessageAction } from "@/portal/actions/orders";
import { ProductThumb } from "@/portal/ui/pieces";
import { IconDownload } from "@/shared/ui/icons";
import { PortalStatus } from "@/portal/ui/portal-status";
import { Button } from "@/shared/ui/button";
import { ChangeFulfilmentDialog } from "./change-fulfilment-dialog";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ no: string }> }): Promise<Metadata> {
  const { no } = await params;
  return { title: `Commande ${no}` };
}

const cents = (value: number) => `${(value / 100).toFixed(2).replace(".", ",")} €`;

export default async function OrderDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ no: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { no } = await params;
  const query = await searchParams;
  const customer = await requireCustomer(`/account/orders/${no}`);

  const mine = await portalOrdersForCustomer(customer.email);
  const order = mine.find((candidate) => candidate.reference.toUpperCase() === no.toUpperCase());
  if (!order) notFound();

  const claims = claimsFor(customer.email);
  const withdrawals = mine.map((candidate) => withdrawalForOrder(candidate.reference)).filter(Boolean);
  const invoices = invoicesForOrders(mine.map((candidate) => candidate.reference));
  const selectedStore = await portalStoreInfo(order.storeId);
  const view = await buildOrderView(order, { claims, withdrawals: withdrawals as { orderRef: string }[], invoices, store: selectedStore });
  const orderClaims = claims.filter((claim) => claim.orderRef === order.reference);
  const withdrawal = withdrawalForOrder(order.reference);
  const acknowledgement = query.accuse ? withdrawalByReference(query.accuse) : null;
  const recalls = recallsForOrder(order);
  const notifications = await outboxForOrder(order.reference, customer.id, order.customerEmail);
  const atelierMessages = (await atelierMessagesFor(order.reference, customer.id)).map(describeAtelierMessage);
  /* La facture est émise à la remise : on la crée ici si besoin (idempotent),
   * pour que le lien existe dès l'ouverture de la commande. */
  const invoice = await ensureInvoice(order);
  const pfand = pfandPolicy();
  const items = view.entitlements.items;
  const changeableSlots = items.change_fulfilment.available ? await availableOrderChangeSlotsFromRepositories(order) : [];
  /* F-20 : suivi de livraison, relevé de température et preuve de remise.
   * `trackFor` est en lecture seule : le portail affiche le flux du transporteur,
   * il ne le fabrique pas. */
  const track = trackFor(order);
  /* F-15 : réassort — les prix sont relus au catalogue, jamais repris de la
   * commande d'origine. */
  const delivered = ["collected", "closed"].includes(order.status);
  const reorder = delivered ? buildReorderPlan(order) : null;
  /* Laissez-passer : QR généré côté serveur, seulement tant que la commande
   * attend son porteur. */
  const pass = passIsRelevant(order) && order.mode === "pickup" ? await pickupPassFor(order) : null;
  const phoneHref = `tel:${env.brand.phone.replace(/\s/g, "")}`;

  /* ══ B1 PUIS B4 — LE TITRE PORTE LA COMMANDE, PAS SON ÉTAT ══════════════
   *
   * Le H1 valait `view.status.label` : la page s'intitulait « Confirmée », et
   * pour une commande pesée « Pesée » (écart B4 sur la vue 3.2). Deux
   * commandes ouvertes dans deux onglets portaient donc le même titre, et le
   * numéro de référence — la seule chose qui identifie la commande — n'existait
   * plus qu'en sur-titre de 12,5 px.
   *
   * La référence fait l'inverse : « Commande CMD-2483 » en H1, l'état en
   * pastille posée à côté. C'est aussi la règle d'accessibilité : un titre de
   * page nomme la RESSOURCE, il ne décrit pas son état courant, sinon
   * l'historique du navigateur et les onglets deviennent illisibles.
   *
   * L'état ne perd rien : il reste en pastille à côté du numéro (toutes les
   * vues, y compris « Pesée » de la 3.2), et son explication — qui était le
   * chapô — reste le chapô.
   *
   * B2 : le retour « ← Retour aux commandes » existait déjà dans `PortalPage`
   * et n'était pas passé ici, alors que la liste des réclamations et le détail
   * d'un dossier l'utilisent tous les deux. La référence le met au-dessus du
   * titre ; c'est la même prop, rien de neuf.
   */
  return (
    <PortalPage
      back={{ href: "/account/orders", label: "Retour aux commandes" }}
      title={`Commande ${order.reference}`}
      titleAddon={<StatusPill label={view.status.label} tone={view.status.tone} />}
      lead={view.status.hint}
      actions={<StatusPill label={plural(order.lines.length, "article")} tone="outline" />}
    >
      <div className="space-y-6">
        <Feedback erreur={query.erreur} ok={query.ok} />

        {recalls.length > 0 ? (
          <Callout tone="danger" title="Avis de sécurité sur un lot de cette commande">
            <p>
              {recalls[0].recall.productName} — lot {recalls[0].recall.lotCode}. {recalls[0].recall.reason}
            </p>
            <Link href="/account/safety" className="font-semibold underline underline-offset-2">
              Lire l'avis et savoir quoi faire
            </Link>
          </Callout>
        ) : null}

        {acknowledgement ? (
          <Callout tone="success" title={`Rétractation enregistrée — ${acknowledgement.reference}`}>
            <p>
              Accusé horodaté le {longDate(acknowledgement.submittedAt)} à{" "}
              {new Date(acknowledgement.submittedAt).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })} UTC. Montant
              concerné : <Money cents={acknowledgement.amountCents} />, remboursement dû au plus tard le{" "}
              {longDate(acknowledgement.refundDueAt)}, port inclus.
            </p>
            <p className="text-small">Déclaration conservée : « {acknowledgement.statement} »</p>
            {acknowledgement.withheldUntilReturn ? (
              <p className="text-small">
                Remboursement retenu jusqu'au retour des biens (art. 13(3) de la directive 2011/83/UE) : la somme vous sera versée dès
                réception, ou sur présentation d'une preuve d'expédition.
              </p>
            ) : null}
          </Callout>
        ) : null}

        {/* ── Ce qu'il faut pour venir chercher la commande ────────────────
          * L'audit le relève à juste titre : sur la version précédente, la
          * date, le lieu et le montant arrivaient après la liste des lots et
          * des allergènes — c'est-à-dire après la ligne de flottaison, alors
          * que c'est la seule chose qu'on vient lire en ouvrant la commande. */}
        <section className="portal-zone-key p-4 sm:p-5" aria-labelledby="retrait">
          <div className="grid gap-4 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:items-center">
            {pass ? (
              /* eslint-disable-next-line @next/next/no-img-element -- image
                * générée à la volée, jamais indexée. */
              <img
                src={pass.dataUrl}
                alt={`Laissez-passer de retrait de la commande ${order.reference}. Code de secours : ${pass.code}.`}
                width={92}
                height={92}
                className="size-[92px] rounded-xs border border-lin-300 bg-white p-1"
              />
            ) : (
              <span aria-hidden="true" className="hidden sm:block" />
            )}
            <div className="min-w-0">
              <p className="overline-on-zone">{order.mode === "pickup" ? "Votre retrait" : "Votre livraison"}</p>
              <h2 id="retrait" className="text-h4 leading-tight text-ardoise-900">
                {longDate(order.slotDate)}
                {"\u00a0·\u00a0"}
                <span className="whitespace-nowrap">{order.slotLabel.replace(/^[^—·–]*[—·–]\s*/, "")}</span>
              </h2>
              <p className="mt-1 text-small text-ardoise-700">
                {storeLabel(view.store?.name ?? order.storeName)}
                {view.store ? (
                  <>
                    <span className="px-1.5 text-ardoise-300" aria-hidden="true">
                      ·
                    </span>
                    <a
                      href={phoneHref}
                      /* Un numéro se compose d'un seul geste : le couper en
                       * deux lignes (« 01 39 47 / 12 12 ») fait douter de
                       * l'orthographe du nombre qu'on s'apprête à dicter.
                       *
                       * FLW-05 (C-02) — la cible était un lien de texte nu,
                       * mesuré 96 × 17 px aux deux formats (390 et 1280). Sous
                       * les 44 px, on le rate au pouce, et c'est pourtant le
                       * geste qu'on cherche quand il y a un problème : alors
                       * qu'il y a quatre autres liens « Appeler » sur la même
                       * fiche, tous à 44 px, celui du bloc d'en-tête — le plus
                       * visible — était le seul à ne pas l'être.
                       *
                       * `inline-flex` + `min-h-11` lui donnent la cible sans
                       * casser la phrase qui le porte : il reste sur la ligne
                       * du magasin, avec le filet du texte. `-my-2` compense la
                       * hauteur ajoutée pour que le paragraphe ne se déforme
                       * pas sur une ligne de texte serrée. */
                      className="-my-2 inline-flex min-h-11 items-center whitespace-nowrap underline decoration-lin-400 underline-offset-4 hover:text-bordeaux-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700"
                    >
                      {view.store.phone}
                    </a>
                  </>
                ) : null}
                {pass ? (
                  <>
                    <span className="px-1.5 text-ardoise-300" aria-hidden="true">
                      ·
                    </span>
                    {/* Le code de retrait ne se coupe jamais. Mesuré en mode
                      * confort 150 % sur un écran de 390 px : « MA-2452-5VU »
                      * se lisait « MA-2452-5 » puis « VU » à la ligne
                      * suivante — un code tronqué ne sert à rien, puisque
                      * c'est ce qu'on énonce au comptoir. `whitespace-nowrap`
                      * le garde d'un seul tenant ; s'il ne tenait pas, c'est
                      * la ligne entière qui passerait à la ligne, pas le code. */}
                    Code de retrait{" "}
                    <span className="whitespace-nowrap font-semibold tracking-[0.06em] tabular-nums">{pass.code}</span>
                  </>
                ) : null}
              </p>
            </div>
            <div className="flex flex-col items-start gap-2 sm:items-end">
              {view.balanceDueCents > 0 ? (
                <>
                  <p className="text-small text-ardoise-700">
                    <span className="font-semibold text-ardoise-900">{cents(view.balanceDueCents)}</span> à régler
                  </p>
                  <a
                    href="#regler"
                    className="inline-flex min-h-11 items-center rounded-md bg-ardoise-900 px-4 text-small font-semibold text-lin-50 transition-colors hover:bg-ardoise-800"
                  >
                    Régler le solde ({cents(view.balanceDueCents)})
                  </a>
                </>
              ) : (
                <PortalStatus tone="success">Réglée</PortalStatus>
              )}
            </div>
          </div>
        </section>

        {/* `minmax(0,1fr)` sous `lg` aussi : sans borne, la colonne unique
         * vaut `auto` et prend la largeur minimale du contenu — le bloc
         * « Ce que contient la commande » débordait de 9 px à 320 px. */}
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <div className="space-y-4">
            {/* ── Contenu, lots et allergènes ────────────────────────────── */}
            <Block title="Ce que contient la commande" description="Poids pesé, lot et origine : les mêmes données que sur l'étiquette.">
              <ul className="space-y-4">
                {view.lines.map((entry) => (
                  <li key={entry.line.id} className="border-b border-lin-200 pb-4 last:border-0 last:pb-0">
                    {/* ── La photo ancre la ligne ──────────────────────────
                     * La référence ouvre chaque article sur son packshot :
                     * on reconnaît sa commande avant de lire son nom. Le
                     * service fournit `entry.image` (garanti, `null` si le
                     * produit n'en a pas) — la vue ne résout rien. */}
                    <div className="flex items-start gap-3 sm:gap-4">
                    <ProductThumb src={entry.image} alt={entry.line.name} size={56} fallback={entry.line.name} className="mt-0.5" />
                    <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                      <p className="text-body font-semibold text-ardoise-900">{entry.line.name}</p>
                      <p className="text-body text-ardoise-900">
                        <Money cents={entry.line.finalTotalCents ?? entry.line.estimatedTotalCents} />
                        <span className="ml-1 text-small text-ardoise-600">TTC</span>
                      </p>
                    </div>
                    {/* ── Quantité et préparation : des ÉTIQUETTES ────────
                      * Elles étaient deux paragraphes de plus, au même corps
                      * et au même gris que tout le reste. Rien ne distinguait
                      * « Estimé 1,30 kg » d'une mention légale, et la ligne
                      * d'article empilait jusqu'à huit paragraphes identiques
                      * (mesuré : 569 px de haut pour une seule pièce).
                      *
                      * Posées en pastilles juste sous le nom, elles se lisent
                      * d'un coup d'œil et ne se confondent plus avec le
                      * texte de référence qui suit. */}
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <span className="rounded-pill bg-lin-100 px-2 py-1 text-caption font-semibold text-ardoise-800">
                        {entry.line.saleMode !== "weight" || (!entry.line.realGrams && !entry.line.estimatedGrams)
                          ? `${entry.line.quantity} × ${((entry.line.finalTotalCents ?? entry.line.estimatedTotalCents) / Math.max(1, entry.line.quantity) / 100).toFixed(2).replace(".", ",")} €`
                          : entry.line.realGrams
                            ? `Pesé ${(entry.line.realGrams / 1000).toFixed(3).replace(".", ",")} kg`
                            : `Estimé ${((entry.line.estimatedGrams ?? 0) / 1000).toFixed(2).replace(".", ",")} kg`}
                      </span>
                      {entry.line.options.map((option) => (
                        <span key={`${option.optionId}-${option.valueId}`} className="rounded-pill border border-lin-300 bg-white px-2 py-1 text-caption text-ardoise-700">
                          {option.label}
                        </span>
                      ))}
                    </div>
                    {/* ══ ZONAGE DES NOTES ══════════════════════════════════
                      * Demande de recette : « Message du boucher » et
                      * « Consignes de cuisson » se lisaient exactement comme
                      * la description de l'article — même corps, même gris,
                      * même interligne, empilés dans la même colonne. Rien ne
                      * disait que la ligne venait de l'atelier et s'adressait
                      * à la préparation, alors que c'est précisément ce qu'on
                      * relit avant de cuisiner.
                      *
                      * La référence tranche déjà : la note est posée sur une
                      * BANDE BEIGE CLAIR (`zone-100`), en retrait sous l'article,
                      * quand tout le reste de la fiche est en texte nu. C'est
                      * un zonage par la SURFACE, pas par la couleur de texte :
                      * on ne change ni la graisse, ni le corps, ni l'encre
                      * (le filet à gauche suffit à dire « ceci est une
                      * consigne »), et la carte ne gagne pas une couleur de
                      * plus. Teinte unique, appliquée à la seule note de
                      * ligne : rien ne peut être confondu avec un état, une
                      * alerte ou une remise.
                      */}
                    {entry.line.note ? (
                      <p className="mt-2 rounded-xs border-l-2 border-laiton-500 bg-[var(--color-zone-100)] px-3 py-2 text-small leading-relaxed text-ardoise-800">
                        <span className="font-semibold text-ardoise-900">Consigne d&apos;atelier :</span>{" "}
                        {entry.line.note}
                      </p>
                    ) : null}
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-small text-ardoise-600">
                      <PortalStatus tone="outline">Lot {entry.lot.lotCode}</PortalStatus>
                      <span>Découpe du {shortDate(entry.lot.cutDate)}</span>
                      {entry.lot.bestBefore ? (
                        <>
                          <span aria-hidden="true" className="text-ardoise-300">·</span>
                          <span>À consommer jusqu'au {shortDate(entry.lot.bestBefore)}</span>
                        </>
                      ) : null}
                      {entry.lot.establishment ? (
                        <>
                          <span aria-hidden="true" className="text-ardoise-300">·</span>
                          <span>{entry.lot.establishment}</span>
                        </>
                      ) : null}
                    </div>
                    {/* ── Les mentions de référence, en LISTE DE DÉFINITIONS
                      * Origine, allergènes et rétractation étaient trois
                      * paragraphes courants empilés sous celui de la
                      * préparation. Trois gris identiques, aucune étiquette :
                      * le lecteur ne pouvait pas distinguer ce qu'il achète de
                      * ce que la loi impose d'afficher.
                      *
                      * Elles passent dans une liste de définitions, en petit,
                      * sous un filet : « Origine », « Allergènes »,
                      * « Rétractation » à gauche en gris, la valeur à droite.
                      * On peut désormais sauter d'un terme à l'autre au lieu
                      * de relire un pavé — et le contenu est inchangé (mêmes
                      * textes, même précision, aucun arrondi). */}
                    <dl className="mt-3 grid gap-x-4 gap-y-1.5 border-t border-lin-200 pt-2.5 text-caption sm:grid-cols-[9rem_minmax(0,1fr)]">
                      {entry.lot.origin ? (
                        <>
                          <dt className="text-ardoise-500">Origine</dt>
                          <dd className="text-ardoise-700">
                            {entry.lot.origin.country}
                            {entry.lot.origin.region ? ` · ${entry.lot.origin.region}` : ""}
                            {entry.lot.origin.producer ? ` · ${entry.lot.origin.producer}` : ""}
                          </dd>
                        </>
                      ) : null}
                      <dt className="text-ardoise-500">Allergènes</dt>
                      <dd className="text-ardoise-700">
                        {entry.lot.allergens.length > 0
                          ? entry.lot.allergens.map((allergen) => `${allergen.label} (${allergen.presence === "contains" ? "présent" : "traces"})`).join(", ")
                          : "Aucun allergène déclaré au catalogue pour ce produit."}
                      </dd>
                    {!entry.withdrawable ? (
                      /* ── Pourquoi la raison reste PAR LIGNE (revu le 31/10) ──
                       * L'audit reprochait la répétition des mentions légales.
                       * Vérifié sur CMD-2452 : les deux lignes exclues ne le
                       * sont pas pour le même motif — viande fraîche (art.
                       * L. 221-28, 4° C. conso.) pour la côte, plat préparé
                       * (art. L. 221-28, 3° C. conso.) pour le merguez. La
                       * répétition est donc de l'information, pas du bruit :
                       * fusionner les motifs rendrait l'exclusion fausse pour
                       * au moins un produit.
                       *
                       * Ce qui manquait, c'est le renvoi : « Rétractation
                       * exclue : Viande fraîche… » supposait que le client
                       * connaisse l'article. Il le cite désormais en clair, et
                       * le texte se suffit à lui-même là où il s'affiche. */
                      <>
                        <dt className="text-ardoise-500">Rétractation</dt>
                        <dd className="text-ardoise-700">Rétractation exclue : {entry.withdrawalReason}</dd>
                      </>
                    ) : null}
                    </dl>
                    </div>
                    </div>
                  </li>
                ))}
              </ul>
              <div className="mt-5">
                <DataList dense>
                  <DataRow label="Total TTC" value={<Money cents={view.totals.totalCents} className="font-semibold text-ardoise-900" />} />
                  <DataRow label="Dont TVA" value={<Money cents={view.totals.vatCents} />} />
                  <DataRow label="Arrhes versées" value={<Money cents={view.paidCents} className="font-semibold text-ardoise-900" />} />
                  <DataRow
                    label="Solde"
                    value={view.balanceDueCents > 0 ? <Money cents={view.balanceDueCents} className="font-semibold text-ardoise-900" /> : "Réglé"}
                    hint={view.balanceDueCents > 0 ? "À régler au retrait, une fois la commande pesée" : undefined}
                  />
                </DataList>
              </div>
              <div className="mt-3 scroll-mt-28" id="regler">
                {items.pay_balance.available ? (
                  <form action={payBalanceAction}>
                    <input type="hidden" name="reference" value={order.reference} />
                    <Button type="submit" variant="brass" size="sm">
                      Régler le solde de {cents(view.balanceDueCents)}
                    </Button>
                  </form>
                ) : (
                  <ActionNote
                    reason={items.pay_balance.reason}
                    nextStep={items.pay_balance.nextStep}
                    action={{ href: phoneHref, label: `Appeler la boutique au ${env.brand.phone}` }}
                  />
                )}
              </div>
            </Block>

            {/* ── Documents ───────────────────────────────────────────────
              * Écart B3 : la référence pose DEUX téléchargements —
              * « bon de commande » et « facture d'acompte ». Le rendu n'en
              * avait aucun, et sa carte ne contenait qu'une phrase et un lien
              * vers l'archive.
              *
              * Les deux boutons téléchargent vraiment : `/bon-commande` et
              * `/facture-acompte` rendent un PDF avec `renderPdf`, le moteur
              * déjà utilisé par l'avoir et l'attestation de consentements.
              *
              * ── Pourquoi le second n'apparaît pas toujours ──────────────
              * Une facture d'acompte n'existe que si un acompte a été
              * ENCAISSÉ (`view.totals.depositCents`). Afficher un bouton qui
              * répond 409 serait une promesse en l'air ; on affiche à la place
              * la raison, en une ligne. C'est la même règle que la carte de
              * l'avoir : un document absent s'explique, il ne se cache pas.
              *
              * Le bon de commande, lui, existe toujours : il récapitule une
              * commande qui existe. */}
            <Block title="Documents" description="Bon de commande et facture d'acompte, téléchargeables en PDF. La facture définitive est émise à la remise.">
              <div className="space-y-2">
                <a
                  href={`/account/orders/${order.reference}/bon-commande`}
                  className="flex min-h-11 w-full items-center gap-2.5 rounded-md border border-lin-300 bg-white px-3 text-small font-semibold text-ardoise-900 transition-colors hover:border-ardoise-900 hover:bg-lin-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700"
                >
                  <IconDownload aria-hidden="true" size={16} className="shrink-0 text-ardoise-600" />
                  Télécharger le bon de commande (PDF)
                </a>
                {view.totals.depositCents > 0 ? (
                  <a
                    href={`/account/orders/${order.reference}/facture-acompte`}
                    className="flex min-h-11 w-full items-center gap-2.5 rounded-md border border-lin-300 bg-white px-3 text-small font-semibold text-ardoise-900 transition-colors hover:border-ardoise-900 hover:bg-lin-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700"
                  >
                    <IconDownload aria-hidden="true" size={16} className="shrink-0 text-ardoise-600" />
                    Télécharger la facture d&apos;acompte (PDF)
                  </a>
                ) : (
                  <p className="px-1 text-small leading-relaxed text-ardoise-600">
                    Aucun acompte n&apos;a été encaissé sur cette commande : il n&apos;y a pas de facture d&apos;acompte.
                  </p>
                )}
              </div>
              <ul className="mt-2 space-y-2">
                {invoice ? (
                  <li>
                    <PortalLink href={`/account/documents/${invoice.number}`} variant="block">
                      Facture {invoice.number} — {cents(invoice.totalCents)}
                    </PortalLink>
                  </li>
                ) : (
                  <li>
                    <ActionNote
                      reason={items.documents.reason ?? "La facture est émise à la remise de la commande."}
                      nextStep={items.documents.nextStep}
                    />
                  </li>
                )}
                <li>
                  <PortalLink href="/account/documents" variant="block">
                    Toutes mes factures
                  </PortalLink>
                </li>
              </ul>
            </Block>

            {/* ── Suivi de livraison (F-20) ─────────────────────────────── */}
            {track ? (
              <Block
                title="Suivi de la livraison"
                description="Chaque étape est horodatée par le transporteur. Le relevé de température est celui du véhicule frigorifique, adossé au bordereau de remise."
              >
                <Timeline
                  steps={track.updates.map((update) => ({
                    label: update.label,
                    hint: [
                      update.driverLabel,
                      update.temperatureC !== null ? `${update.temperatureC.toFixed(1).replace(".", ",")} °C` : null,
                      update.handoverRef ? `Bordereau ${update.handoverRef}` : null,
                    ]
                      .filter(Boolean)
                      .join(" · "),
                    at: update.at,
                    state: update.stage === track.stage ? "current" : "done",
                  }))}
                />

                {track.temperature ? (
                  <div className="mt-5">
                    <DataList dense>
                      <DataRow
                        label="Relevé de température"
                        value={
                          <span className="tabular-nums">
                            {track.temperature.minC.toFixed(1).replace(".", ",")} °C à {track.temperature.maxC.toFixed(1).replace(".", ",")} °C
                          </span>
                        }
                        hint={`${track.temperature.readings} relevés, du chargement à la remise · chaîne du froid ≤ 4 °C`}
                      />
                      <DataRow label="Bordereau de remise" value={track.handoverRef} hint="Référence du document signé à la remise" />
                      {track.pod ? (
                        <DataRow
                          label="Preuve de remise"
                          value={track.pod.photoName}
                          hint={`Photo conservée jusqu'au ${shortDate(track.pod.deleteAt)} (${POD_RETENTION_DAYS} jours), puis supprimée automatiquement`}
                        />
                      ) : null}
                    </DataList>
                    <div className="mt-3">
                      <LegalNote spec="F-20 · A7" reference="chaîne du froid">
                        Le relevé est celui qui accompagne le bordereau de remise : il est traçable jusqu'au véhicule et à l'heure de
                        chargement. Il est affiché ici sans recopie manuelle, et reste consultable après la commande.
                      </LegalNote>
                    </div>
                  </div>
                ) : (
                  <p className="mt-4 text-small text-ardoise-700">
                    Le relevé de température apparaîtra ici dès la prise en charge du colis par la tournée.
                  </p>
                )}
              </Block>
            ) : null}

            {/* ── Réassort (F-15) ───────────────────────────────────────── */}
            {reorder ? (
              <Block
                title="Recommander cette commande"
                description="Les articles sont repris, les prix sont ceux du catalogue actuel. Aucun prix de cette commande ne sera transmis au panier."
              >
                <DataList dense>
                  <DataRow label="Articles repris" value={`${reorder.lines.filter((line) => line.available).length} / ${reorder.lines.length}`} />
                  <DataRow label="Total à l'époque" value={<Money cents={reorder.previousTotalCents} />} />
                  <DataRow label="Total au catalogue actuel" value={<Money cents={reorder.currentTotalCents} className="font-semibold text-ardoise-900" />} />
                  <DataRow
                    label="Écart"
                    value={<span className={reorder.deltaCents > 0 ? "text-bordeaux-800" : reorder.deltaCents < 0 ? "text-sauge-700" : ""}>{reorder.deltaCents > 0 ? "+" : ""}<Money cents={reorder.deltaCents} /></span>}
                  />
                </DataList>
                <p className="mt-2 text-small leading-relaxed text-ardoise-600">{reorder.priorPriceNote}</p>
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <PortalLink href={`/account/orders/${order.reference}/reorder`}>Voir le détail ligne à ligne</PortalLink>
                  {reorder.lines.some((line) => line.available) ? (
                    <BasketBridge
                      lines={basketPayload(reorder)}
                      label="Reprendre dans le panier"
                      variant="secondary"
                      size="sm"
                    />
                  ) : null}
                </div>
                <div className="mt-4 border-t border-lin-200 pt-3">
                  <PortalLink href={`/account/subscriptions?commande=${order.reference}`} variant="quiet">
                    En faire un abonnement
                  </PortalLink>
                  <p className="mt-1 text-small text-ardoise-600">
                    Même panier, chaque semaine ou toutes les deux semaines. Annoncé 3 jours avant, résiliable à tout moment.
                  </p>
                </div>
              </Block>
            ) : null}

            {/* ── Messages à l'atelier (capture 3.3) ──────────────────────
              * Une consigne de préparation n'est pas une réclamation : elle
              * arrive AVANT, elle ne constate rien, elle ne demande rien. Le
              * bloc dit aussi ce qui a déjà été transmis — un client qui a
              * écrit « découper fin » il y a trois jours veut savoir si le
              * message est arrivé, pas le renvoyer. */}
            <Block
              title="Messages à l'atelier"
              description="Découpe, conditionnement, manipulation : ce que le boucher doit savoir avant de préparer votre commande."
            >
              <div className="mb-4">
                <AtelierMessageButton
                  reference={order.reference}
                  /* La date longue portait déjà le jour de la semaine ; le
                   * libellé de créneau le répétait (« lundi 16 novembre · Lun.
                   * 16 nov. · 17h »). On ne garde que l'heure, précédée de la
                   * date complète — une information, pas deux. */
                  /* Le libellé de créneau répétait déjà le jour abrégé
                   * (« Lundi 16 novembre · Lun. 16 nov. · 17h – 17h30 »). La
                   * date longue suffit pour le jour : on ne garde que la
                   * tranche horaire, après le dernier séparateur. */
                  slotLabel={`${longDate(order.slotDate)} · ${order.slotLabel.split(/[—·–]/).pop()?.trim() ?? order.slotLabel}`}
                  itemSummary={order.lines.slice(0, 2).map((line) => line.name).join(", ")}
                  action={sendAtelierMessageAction}
                />
              </div>
              {atelierMessages.length === 0 ? (
                <p className="text-small leading-relaxed text-ardoise-600">
                  Aucun message pour cette commande. L&apos;atelier applique les découpes de la maison et les préférences enregistrées
                  dans votre compte.
                </p>
              ) : (
                <ul className="space-y-3">
                  {atelierMessages.map((message) => (
                    <li key={message.id} className="rounded-md border border-lin-200 bg-lin-50 p-3.5">
                      <p className="flex flex-wrap items-center gap-2 text-small font-semibold text-ardoise-900">
                        {message.subjectLabels.join(" · ")}
                        <StatusPill
                          tone={message.pending ? "warning" : "success"}
                          label={message.pending ? "En attente de lecture" : "Lu par l'atelier"}
                        />
                      </p>
                      <p className="portal-conversation mt-1 whitespace-pre-line text-small leading-relaxed text-ardoise-800">{message.body}</p>
                      <p className="mt-1.5 text-caption text-ardoise-600">
                        Envoyé le {longDateTime(message.createdAt)}
                        {message.attachment ? ` · pièce jointe : ${message.attachment.name}` : ""}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </Block>

            {/* ── Notifications envoyées ────────────────────────────────── */}
            <Block title="Messages envoyés pour cette commande" description="Ce que vous avez reçu, et quand. Rien n'est envoyé sans trace.">
              {notifications.length === 0 ? (
                /* STA-01 · Le constat était juste et muet. Un client qui ouvre
                 * ce bloc se demande surtout *« est-ce que j'ai raté quelque
                 * chose ? »* : la réponse est non, et elle vaut d'être dite —
                 * avec le réglage qui décide de ce qui sera envoyé. */
                <EmptyState
                  size="compact"
                  title="Aucun message n'a encore été envoyé pour cette commande"
                  description="Les confirmations partent au moment des étapes, pas d'avance : vous ne verrez ici que ce que vous avez réellement reçu, avec sa date. Vous choisissez les canaux dans vos préférences."
                  action={<PortalLink href="/account/notifications">Choisir mes notifications</PortalLink>}
                />
              ) : (
                <DataList dense>
                  {notifications.map((notification) => (
                    <DataRow
                      key={notification.id}
                      label={
                        <>
                          {notification.subject}
                          <span className="block text-small text-ardoise-600">
                            {notification.channel === "sms" ? "SMS" : "E-mail"} · {shortDate(notification.createdAt)}
                          </span>
                        </>
                      }
                      value={<StatusPill tone={notification.status === "sent" ? "success" : "outline"} label={notification.status === "sent" ? "Envoyé" : "En file"} />}
                    />
                  ))}
                </DataList>
              )}
            </Block>
          </div>

          {/* ── Colonne latérale : échéances et gestes ─────────────────── */}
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
              <p className="mt-4 text-small text-ardoise-700">
                {order.mode === "pickup" ? "Retrait" : "Livraison"} · {storeLabel(view.store?.name ?? order.storeName)}
                <span className="block text-small text-ardoise-600">{order.slotLabel}</span>
                {view.store ? <span className="block text-small text-ardoise-600">{view.store.phone}</span> : null}
              </p>
            </Block>

            <Block title="Agir sur cette commande">
              <div className="space-y-4">
                {items.change_fulfilment.available ? (
                  <ChangeFulfilmentDialog
                    reference={order.reference}
                    currentLabel={order.slotLabel}
                    currentMode={order.mode}
                    currentChoiceValue={slotChoiceValue({ mode: order.mode, date: order.slotDate, startTime: order.slotStartTime })}
                    phoneHref={phoneHref}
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
                  <div>
                    <p className="text-small font-semibold text-ardoise-900">Modifier le créneau</p>
                    <ActionNote
                      reason={items.change_fulfilment.reason}
                      nextStep={items.change_fulfilment.nextStep}
                      action={{ href: phoneHref, label: "Appeler le comptoir pour déplacer le créneau" }}
                    />
                  </div>
                )}

                <div className="border-t border-lin-200 pt-4">
                  {items.withdraw.available ? (
                    <form action={`/account/orders/${order.reference}/withdraw`}>
                      <Button type="submit" variant="secondary" size="sm">
                        Me rétracter
                      </Button>
                    </form>
                  ) : withdrawal ? (
                    <p className="text-small text-ardoise-700">
                      Rétractation enregistrée ({withdrawal.reference}) le {shortDate(withdrawal.submittedAt)}.
                    </p>
                  ) : (
                    <>
                      <p className="text-small font-semibold text-ardoise-900">Rétractation</p>
                      <ActionNote
                        reason={items.withdraw.reason}
                        nextStep={items.withdraw.nextStep}
                        action={{ href: "/cgv", label: "Lire les conditions de rétractation" }}
                      />
                    </>
                  )}
                </div>

                <div className="border-t border-lin-200 pt-4">
                  {items.claim.available ? (
                    /* ── Le bouton, dès que l'action est possible ──────────
                     * « Signaler un problème » ouvre le formulaire de
                     * réclamation de CETTE commande, dans la foulée.
                     *
                     * Cette branche est celle qui était cassée : quand
                     * l'action n'était pas disponible, on n'affichait qu'un
                     * texte et un lien « Écrire au comptoir ». Ce lien menait
                     * à « Mes réclamations », dont le seul bouton renvoyait à
                     * la liste des commandes, d'où l'on revenait ici — un
                     * cercle sans action, mesuré sur trois écrans.
                     *
                     * Le lien est supprimé (voir la branche `else`) et ce
                     * bouton prend sa place partout où il peut agir. */
                    <form action={`/account/orders/${order.reference}/claim`}>
                      <Button type="submit" variant="secondary" size="sm">
                        Signaler un problème
                      </Button>
                    </form>
                  ) : (
                    /* ── Aucune sortie trompeuse ──────────────────────────
                     * Quand la commande n'est pas encore remise, la
                     * réclamation ne peut pas s'ouvrir. On DIT pourquoi
                     * (`items.claim.reason` : « La réclamation s'ouvre à la
                     * remise de la commande. ») et l'on ne propose AUCUNE
                     * action : c'était le lien « Écrire au comptoir » qui
                     * créait la boucle.
                     *
                     * On n'invente pas non plus un écran de contact qui
                     * n'existe pas : le produit n'a pas de messagerie libre,
                     * et un lien qui promet d'« écrire » sans écrire serait
                     * pire que pas de lien. Le motif porte l'information, et
                     * il est vrai. */
                    <ActionNote reason={items.claim.reason} nextStep={items.claim.nextStep} />
                  )}
                </div>

                <div className="border-t border-lin-200 pt-4">
                  {items.cancel.available ? (
                    /* ── Confirmation en deux temps ──────────────────────
                     * Le bouton unique de cette page annulait la commande au
                     * premier clic, sans motif. `CancelOrder` demande une
                     * confirmation explicite et recueille un motif facultatif
                     * (voir le composant : le pourquoi est documenté là-bas).
                     * L'action serveur reste la même — c'est elle qui vérifie
                     * les droits, écrit `cancelledAt` et envoie le message. */
                    <CancelOrder
                      reference={order.reference}
                      depositLabel={cents(order.deposit?.amountCents ?? view.paidCents)}
                      action={cancelOrderAction}
                    />
                  ) : (
                    <ActionNote
                      reason={items.cancel.reason}
                      nextStep={items.cancel.nextStep}
                      action={{ href: phoneHref, label: `Appeler le comptoir au ${env.brand.phone}` }}
                    />
                  )}
                </div>
              </div>
            </Block>

            <Block title="Arrhes et consignes">
              <DataList dense>
                <DataRow
                  label="Arrhes versées"
                  value={<Money cents={order.deposit?.amountCents ?? Math.max(0, view.paidCents - (order.walletCents ?? 0))} />}
                  hint={`${order.deposit?.percent ?? Math.round((view.paidCents / Math.max(1, view.totals.totalCents)) * 100)} % du total`}
                />
                {(order.walletCents ?? 0) > 0 ? (
                  <DataRow label="Cagnotte imputée" value={<Money cents={order.walletCents ?? 0} />} />
                ) : null}
                <DataRow label="Solde" value={view.balanceDueCents > 0 ? <Money cents={view.balanceDueCents} /> : "Réglé"} />
                <DataRow label="Consigne (Pfand)" value={pfand.active ? "Due" : "Aucun contenant consigné"} />
              </DataList>
              <div className="mt-3 space-y-2">
                {order.deposit?.customerExplanation ? (
                  <LegalNote spec="R20">{order.deposit.customerExplanation}</LegalNote>
                ) : null}
                <LegalNote>{pfand.note}</LegalNote>
              </div>
            </Block>

            {orderClaims.length > 0 ? (
              <Block title="Réclamations sur cette commande">
                <DataList dense>
                  {orderClaims.map((claim) => (
                    <DataRow
                      key={claim.id}
                      label={
                        <>
                          {claim.reference}
                          <span className="block text-small text-ardoise-600">{shortDate(claim.createdAt)}</span>
                        </>
                      }
                      value={<PortalStatus tone={claim.status === "resolved" ? "success" : claim.status === "rejected" ? "danger" : "info"}>{claim.status === "received" ? "Reçue" : claim.status === "under_review" ? "En examen" : claim.status === "resolved" ? "Résolue" : "Refusée"}</PortalStatus>}
                    />
                  ))}
                </DataList>
                <div className="mt-3">
                  <a
                    href="/account/support"
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-md border border-lin-300 bg-white px-3 py-2 text-small font-semibold text-ardoise-800 transition-colors hover:border-ardoise-900 hover:bg-lin-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700"
                  >
                    Suivre les échanges
                  </a>
                </div>
              </Block>
            ) : null}

            {/* « Vous êtes reconnu par votre compte » ne dit rien : personne ne
              * se demande comment il est reconnu, mais tout le monde se demande
              * où l'on voit ses appareils connectés. On nomme la personne, et on
              * donne la porte. */}
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-small text-ardoise-700">
              <span>Connecté en tant que {customer.firstName}</span>
              <a
                href="/account/settings"
                className="inline-flex min-h-11 items-center gap-1.5 rounded-md border border-lin-300 bg-white px-3 py-2 text-small font-semibold text-ardoise-800 transition-colors hover:border-ardoise-900 hover:bg-lin-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700"
              >
                Gérer mes appareils connectés
              </a>
            </p>
          </div>
        </div>

        <LegalNote spec="R6 / R7 / R8 / R9">
          Lot, origine, consignes de conservation et allergènes sont lus dans le système de traçabilité et le catalogue de la
          boutique : le portail les affiche sans jamais les modifier.
        </LegalNote>
        {view.entitlements.withdrawalAt ? (
          <Deadline at={view.entitlements.withdrawalAt} label="Fin du délai de rétractation" tone="info" />
        ) : null}
      </div>
    </PortalPage>
  );
}
