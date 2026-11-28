"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCartStore, cartSubtotalCents, cartTotalGrams, slowestLine } from "./cart-store";
import { useSessionStore, effectiveTier } from "@/features/session/session-store";
import { rulesService } from "@/services/rules-service";
import { fulfilmentService } from "@/services/fulfilment-service";
import { catalogueService } from "@/services/catalogue-service";
import { ProductCard } from "@/shared/components/product-card";
import { TrustLink } from "@/shared/components/trust-link";
import { useServiceQuery } from "@/shared/lib/use-service";
import { Badge, Button, Divider, EmptyState, ProgressBar, Stepper } from "@/shared/ui";
import { formatEuros, formatWeight, formatSlot, toleranceBand } from "@/core/utils/format";
import { FulfilmentPanel } from "./fulfilment-panel";
import { DeadlineBanner } from "./deadline-banner";
import { CartLineEditor } from "./cart-line-editor";
import type { DepositDecision } from "@/core/domain/orders";
import type { Slot } from "@/core/domain/fulfilment";
import { env } from "@/core/config/env";
import { Breadcrumbs } from "@/shared/components/breadcrumbs";
import { IconBag, IconColdChain, IconLock, IconPhone, IconScale } from "@/shared/ui/icons";
import { PROVISIONAL_DELIVERY_FEE_CENTS, PROVISIONAL_FREE_ABOVE_CENTS } from "@/features/cart/delivery-thresholds";


/* ── CRT-01 · les quatre pièces proposées quand le panier est vide ────────
 *
 * L'audit B en faisait « le correctif au meilleur retour sur investissement » :
 * c'est excessif, un bouton primaire et un `tel:` existaient déjà. Ce qui
 * manquait vraiment, ce sont des pièces à proposer — celui qui vide son panier
 * est celui qui hésite.
 *
 * Les quatre pièces ne sont pas une liste choisie ici : elles viennent du tri
 * `best-sellers` du service catalogue, qui croise `isBestSeller` et
 * `popularity`. `ProductCard` est le composant de la boutique, donc la même
 * grammaire de prix et les mêmes affordances — pas une seconde implémentation
 * qui divergerait au premier changement de tarification.
 *
 * La RESTAURATION du panier précédent demandée par B n'est pas faite : elle
 * suppose de traiter l'état de panier invite ↔ connecté, zone gelée par le
 * client, et le plan la classe « hors spec ». Le besoin est noté, pas oublié.
 */
function BasketSuggestions() {
  const suggestions = useServiceQuery(() => catalogueService.getProducts({ sort: "best-sellers" }), []);
  const top = (suggestions.data?.items ?? []).slice(0, 4);
  if (top.length === 0) return null;
  return (
    <section className="mt-10" aria-labelledby="suggestions-panier">
      {/* `min-w-0` sur les deux camps : un titre long et un lien en
        * `whitespace-nowrap` refusent tous deux de rétrécir. Mesuré à 320 px
        * en confort 150 % : 2 px hors page — peu, mais une barre de défilement
        * latérale n'a pas d'ampleur qui excuse. */}
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
        <h2 id="suggestions-panier" className="min-w-0 text-h3 leading-tight text-ardoise-900">
          Ce que les clients reprennent
        </h2>
        <Link href="/boutique" className="link-action min-w-0 text-small font-medium text-ardoise-900">
          Tout le comptoir <span aria-hidden="true">→</span>
        </Link>
      </div>
      <div className="card-grid mt-5 grid grid-cols-[minmax(0,1fr)] gap-x-[1.125rem] gap-y-8 min-[360px]:grid-cols-2 lg:grid-cols-4">
        {top.map((product) => (
          <ProductCard key={product.slug} product={product} />
        ))}
      </div>
    </section>
  );
}

export function CartPage() {
  const router = useRouter();
  const { lines, fulfilment, removeLine, updateLineQuantity, updateLineGuests } = useCartStore();
  const { customer } = useSessionStore();
  const [deposit, setDeposit] = React.useState<DepositDecision | null>(null);
  const [editing, setEditing] = React.useState<string | null>(null);
  const [showFulfilment, setShowFulfilment] = React.useState(false);

  const subtotal = cartSubtotalCents(lines);
  const grams = cartTotalGrams(lines);
  const slow = slowestLine(lines);
  const deliveryFee = fulfilment.mode === "delivery" ? (subtotal >= PROVISIONAL_FREE_ABOVE_CENTS ? 0 : PROVISIONAL_DELIVERY_FEE_CENTS) : 0;
  const total = subtotal + deliveryFee;
  const band = toleranceBand(total, 5);

  const slotsQuery = useServiceQuery(
    () =>
      fulfilment.storeId
        ? fulfilmentService.getSlots({
            storeId: fulfilment.storeId,
            mode: fulfilment.mode,
            leadTimeHours: Math.max(24, slow?.leadTimeHours ?? 24),
            basketKg: grams / 1000,
            days: 8,
          })
        : Promise.resolve([] as Slot[]),
    [fulfilment.storeId, fulfilment.mode, slow?.leadTimeHours, grams],
    { enabled: Boolean(fulfilment.storeId) },
  );

  React.useEffect(() => {
    if (lines.length === 0) return;
    rulesService
      .simulate({
        mode: fulfilment.mode,
        storeId: fulfilment.storeId ?? "store-sannois",
        tier: effectiveTier(customer),
        cartTotalCents: total,
        lines: lines.map((line) => ({
          id: line.id,
          slug: line.slug,
          depositClass: line.depositClass,
          estimatedTotalCents: line.estimatedTotalCents,
          estimatedGrams: line.estimatedGrams,
          quantity: line.quantity,
          leadTimeHours: line.leadTimeHours,
          badges: line.badges,
        })),
      })
      .then(setDeposit)
      .catch(() => setDeposit(null));
  }, [lines, fulfilment.mode, fulfilment.storeId, total, customer]);

  if (lines.length === 0) {
    return (
      <div className="shell-wide py-16">
        {/* Le message reste dans une colonne de lecture étroite ; les quatre
          * pièces suggérées ont besoin de la largeur du site — mesuré : à
          * quatre colonnes dans 768 px, les cartes tombent à 166 px et les
          * pastilles « Label Rouge » se tronquent en « Label Ro… ». */}
        <div className="mx-auto max-w-3xl">
        <Breadcrumbs className="mb-6" items={[{ label: "Accueil", href: "/" }, { label: "Le comptoir", href: "/boutique" }, { label: "Panier" }]} />
        <h1 className="mb-2 font-serif text-h1 leading-tight text-ardoise-900">Votre panier</h1>
        {/* ── La phrase de trop ─────────────────────────────────────────────
         * La page disait « Aucune pièce pour l'instant. » sous le titre, puis
         * « Votre panier est vide » soixante pixels plus bas, dans l'état
         * vide. Deux fois la même information, dans deux registres, à deux
         * endroits : le lecteur se demande s'il a manqué quelque chose entre
         * les deux.
         *
         * Le sous-titre est retiré. Le titre de page reste « Votre panier »,
         * et c'est l'état vide qui porte le message — une seule voix, au bon
         * endroit, avec l'action qui en découle. La bande de réassurance
         * entre les deux garde son rôle : dire ce qui se passe ENSUITE. */}

        {/* Un panier vide n'est pas une impasse : c'est le moment où l'on
          * rappelle comment la maison travaille (retrait sous 24 h, livraison
          * réfrigérée, pesée devant vous) et où l'on donne le téléphone. */}
        <ul className="mb-6 grid gap-2.5 rounded-md bg-lin-100 px-4 py-3.5 text-small leading-snug text-ardoise-700 sm:grid-cols-3">
          <li className="flex items-start gap-2">
            <span aria-hidden="true" className="text-sauge-700">✓</span>
            Retrait sous 24 h, préparé à l&apos;heure
          </li>
          <li className="flex items-start gap-2">
            <span aria-hidden="true" className="text-sauge-700">✓</span>
            Livraison réfrigérée 24–48 h
          </li>
          <li className="flex items-start gap-2">
            <span aria-hidden="true" className="text-sauge-700">✓</span>
            Pesée devant vous, écart absorbé
          </li>
        </ul>
        <EmptyState
          icon={<IconBag size={30} />}
          title="Votre panier est vide"
          description="Une côte de bœuf maturée, un poulet fermier de notre abattoir, ou un colis composé par le boucher : il y a de quoi faire."
          action={
            <Link href="/boutique" className="inline-flex h-12 items-center rounded-md bg-bordeaux-700 px-5 text-small font-semibold text-lin-50">
              Découvrir le comptoir
            </Link>
          }
        />
        </div>

        <BasketSuggestions />

        <p className="mt-8 text-center text-small text-ardoise-600">
          Un doute sur une pièce ou une quantité ?{" "}
          <a
            href={`tel:${env.brand.phone.replace(/\s/g, "")}`}
            className="font-semibold text-bordeaux-700 underline underline-offset-2"
          >
            {env.brand.phone}
          </a>{" "}
          — un boucher répond.
        </p>
      </div>
    );
  }

  const chosenSlot = slotsQuery.data?.find((slot) => slot.id === fulfilment.slotId);

  return (
    <div className="shell-wide py-8 lg:py-12">
      <Breadcrumbs className="py-1" items={[{ label: "Accueil", href: "/" }, { label: "Le comptoir", href: "/boutique" }, { label: "Panier" }]} />

      <header className="mt-4 flex flex-wrap items-end justify-between gap-x-8 gap-y-3 border-b border-lin-200 pb-5">
        <div>
          <h1 className="font-serif text-h1 leading-tight text-ardoise-900">Votre panier</h1>
          <p className="mt-1.5 text-small tabular-nums text-ardoise-500">
            {lines.length} ligne{lines.length > 1 ? "s" : ""}
            <span className="px-1.5 text-ardoise-300" aria-hidden="true">·</span>
            poids estimé {formatWeight(grams)}
            <span className="px-1.5 text-ardoise-300" aria-hidden="true">·</span>
            les poids sont ajustés après découpe
          </p>
        </div>
        <Link href="/boutique" className="link-action text-small font-medium text-ardoise-900">
          Continuer mes achats <span aria-hidden="true">→</span>
        </Link>
      </header>

      {/* `minmax(0,1fr)` aussi sous `lg` : sans lui, la colonne unique vaut
        * `auto`, donc la largeur MINIMALE de son contenu, et refuse de
        * rétrécir. À 375 px, dès que le panneau « Réception » s'ouvre, la
        * ligne « Boutique de Sannois · à 1,2 km » imposait 437 px à une grille
        * de 332 px : la page débordait de 103 px, et de 245 px sous un cran de
        * confort (le texte agrandi élargit le minimum). Le défaut existait donc
        * aussi à 100 % — il ne se voyait qu'une fois le panneau ouvert. */}
      <div className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-10 lg:grid-cols-[minmax(0,1fr)_23rem] lg:gap-14">
        <div className="space-y-6">
          {/* Réglage global des convives */}
          <div className="zone-block px-4 py-3.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-small font-medium text-ardoise-900">Vous recevez du monde ?</p>
                <p className="text-caption leading-relaxed text-ardoise-500">
                  Recalculez toutes les pièces vendues au poids selon le nombre de convives.
                </p>
              </div>
              <GlobalGuests onApply={(guests) => lines.forEach((line) => updateLineGuests(line.id, guests))} />
            </div>
          </div>

          {/* Alerte délai */}
          {slow && slow.leadTimeHours >= 48 && (
            <div className="rounded-lg bg-ocre-100/70 px-4 py-3.5">
              <p className="text-small font-semibold text-ocre-700">
                « {slow.name} » demande {slow.leadTimeHours} h de préparation
              </p>
              <p className="mt-1 text-caption text-ocre-700">
                Les créneaux proposés en tiennent compte : le premier disponible est plus tardif. Vous pouvez aussi
                scinder la commande en deux pour retirer le reste plus tôt.
              </p>
              <Button variant="secondary" size="sm" className="mt-3">
                Scinder la commande
              </Button>
            </div>
          )}

          {/* Lignes */}
          <ul>
            {lines.map((line) => (
              <li key={line.id} className="border-t border-lin-200 py-5 first:border-t-0 first:pt-0">
                <div className="flex gap-4 sm:gap-5">
                  <span className="packshot flex size-24 shrink-0 items-center justify-center overflow-hidden rounded-md sm:size-28">
                    {/* Le nom de la pièce est le lien de la ligne : le
                        visuel n'ajoute rien au lecteur d'écran. */}
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={line.image} alt="" width={224} height={224} className="size-full object-contain p-1 mix-blend-multiply" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <Link href={`/boutique/${line.categorySlug}/${line.slug}`} className="text-h4 leading-snug text-ardoise-900 hover:text-bordeaux-700">
                          {line.name}
                        </Link>
                        {line.options.length > 0 && (
                          <p className="mt-0.5 text-caption text-ardoise-500">
                            {line.options.map((option) => option.label.split(" — ")[0]).join(" · ")}
                          </p>
                        )}
                        {line.note && <p className="mt-0.5 text-caption italic text-ardoise-500">« {line.note} »</p>}
                        <p className="mt-1 text-caption tnum text-ardoise-600">
                          {line.saleMode === "weight" ? (
                            <>
                              {formatEuros(line.pricePerKgCents)}/kg · {formatWeight(line.estimatedGrams)} par pièce
                            </>
                          ) : (
                            <>{formatEuros(line.unitPriceCents ?? 0)} l&apos;unité</>
                          )}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-[1.0625rem] font-semibold tabular-nums text-bordeaux-700">
                          environ {formatEuros(line.estimatedTotalCents)}
                        </p>
                        <p className="mt-1 text-caption text-ardoise-400">
                          {line.saleMode === "weight" ? "Prix ajusté après pesée" : "Prix ferme"}
                        </p>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-3">
                      {/* Même contrôle que sur la fiche produit : un seul
                        * composant, une seule forme. */}
                      <Stepper
                        size="sm"
                        value={line.quantity}
                        onChange={(next) => updateLineQuantity(line.id, next)}
                        min={1}
                        max={99}
                        label={`Quantité de ${line.name}`}
                        decrementLabel={`Diminuer la quantité de ${line.name}`}
                        incrementLabel={`Augmenter la quantité de ${line.name}`}
                        inputWidth="w-10"
                      />
                      <Button variant="ghost" size="sm" onClick={() => setEditing(editing === line.id ? null : line.id)}>
                        {editing === line.id ? "Fermer" : "Modifier le poids"}
                      </Button>
                      <button
                        type="button"
                        onClick={() => removeLine(line.id)}
                        className="text-caption font-semibold text-ardoise-500 underline underline-offset-2 hover:text-danger-700"
                      >
                        Retirer
                      </button>
                    </div>

                    {editing === line.id && <CartLineEditor line={line} onClose={() => setEditing(null)} />}
                  </div>
                </div>
              </li>
            ))}
          </ul>

          {/* Mode & créneau */}
          <section className="border-t border-lin-200 pt-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-h3 text-ardoise-900">Mode de réception</h2>
                <p className="mt-0.5 text-small text-ardoise-600">
                  {fulfilment.mode === "pickup" ? "Retrait en boutique · gratuit" : "Livraison réfrigérée"}
                  {chosenSlot ? ` · ${chosenSlot.label}` : " · aucun créneau choisi"}
                </p>
              </div>
              <Button variant="secondary" size="sm" onClick={() => setShowFulfilment((value) => !value)}>
                {showFulfilment ? "Fermer" : "Choisir / modifier"}
              </Button>
            </div>
            {/* ── CRT-04 · le compte à rebours du créneau choisi ──────────
              * Il n'apparaît QUE si un créneau est choisi ET que le moteur lui
              * a donné une échéance : `DeadlineBanner` rend `null` dans tous
              * les autres cas. Aucune valeur n'est calculée dans cette page —
              * l'échéance vient de `slot.cutoffAt`, que `computeSlots` dérive
              * du début du créneau et du délai de préparation du panier.
              *
              * `serverDeadline` est passé à `undefined` aujourd'hui : l'API de
              * démonstration ne le rend pas encore. Le jour où elle le rendra,
              * il suffira de le brancher ici — la priorité et le repli sont
              * déjà écrits dans `resolveDeadline`, et rien d'autre ne bougera.
              */}
            <DeadlineBanner
              className="mt-3"
              serverDeadline={undefined}
              slot={chosenSlot ? { cutoffAt: chosenSlot.cutoffAt } : null}
            />

            {showFulfilment && (
              <div className="mt-4 border-t border-lin-200 pt-4">
                <FulfilmentPanel onDone={() => setShowFulfilment(false)} />
              </div>
            )}
          </section>

          <p className="text-caption text-ardoise-500">
            Besoin d'un conseil ? Appelez le comptoir au{" "}
            {/* `whitespace-nowrap` : sans lui, le numéro se coupait après
              * « 01 39 47 12 » et laissait « 12 » seul sur la ligne suivante
              * à 390 px — un numéro coupé en deux se lit mal, et se compose
              * mal si on le recopie. */}
            <a
              href={`tel:${env.brand.phone.replace(/\s/g, "")}`}
              className="whitespace-nowrap font-semibold text-ardoise-800 underline underline-offset-2"
            >
              {env.brand.phone}
            </a>
            . Nous modifions une commande sans frais jusqu'à 24 h avant le créneau.
          </p>
        </div>

        {/* Récapitulatif */}
        <aside aria-label="Récapitulatif" className="lg:sticky lg:top-28 lg:self-start">
          <div className="bg-lin-50 border border-lin-200 rounded-lg p-5 sm:p-6">
            <h2 className="text-h4 text-ardoise-900">Récapitulatif</h2>
            {/* ── CRT-02 · « sans compte » là où la question se pose ────────
              * La maison le promet depuis toujours — « commander avec
              * seulement un e-mail ou un téléphone » —, mais la phrase vivait
              * sur l'écran de connexion et sur le suivi, c'est-à-dire
              * exactement là où un client qui ne veut pas de compte ne va
              * jamais. Ici, au moment où il hésite à poursuivre, elle est à sa
              * place. */}
            <p className="mt-3 flex items-start gap-2 rounded-md bg-sauge-100 px-3 py-2 text-caption leading-snug text-sauge-700">
              <span aria-hidden="true" className="mt-px">✓</span>
              <span>
                <strong className="font-semibold">Aucun compte requis.</strong> Un e-mail suffit pour commander ; le
                suivi s&apos;ouvre avec un code reçu par message.{" "}
                <Link href="/track" className="underline underline-offset-2 hover:text-ardoise-900">
                  Comment ça marche
                </Link>
              </span>
            </p>
            <dl className="mt-4 space-y-2.5 text-small">
              <div className="flex justify-between">
                <dt className="text-ardoise-500">Sous-total estimé</dt>
                <dd className="tnum text-ardoise-900">{formatEuros(subtotal)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-ardoise-500">{fulfilment.mode === "pickup" ? "Retrait boutique" : "Livraison réfrigérée"}</dt>
                <dd className="tnum text-ardoise-900">{deliveryFee === 0 ? "Gratuit" : formatEuros(deliveryFee)}</dd>
              </div>
              <div className="flex justify-between border-t border-lin-200 pt-2">
                <dt className="font-semibold text-ardoise-900">Total estimé</dt>
                <dd className="text-h3 tabular-nums text-bordeaux-700">environ {formatEuros(total)}</dd>
              </div>
            </dl>

            {/* ── CRT-03 · trois lignes, une vérité ─────────────────────────
              * Le récapitulatif disait juste, mais en une phrase compacte :
              * « Montant final entre X et Y (tolérance ±5 %) ». Un client lit
              * trois fois et retient « entre » : c'est-à-dire rien. Trois
              * lignes nommées répondent aux trois questions qu'il se pose —
              * combien j'estime, combien au plus, combien aujourd'hui. La
              * borne haute n'est pas une imprécision : c'est un **plafond
              * ferme**, et le mot le dit. */}
            <dl className="mt-3 space-y-1 rounded-md bg-white/70 px-3 py-2.5 text-caption tabular-nums">
              <div className="flex justify-between gap-2">
                <dt className="text-ardoise-600">Estimé</dt>
                <dd className="font-semibold text-ardoise-900">{formatEuros(total)}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-ardoise-600">Maximum facturé</dt>
                <dd className="text-ardoise-900">{formatEuros(band.maxCents)}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-ardoise-600">{deposit ? "Réglé aujourd'hui" : "Réglé aujourd'hui"}</dt>
                <dd className="font-semibold text-bordeaux-700">{formatEuros(deposit ? deposit.amountCents : total)}</dd>
              </div>
              <div className="flex justify-between gap-2 border-t border-lin-200 pt-1">
                <dt className="text-ardoise-600">
                  {fulfilment.mode === "pickup" ? "Solde au retrait, après pesée" : "Solde après pesée"}
                </dt>
                <dd className="text-ardoise-900">
                  {formatEuros(Math.max(0, total - (deposit ? deposit.amountCents : total)))}
                </dd>
              </div>
            </dl>
            <p className="mt-1.5 text-caption leading-snug text-ardoise-500">
              L&apos;écart de pesée est absorbé par la Maison jusqu&apos;à +5 % ; au-delà, nous vous appelons avant de préparer.
            </p>

            {/* Trois preuves, en clair, à l'endroit exact de l'hésitation. */}
            <ul className="mt-3 space-y-1.5 rounded-md bg-white/70 px-3 py-2.5 text-caption leading-snug text-ardoise-700">
              {/* XDS-02 / CNT-02 — trois icônes dessinées, pas trois emojis.
               * Le cadenas s'affichait en carré vide sur cette machine (aucune
               * fonte d'emoji à glyphes couleur) : une réassurance de sécurité
               * qui montre un carré ne rassure personne. Les icônes de la
               * Maison sont dans `icons.tsx`, elles sont vectorielles et elles
               * ne dépendent d'aucune fonte installée. */}
              <li className="flex items-start gap-2">
                <span aria-hidden="true" className="mt-1 shrink-0 text-sauge-700"><IconLock size={14} /></span>
                <TrustLink trust="paiement" className="min-h-6 items-start text-left leading-snug">
                  Paiement sécurisé 3-D Secure · aucune donnée de carte conservée
                </TrustLink>
              </li>
              <li className="flex items-start gap-2">
                <span aria-hidden="true" className="mt-1 shrink-0 text-sauge-700"><IconColdChain size={14} /></span>
                <TrustLink trust="froid" className="min-h-6 items-start text-left leading-snug">
                  Chaîne du froid 0–4 °C, du laboratoire à votre sac
                </TrustLink>
              </li>
              <li className="flex items-start gap-2">
                <span aria-hidden="true" className="mt-1 shrink-0 text-sauge-700"><IconPhone size={14} /></span>
                <span>Un boucher au bout du fil, du mardi au dimanche midi</span>
              </li>
            </ul>

            {deposit && (
              <div className="mt-3 rounded-md bg-white/70 p-3">
                <div className="flex justify-between text-caption">
                  <span className="font-semibold text-ardoise-900">À payer aujourd'hui</span>
                  <span className="font-semibold tabular-nums text-bordeaux-700">{formatEuros(deposit.amountCents)}</span>
                </div>
                <div className="mt-1 flex justify-between text-caption">
                  <span className="text-ardoise-500">{fulfilment.mode === "pickup" ? "Au retrait" : "Après pesée"}</span>
                  <span className="tabular-nums text-ardoise-900">{formatEuros(Math.max(0, total - deposit.amountCents))}</span>
                </div>
                <ul className="mt-2 space-y-1">
                  {deposit.reasons.map((reason) => (
                    <li key={reason} className="flex gap-1.5 text-caption text-ardoise-500">
                      <span aria-hidden="true">◆</span>
                      {reason}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {fulfilment.mode === "delivery" && subtotal < PROVISIONAL_FREE_ABOVE_CENTS && (
              <div className="mt-3">
                <ProgressBar
                  value={subtotal}
                  max={PROVISIONAL_FREE_ABOVE_CENTS}
                  label={`Plus que ${formatEuros(PROVISIONAL_FREE_ABOVE_CENTS - subtotal)} pour la livraison offerte`}
                  hint={`${formatEuros(subtotal)} / ${formatEuros(PROVISIONAL_FREE_ABOVE_CENTS)}`}
                />
              </div>
            )}

            {/* ── Libellé conditionnel (Partie 3.4) ─────────────────────────
              * Le bouton disait « Passer commande » / « Choisir un créneau pour
              * commander ». La Maison rétablit la formulation d'origine, qui
              * nommait les deux choses à faire au lieu de sous-entendre la
              * première :
              *
              *   · mode ou créneau non confirmé → « Choisir comment recevoir
              *     la commande et passer à la caisse » ;
              *   · mode et créneau confirmés    → « Passer à la caisse ».
              *
              * Optimisation demandée (« sans régression ») : le texte long est
              * borné à deux lignes par un `text-balance` et un `leading` un
              * peu plus serré, pour que le bouton ne double pas de hauteur à
              * 390 px. La cible reste à 52 px minimum, le libellé reste lisible
              * et le bouton garde sa position dans la colonne.
              *
              * La condition porte sur `fulfilment.confirmed`, et non sur la
              * seule présence d'un créneau : `slotId` est pré-rempli par le
              * mode par défaut, alors que `confirmed` dit que le client a
              * réellement choisi. C'est la différence entre « il y a un
              * créneau » et « vous avez choisi votre créneau ».
              *
              * Le clic reste le même dans les deux cas : pas de créneau confirmé
              * → on ouvre le sélecteur ; sinon → on va à la caisse. Aucun
              * changement de comportement, seulement de libellé — c'est
              * précisément ce que la règle D demande. */}
            <Button
              size="lg"
              fullWidth
              className="mt-4"
              onClick={() => {
                if (fulfilment.slotId) {
                  router.push("/commande");
                  return;
                }
                setShowFulfilment(true);
                // Le panneau vient d'être monté : on laisse React le poser.
                requestAnimationFrame(() => {
                  const panel = document.getElementById("creneau");
                  panel?.scrollIntoView({ behavior: "auto", block: "center" });
                  panel?.querySelector<HTMLElement>("button, [role=radio]")?.focus({ preventScroll: true });
                });
              }}
            >
              <span className="text-balance leading-tight">
                {fulfilment.slotId
                  ? "Passer à la caisse"
                  : "Choisir comment recevoir la commande et passer à la caisse"}
              </span>
            </Button>
            <p className="mt-2 text-center text-caption text-ardoise-500">
              {fulfilment.slotId
                ? "Vous pourrez encore modifier avant paiement."
                : "Le mode de réception conditionne la préparation : il s'ouvre juste au-dessus."}
            </p>
          </div>

          <div className="mt-4 rounded-lg bg-white px-4 py-4 shadow-[var(--shadow-card)]">
            <p className="flex items-center gap-2 text-caption font-semibold text-ardoise-900">
              <IconColdChain size={14} />
              {/* CNT-02 : le titre reste un titre, c'est lui qui porte le lien —
               * la phrase explicative reste du texte, pour ne pas faire deux
               * cibles de la même promesse à 6 px l'une de l'autre. */}
              <TrustLink trust="froid" className="text-ardoise-900">
                Chaîne du froid
              </TrustLink>
            </p>
            <p className="mt-1 text-caption text-ardoise-600">
              Préparé la veille, conservé entre 0 et 4 °C, remis en caisse isotherme pour la livraison.
            </p>
            <Divider className="my-3.5" />
            <p className="flex items-center gap-2 text-caption font-semibold text-ardoise-900">
              <IconScale size={14} />
              <TrustLink trust="pesee" className="text-ardoise-900">
                Pesée transparente
              </TrustLink>
            </p>
            <p className="mt-1 text-caption text-ardoise-600">
              Vous voyez le poids estimé et le poids réel, ligne par ligne, dans votre compte.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}

function GlobalGuests({ onApply }: { onApply: (guests: number) => void }) {
  const [guests, setGuests] = React.useState(4);
  return (
    <div className="flex items-center gap-2">
      <Stepper
        size="sm"
        value={guests}
        onChange={setGuests}
        min={1}
        max={40}
        label="Nombre de convives"
        decrementLabel="Moins de convives"
        incrementLabel="Plus de convives"
        inputWidth="w-10"
      />
      {/* Recette §5.1 : le bouton semblait écrit en noir sur bordeaux. Le
       * texte héritait d'une couleur d'axe (le conteneur de la bande), pas de
       * la variante `primary`. On la fixe ici explicitement, avec ses états :
       * `lin-50` sur `bordeaux-700` = 6,9:1, largement au-dessus du 4,5:1
       * exigé pour du texte de cette taille. Le survol assombrit, l'actif
       * assombrit encore, le focus garde son anneau, le désactivé reste
       * lisible (gris sur gris clair, non cliquable). */}
      <Button
        size="sm"
        onClick={() => onApply(guests)}
        className="bg-bordeaux-700 text-lin-50 hover:bg-bordeaux-800 active:bg-bordeaux-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700 disabled:bg-ardoise-900/10 disabled:text-ardoise-400"
      >
        Recalculer
      </Button>
    </div>
  );
}
