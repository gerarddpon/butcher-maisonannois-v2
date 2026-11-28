"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Product } from "@/core/domain/catalog";
import { AVAILABILITY_LABEL, type StoreAvailability } from "@/core/domain/availability";
import type { Review, Recipe } from "@/core/domain/orders";
import type { GlossaryEntry } from "@/mocks/data/content";
import { SmartWeightSelector } from "./smart-weight-selector";
import { FulfilmentPicker } from "./fulfilment-picker";
import { useCartStore } from "@/features/cart/cart-store";
import { useSessionStore } from "@/features/session/session-store";
import { ReviewInvite } from "@/features/catalogue/components/review-invite";
import { estimateWeight, guestRange, guestRange as rangeOf, type WeightInput } from "@/core/rules/portioning";
import { formatEuros, formatWeight } from "@/core/utils/format";
import { Badge, Button, InfoTip, Rating, SectionHeader } from "@/shared/ui";
import { TrustLink } from "@/shared/components/trust-link";
import { Dialog } from "@/shared/ui/dialog";
import { toast } from "@/shared/ui/toast";
import { cn } from "@/shared/lib/cn";
import { ProductCard } from "@/shared/components/product-card";
import { ScaleMarker } from "@/shared/components/scale-marker";
import { RatingSummary } from "./rating-summary";
import type { ReviewSummary } from "@/services/review-service";
import { env } from "@/core/config/env";
import { MeasuredCollapse } from "@/shared/components/measured-collapse";
import { IconAging, IconBreed, IconColdChain, IconGrill, IconLeaf, IconMarbling, IconOrigin, IconPhone, IconRuler, IconScale } from "@/shared/ui/icons";

/* Voir `product-card.tsx` et C-4 de REGLES.md §2.1 : la tolérance de pesée
 * vient de la configuration, elle ne s'écrit plus dans un composant. */
const TOLERANCE = env.product.weightTolerancePercent;
const AVAILABILITY_TONE = { in_stock: "success", low: "warning", out: "slate", unknown: "outline" } as const;

/* Options repliées dans « Assaisonnement, mot au boucher » : des réglages de
 * confort, qui ne changent pas la pièce. Ce qui engage la découpe — épaisseur,
 * type de découpe, parage, ficelage — reste visible. */
const REPLIABLE_OPTIONS = ["assaisonnement", "note", "appetit", "enfants"];

/* Chevron partagé par les accordéons de la fiche : toujours présent, orienté
 * selon l'état `open` du `<details>` parent. Le trait reste à 1,75 px et la
 * rotation dure 200 ms — assez pour lire le changement d'état, pas assez pour
 * donner l'impression que la page bouge. */
function Chevron() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      aria-hidden="true"
      className="shrink-0 text-ardoise-500 transition-transform duration-200 group-open:rotate-180"
    >
      <path d="m4 6 4 4 4-4" />
    </svg>
  );
}

export function ProductDetail({
  product,
  reviews,
  ratingSummary,
  crossSell,
  availability,
  crossSellAvailability,
  glossary,
  recipes,
  preference,
  recall,
}: {
  product: Product;
  /** Les commentaires publiés (aperçu de la fiche). */
  reviews: Review[];
  /** Synthèse calculée par `reviewService`, sur TOUS les avis de la pièce. */
  ratingSummary: ReviewSummary;
  crossSell: Product[];
  /** État informatif par boutique, résolu côté serveur et jamais vendeur-gate. */
  availability: StoreAvailability[];
  crossSellAvailability: Record<string, StoreAvailability[]>;
  glossary: GlossaryEntry[];
  recipes: Recipe[];
  /** Préférence d'atelier du client connecté (F-16). Absente pour un visiteur. */
  preference?: { summary: string; note: string; thicknessMm: number | null } | null;
  /** Rappel(s) publiés sur cette pièce. Transmis par la page, qui les a lus :
   *  un composant client ne va pas chercher lui-même une donnée de sécurité. */
  recall?: { lotCode: string } | null;
}) {
  const router = useRouter();
  const { addLine, lastGuests, openDrawer } = useCartStore();
  const { customer } = useSessionStore();

  const [weight, setWeight] = React.useState<WeightInput>({
    inputMode: product.saleMode === "weight" ? "guests" : "piece",
    guests: lastGuests,
    appetite: "normal",
    grams: product.portion.defaultGrams,
    pieces: 1,
    variantId: product.variants[0]?.id,
  });
  const [options, setOptions] = React.useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {};
    product.preparationOptions.forEach((option) => {
      if (option.type === "single" && option.defaultValue) initial[option.id] = option.defaultValue;
    });
    return initial;
  });
  const [note, setNote] = React.useState(preference?.note ?? "");

  /* Pré-remplissage de l'épaisseur : la préférence est en millimètres, les
   * options du catalogue en centimètres. On choisit l'option la plus proche
   * plutôt que d'inventer un format qui n'existe pas à la découpe. */
  const preferredThickness = React.useMemo(() => {
    if (!preference?.thicknessMm) return null;
    const option = product.preparationOptions.find((candidate) => candidate.id === "epaisseur");
    const target = preference.thicknessMm / 10;
    let best: { id: string; distance: number } | null = null;
    for (const value of option?.values ?? []) {
      const match = /^(\d+(?:[.,]\d+)?)cm$/.exec(value.id);
      if (!match) continue;
      const distance = Math.abs(Number.parseFloat(match[1].replace(",", ".")) - target);
      if (!best || distance < best.distance) best = { id: value.id, distance };
    }
    return best && best.distance <= 1.5 ? best.id : null;
  }, [preference?.thicknessMm, product.preparationOptions]);
  const [activeMedia, setActiveMedia] = React.useState(0);
  const [depositOpen, setDepositOpen] = React.useState(false);
  const [zoomOpen, setZoomOpen] = React.useState(false);
  const [stickyVisible, setStickyVisible] = React.useState(false);

  /* Les avis réellement affichés sur la fiche : au plus `PDP_REVIEWS_MAX`
   * (4 par défaut), et strictement zéro si le réglage vaut zéro. Le service
   * reçoit déjà la borne, ceci ne fait que garantir l'affichage quand la
   * réponse vient d'un cache construit avant le changement de réglage. */
  const shownReviews = reviews.slice(0, env.product.pdpReviewsMax);
  const ctaRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setStickyVisible(!entry?.isIntersecting), { rootMargin: "-120px" });
    if (ctaRef.current) observer.observe(ctaRef.current);
    return () => observer.disconnect();
  }, []);

  /* L'épaisseur enregistrée prend la main **si** le client n'a rien choisi :
   * une préférence pré-remplit, elle ne verrouille pas. */
  React.useEffect(() => {
    if (!preferredThickness) return;
    setOptions((current) => (current.epaisseur ? current : { ...current, epaisseur: preferredThickness }));
  }, [preferredThickness]);

  const estimate = estimateWeight(weight, { product, tolerancePercent: TOLERANCE });
  /* Ce que le boucher fait si la cliente ne touche à rien : les valeurs par
   * défaut publiées dans la fiche, en clair. */
  const defaultPreparation = product.preparationOptions
    .filter((option) => option.type !== "text" && !REPLIABLE_OPTIONS.includes(option.id))
    .map((option) => option.values?.find((value) => value.id === option.defaultValue)?.label ?? option.values?.[0]?.label)
    .filter(Boolean)
    .join(" · ");
  const foldedOptions = product.preparationOptions.filter((option) => REPLIABLE_OPTIONS.includes(option.id));

  const guests = rangeOf(product.portion, Math.max(estimate.grams, product.portion.minGrams), weight.appetite ?? "normal");
  const chosenOptions = product.preparationOptions
    .filter((option) => option.type !== "text" && options[option.id])
    .map((option) => ({
      optionId: option.id,
      valueId: options[option.id]!,
      label: option.values?.find((value) => value.id === options[option.id])?.label ?? "",
    }));

  const requiresDeposit = product.depositClass !== "standard";
  const heavyNotice = estimate.grams > product.portion.heavyGrams;

  /* ── L'avis de rappel doit arrêter la main, pas seulement l'œil ───────
   *
   * La fiche affichait un bandeau « ne pas consommer » en haut, et quatre
   * boutons « Ajouter · 89,82 € » plus bas, tous actifs. Un rappel qui
   * n'infléchit aucun geste n'est qu'un texte.
   *
   * On ne bloque PAS l'achat : le rappel porte sur un LOT précis
   * (« Lot BO-2610-033 »), pas sur la recette. Le produit est sain dès que le
   * lot est écarté — le bloquer indéfiniment punirait la Maison et
   * priverait le client d'une pièce qu'elle peut fournir à nouveau.
   *
   * On demande donc une reconnaissance explicite, une fois, au moment et à
   * l'endroit exacts du geste d'achat : le client lit le motif et le numéro
   * de lot, puis confirme avoir pris connaissance de l'avis. C'est le
   * principe de l'accusé de réception, appliqué là où il sert.
   *
   * `recallAcknowledged` n'est pas persisté : c'est une décision liée à cette
   * fiche, à cet instant. Recharger la page redemande la lecture — on ne
   * graisse pas un consentement de sécurité.
   */
  const [recallAcknowledged, setRecallAcknowledged] = React.useState(false);
  const blockedByRecall = Boolean(recall) && !recallAcknowledged;

  const add = () => {
    addLine({
      product,
      input: { ...weight, variantId: options["__variant"] },
      options: chosenOptions,
      note: note.trim() || undefined,
      tolerancePercent: TOLERANCE,
    });
    toast({
      tone: "success",
      title: `${product.shortName} ajouté au panier`,
      description: `environ ${formatWeight(estimate.grams)} · ${formatEuros(estimate.priceCents)} — prix ajusté après pesée`,
      action: { label: "Voir le panier", onClick: openDrawer },
    });
  };

  const productJsonLd = null;

  return (
    <>
      {/* `grid-cols-[minmax(0,1fr)]` en base : sans gabarit explicite, la
         * colonne implicite est en `auto`, et son minimum est le contenu.
         * Mesuré à 320 px en confort 150 % : la colonne réclamait 388 px dans
         * 260 disponibles — 98 px hors page, sur **chaque** fiche produit. */}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-11 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:gap-16">
        {/* ── Galerie ─────────────────────────────────────────────── */}
        <div className="lg:sticky lg:top-28 lg:self-start">
          <div
            className={cn(
              "overflow-hidden rounded-lg border border-lin-200",
              // Une planche illustrée est posée sur son propre fond lin : un
              // cadre blanc la ferait flotter. Le packshot photo, lui, a
              // besoin du blanc pour se détacher.
              product.media[0]?.kind === "illustration" ? "bg-lin-100" : "bg-white",
            )}
          >
            <button
              type="button"
              onClick={() => setZoomOpen(true)}
              /* 3/2 : la galerie et ses vignettes reçoivent des sources
                 1408 × 768. Un cadre carré les rognait de 43 % en largeur —
                 on perdait le sens de la découpe. */
              className="block aspect-[3/2] w-full cursor-zoom-in"
              aria-label="Agrandir la photo du produit"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={product.media[activeMedia]?.src}
                alt={product.media[activeMedia]?.alt ?? product.name}
                width={1200}
                height={800}
                className="h-full w-full object-cover"
              />
            </button>
            {/* Repère d'échelle : la mesure de la pièce de référence, sur la
              * photo. Elle ne prétend pas que l'image est à l'échelle — elle
              * donne le chiffre que la photo ne peut pas donner. */}
            {product.scale && activeMedia === 0 && (
              <div className="border-t border-lin-200 bg-lin-50 px-4 py-3">
                <ScaleMarker
                  lengthCm={product.scale.lengthCm}
                  thicknessCm={product.scale.thicknessCm}
                  referenceGrams={product.scale.referenceGrams}
                />
              </div>
            )}
          </div>
          <div className="mt-3 flex gap-2" role="tablist" aria-label="Photos du produit">
            {product.media.map((media, index) => {
              /* Le mot affiché en bas de la vignette — « Cru », « Cuit »,
               * « Dessin », « Détail ». Il est calculé une seule fois et sert
               * aux deux endroits : le texte visible ET le nom accessible.
               * Audit de clôture : le nom ne le reprenait pas, d'où un
               * `label-content-name-mismatch` (WCAG 2.5.3) sur la vignette. */
              const kindLabel =
                media.kind === "packshot"
                  ? "Cru"
                  : media.kind === "cooked"
                    ? "Cuit"
                    : media.kind === "illustration"
                      ? "Dessin"
                      : "Détail";
              return (
              <button
                key={media.id}
                role="tab"
                aria-selected={index === activeMedia}
                /* Le nom accessible était le texte alternatif de l'IMAGE, qui
                 * est vide sur les planches : deux vignettes s'annonçaient
                 * « bouton » et rien d'autre. On nomme maintenant vue + contenu,
                 * en commençant par le mot que l'écran affiche. */
                aria-label={`Vue ${index + 1} sur ${product.media.length} — ${kindLabel}${media.alt ? `, ${media.alt}` : ""}`}
                onClick={() => setActiveMedia(index)}
                className={cn(
                  "relative aspect-[3/2] w-20 overflow-hidden rounded-xs border-2 transition-colors",
                  index === activeMedia ? "border-ardoise-900" : "border-transparent hover:border-lin-400",
                )}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={media.src} alt={media.alt} className="h-full w-full object-cover" />
                <span className="absolute bottom-0 left-0 right-0 bg-ardoise-900/95 py-0.5 text-center text-small font-semibold tracking-[0.02em] text-lin-50">
                  {kindLabel}
                </span>
              </button>
              );
            })}
          </div>
          <p className="mt-3 text-caption text-ardoise-500">
            {product.media[activeMedia]?.kind === "illustration"
              ? "Dessin de présentation, non contractuel : il montre la pièce telle que nous la coupons, pas la pièce qui sera dans votre sac — la photo arrivera. Les mesures de la pièce de référence sont données à droite."
              : product.saleMode === "weight"
                ? "Photos non contractuelles et non à l'échelle : le persillé et la forme varient d'une pièce à l'autre — les mesures de la pièce de référence sont données à droite."
                : "Photo de présentation : la pièce livrée peut varier légèrement de forme et de couleur selon l'arrivage."}
          </p>
        </div>

        {/* ── Colonne achat ───────────────────────────────────────── */}
        <div>
          {/* Étiquettes de métadonnées (recette §4.1) : « Maturé 28 jours »,
           * « Viande Bovine Française », « Bleu-Blanc-Cœur » se lisaient comme
           * des titres — même corps que le résumé, même graisse. Elles passent
           * un cran sous la légende (11 px), en capitales espacées, et
           * gardent leur pastille. Elles restent donc lisibles sans jamais
           * concurrencer le nom de la pièce. `flex-wrap` + `gap` : sur
           * téléphone elles s'enroulent, elles ne débordent pas. */}
          <div className="flex flex-wrap gap-1.5">
            {product.badges.slice(0, 1).map((badge) => (
              <Badge key={badge} tone="brass" size="sm">
                {badge}
              </Badge>
            ))}
            {product.labels.slice(0, 3).map((label) => (
              <Badge key={label.key} tone="outline" size="sm">
                {label.shortLabel}
              </Badge>
            ))}
          </div>

          <h1 className="mt-3 font-serif text-h1 text-ardoise-900">{product.name}</h1>
          <p className="mt-2 text-body text-ardoise-600">{product.summary}</p>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <Rating average={product.ratings.average} count={product.ratings.count} />
            <a href="#avis" className="tap text-caption font-semibold text-bordeaux-700 underline underline-offset-2">
              Lire les avis
            </a>
          </div>

          {/* Prix au kilo — bloc respirant, un seul accent bordeaux */}
          <div className="mt-6 flex flex-wrap items-end justify-between gap-4">
            <div>
              {product.saleMode === "weight" ? (
                <>
                  <p className="flex items-baseline gap-1.5 text-bordeaux-700">
                    <span className="font-serif text-[2.25rem] leading-none tabular-nums">
                      {formatEuros(product.pricePerKgCents)}
                    </span>
                    <span className="text-small font-normal text-ardoise-500">/ kg TTC</span>
                  </p>
                  {/* ── UNE SEULE UNITÉ DANS L'EN-TÊTE ─────────────────────
                   * La ligne lisait « soit 22,46 € par personne (450 g) pour
                   * cette portion ». Le client voyait donc deux montants pour
                   * la même pièce — 49,90 €/kg et 22,46 € — sans que rien ne
                   * dise pourquoi ils diffèrent, et le second n'était pas un
                   * prix : c'était une division.
                   *
                   * L'en-tête ne parle plus que du PRIX AU KILO, qui est le
                   * prix de vente réel. La portion conseillée est une
                   * information utile, mais elle appartient à l'endroit où l'on
                   * choisit la quantité — et là, elle est déjà dite, avec le
                   * montant estimé ET sa fourchette. Répétée ici, elle
                   * concurrençait le prix de vente sans le qualifier. */}
                  <p className="mt-2 text-caption text-ardoise-500">
                    Portion conseillée : {formatWeight(product.portion.gramsPerPerson)} par personne
                  </p>
                </>
              ) : (
                <>
                  <p className="font-serif text-[2.25rem] leading-none tabular-nums text-bordeaux-700">
                    {formatEuros(product.unitPriceCents ?? 0)}
                  </p>
                  <p className="mt-2 text-caption text-ardoise-500">{product.priceFromLabel}</p>
                </>
              )}
            </div>
            <p className="inline-flex items-center gap-1.5 text-caption font-medium text-sauge-700">
              <span className="size-1.5 rounded-full bg-sauge-600" aria-hidden="true" />
              {product.leadTimeHours === 0 ? "Prêt dès demain 10h" : `Sur commande · ${product.leadTimeHours} h`}
            </p>
          </div>

          {/* ── Disponibilité par boutique — derrière un réglage, FERMÉ ──────
            * `env.product.showAvailability` (défaut `false`, voir
            * `src/core/config/env.ts`). Fermée, la section ne rend rien du
            * tout : pas de cadre vide, pas de titre orphelin.
            *
            * Pourquoi la fermer par défaut : la liste grandit d'une ligne à
            * chaque boutique ouverte au back-office, et elle ne dit rien que
            * le sélecteur de créneau ne dise au moment de commander. Elle a
            * par ailleurs été retirée des CARTES produit (voir
            * `product-card.tsx`) : c'est elle qui faisait varier leur hauteur
            * selon le nombre de points de vente.
            *
            * `availability.length > 0` reste indispensable quand le réglage
            * est ouvert : une fiche sans donnée ne doit pas afficher un cadre
            * vide avec son titre. */}
          {env.product.showAvailability && availability.length > 0 && (
          <section aria-labelledby="availability-heading" className="mt-4 rounded-md border border-lin-200 bg-lin-50 p-3.5">
            <h2 id="availability-heading" className="text-caption font-semibold text-ardoise-800">
              Disponibilité par boutique
            </h2>
            <ul aria-label="États indicatifs par boutique" className="mt-2 flex flex-wrap gap-1.5">
              {availability.map((entry) => (
                <li key={entry.storeId}>
                  <Badge tone={AVAILABILITY_TONE[entry.state]} size="sm">
                    {entry.storeName} · {AVAILABILITY_LABEL[entry.state]}
                  </Badge>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-caption leading-snug text-ardoise-500">
              Information indicative : elle ne réserve pas la pièce et ne bloque pas l&apos;ajout au panier. La boutique confirme la préparation.
            </p>
          </section>
          )}

          {/* Smart Weight Selector */}
          <div className="mt-5">
            <SmartWeightSelector product={product} value={weight} onChange={setWeight} tolerancePercent={TOLERANCE} />
          </div>

          {/* Options de découpe */}
          {product.preparationOptions.filter((o) => o.type !== "text").length > 0 && (
            <div className="mt-6 space-y-5 border-t border-lin-200 pt-6">
              <h3 className="text-small font-semibold tracking-[0.02em] text-ardoise-500">
                Votre découpe, votre préparation
              </h3>
              {/* ── Deux catégories, deux places ─────────────────────────────
                * Huit décisions avant le bouton, c'était trop : l'audit a
                * raison. Mais toutes ne se valent pas. Ce qui change la pièce
                * qui sera dans le sac (épaisseur, type de découpe, parage,
                * ficelage) reste visible. Ce qui est un réglage de confort —
                * l'assaisonnement, le mot au boucher — reste accessible mais
                * replié. La cliente qui ne touche à rien obtient la découpe
                * standard : c'est écrit sous le titre. */}
              <p className="text-caption leading-snug text-ardoise-500">
                Par défaut, nous coupons à{" "}
                <span className="font-medium text-ardoise-800">
                  {defaultPreparation}
                </span>
                . Vous pouvez changer, ou nous laisser faire.
              </p>
              {product.preparationOptions
                .filter((option) => option.type !== "text" && !REPLIABLE_OPTIONS.includes(option.id))
                .map((option) => (
                  <fieldset key={option.id}>
                    <legend className="text-caption font-semibold text-ardoise-700">{option.label}</legend>
                    {option.help && <p className="mt-0.5 text-caption text-ardoise-500">{option.help}</p>}
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {option.values?.map((value) => {
                        const active = options[option.id] === value.id;
                        return (
                          <button
                            key={value.id}
                            type="button"
                            aria-pressed={active}
                            onClick={() => setOptions({ ...options, [option.id]: value.id })}
                            className={cn(
                              /* « Petit appétit », « Fine (5mn) » : ce sont des
                               * choix, pas des titres. Un cran sous le corps
                               * de texte, et une bordure neutre claire au
                               * repos — la bordure `lin-400` dessinait un
                               * cadre sombre autour de chaque option. */
                              /* Point 4 : les options (« Petit appétit »,
                               * « Fine (5 mn) ») se lisaient comme des titres.
                               * 12 px, et un rayon de contrôle homogène — y
                               * compris l'épaisseur, qui gardait la pilule. */
                              "inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-control border px-3 text-[0.75rem] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700",
                              active
                                ? "border-ardoise-900 bg-ardoise-900 text-lin-50"
                                : "border-lin-400 bg-white text-ardoise-700 hover:border-ardoise-500 hover:bg-lin-50",
                            )}
                          >
                            {active && <CheckMark />}
                            {value.label}
                            {value.surchargeCents ? (
                              <span className="ml-1 text-caption opacity-80">+{formatEuros(value.surchargeCents)}</span>
                            ) : null}
                          </button>
                        );
                      })}
                    </div>
                  </fieldset>
                ))}

              {foldedOptions.length > 0 && (
                <details className="group overflow-hidden rounded-lg border border-lin-300 bg-white">
                  <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-3.5 py-2.5 text-small font-medium text-ardoise-900 transition-colors hover:bg-lin-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-bordeaux-700 [&::-webkit-details-marker]:hidden">
                    <span>
                      Assaisonnement, mot au boucher
                      <span className="ml-1.5 font-normal text-ardoise-500">(facultatif)</span>
                    </span>
                    <Chevron />
                  </summary>
                  <div className="space-y-4 border-t border-lin-200 px-3.5 py-3.5">
                    {foldedOptions
                      .filter((option) => option.type !== "text")
                      .map((option) => (
                        <fieldset key={option.id}>
                          <legend className="text-caption font-semibold text-ardoise-700">{option.label}</legend>
                          {option.help && <p className="mt-0.5 text-caption text-ardoise-500">{option.help}</p>}
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {option.values?.map((value) => {
                              const active = options[option.id] === value.id;
                              return (
                                <button
                                  key={value.id}
                                  type="button"
                                  aria-pressed={active}
                                  onClick={() => setOptions({ ...options, [option.id]: value.id })}
                                  className={cn(
                                    /* Point 4 : les options (« Petit appétit »,
                               * « Fine (5 mn) ») se lisaient comme des titres.
                               * 12 px, et un rayon de contrôle homogène — y
                               * compris l'épaisseur, qui gardait la pilule. */
                              "inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-control border px-3 text-[0.75rem] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700",
                                    active
                                      ? "border-ardoise-900 bg-ardoise-900 text-lin-50"
                                      : "border-lin-300 bg-white text-ardoise-700 hover:border-ardoise-500 hover:bg-lin-50",
                                  )}
                                >
                                  {active && <CheckMark />}
                                  {value.label}
                                </button>
                              );
                            })}
                          </div>
                        </fieldset>
                      ))}
                    {foldedOptions.some((option) => option.type === "text") && (
                  <div>
                    <label htmlFor="butcher-note" className="text-caption font-semibold text-ardoise-700">
                      Un mot pour le boucher
                    </label>
                    {/* F-16 : la préférence enregistrée pré-remplit la ligne, et
                      * le client voit d'où vient le texte — sinon il croirait
                      * l'avoir écrit lui-même. */}
                    {preference ? (
                      <p className="mt-1 mb-1.5 rounded-xs bg-lin-100 px-2.5 py-1.5 text-caption leading-relaxed text-ardoise-700">
                        Préférence de votre compte : <span className="font-medium">{preference.summary}</span>.{" "}
                        <a href="/account/butchery" className="underline underline-offset-2">
                          La modifier
                        </a>
                      </p>
                    ) : null}
                  <textarea
                    id="butcher-note"
                    value={note}
                    maxLength={200}
                    onChange={(event) => setNote(event.target.value)}
                    rows={2}
                    placeholder="Ex. bien persillée si possible, pas trop de gras…"
                    className="mt-1.5 w-full rounded-xs border border-lin-400 bg-white p-3 text-small focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700"
                  />
                    <p className="mt-1 text-right text-caption tnum text-ardoise-400">{note.length}/200</p>
                    {/* R9 : la fiche accepte une note libre (allergie, découpe) —
                      * l'avertissement de contamination croisée doit donc être
                      * ici aussi, pas seulement dans le compte. */}
                    <p className="mt-1.5 text-caption leading-relaxed text-ardoise-600">
                      Allergies : notre atelier manipule l'ensemble des allergènes. Une consigne est transmise au boucher, mais
                      l'absence totale de traces ne peut pas être garantie (contamination croisée).
                    </p>
                  </div>
                )}
                  </div>
                </details>
              )}
            </div>
          )}

          {/* CTA */}
          <div ref={ctaRef} className="mt-5">
            {/* ── L'argent, dit avant la décision ──────────────────────────
              * L'audit relève que la règle des arrhes arrivait APRÈS le bouton
              * et en 12,5 px : la cliente découvrait en caisse qu'on lui
              * demandait la moitié du prix aujourd'hui. Elle est désormais
              * au-dessus du bouton, en 14 px, avec le montant du jour calculé
              * sur l'estimation courante — pas « 50 % » dans le vide. */}
            {(requiresDeposit || heavyNotice) && (
              <div className="mb-3 space-y-2 rounded-md bg-lin-100 px-4 py-3 text-small leading-snug text-ardoise-800">
                {requiresDeposit && (
                  <p>
                    <span className="font-semibold text-ardoise-900">Aujourd'hui : arrhes de 50 %</span>
                    {" — soit "}
                    <span className="font-semibold tabular-nums">{formatEuros(Math.round(estimate.priceCents / 2))}</span>.
                    {" "}Le solde se règle au retrait, après pesée.{" "}
                    <button
                      type="button"
                      onClick={() => setDepositOpen(true)}
                      className="tap font-medium text-bordeaux-700 underline underline-offset-2"
                    >
                      Pourquoi des arrhes ?
                    </button>
                  </p>
                )}
                {heavyNotice && (
                  <p className="text-ocre-700">
                    <span className="font-semibold">Grosse pièce</span> ({formatWeight(estimate.grams)}) : préparée sur
                    commande, comptez 24 h de plus.
                  </p>
                )}
              </div>
            )}

            {/* ── Le geste d'achat, et le rappel ──────────────────────────
              * Sans rappel : le bouton d'achat, inchangé.
              *
              * Avec rappel : c'est la reconnaissance qui prend la place du
              * bouton, et non un texte ajouté à côté de lui. Le client lit le
              * lot et le motif — pas un résumé de notre invention, la phrase
              * écrite par la Maison — puis coche, et l'achat redevient
              * possible. Une case à cocher est le seul contrôle qui rende
              * l'acquiescement explicite et consultable par un lecteur
              * d'écran (`role=checkbox`, annoncé « coché »).
              *
              * Le prix reste visible pendant ce temps : on n'entoure pas
              * l'information de flou, on change l'ordre des gestes. */}
            {blockedByRecall ? (
              <div className="rounded-lg border-2 border-bordeaux-700 bg-bordeaux-50 p-4">
                <p className="text-small font-semibold text-bordeaux-800">
                  Cette pièce fait l&apos;objet d&apos;un rappel
                </p>
                <p className="mt-1 text-caption leading-relaxed text-ardoise-700">
                  Lot <strong className="tabular-nums">{recall?.lotCode}</strong> — lire l&apos;avis complet en haut de
                  cette page avant de commander.
                </p>
                <label className="mt-3 flex cursor-pointer items-start gap-3 text-small leading-relaxed text-ardoise-800">
                  <input
                    type="checkbox"
                    checked={recallAcknowledged}
                    onChange={(event) => setRecallAcknowledged(event.target.checked)}
                    className="mt-0.5 size-5 shrink-0 cursor-pointer accent-bordeaux-700"
                  />
                  <span>J&apos;ai pris connaissance de l&apos;avis de rappel et je souhaite commander cette pièce.</span>
                </label>
                {/* `disabled={blockedByRecall}` et non `disabled` : écrit en
                  * attribut nu, le bouton restait désactivé quoi qu'il arrive
                  * — la case cochée ne le rendait jamais actif. Défaut vu en
                  * mesurant l'état après clic, pas en relisant le code. */}
                {/* Pas de prix dans ce bouton : il figure juste au-dessus dans
                  * l'estimation, et dans la barre collante. Le répéter ici
                  * forçait le libellé sur deux lignes à 390 px, pour une
                  * information déjà présente deux fois. */}
                <Button size="xl" fullWidth disabled={blockedByRecall} onClick={add} className="mt-3">
                  Ajouter au panier
                </Button>
              </div>
            ) : (
              /* ── Le prix, une fois ──────────────────────────────────────
               * Le bouton repetait le montant de l'estimation : « environ
               * 89,82 € » apparaissait en 34 px dans la ligne de synthèse,
               * puis de nouveau dans le bouton, 40 px plus bas. Deux
               * affichages du même chiffre à deux tailles différentes ne
               * renforcent pas l'information : ils font douter qu'il s'agisse
               * du même montant.
               *
               * Le bouton redevient un verbe. Le montant reste là où il se
               * décide — dans la synthèse, avec sa fourchette — et dans la
               * barre collante quand on a fait défiler. La cohérence avec
               * l'état « rappel » (qui, lui, n'a jamais porté de prix) est un
               * bénéfice secondaire : les deux boutons se ressemblent enfin. */
              <Button size="xl" fullWidth onClick={add}>
                Ajouter au panier
              </Button>
            )}

            {/* Le retrait et le créneau se décident ici, pas trois écrans plus
              * loin (F-18 / F-36) : la ligne qui affirmait « dès demain 9h »
              * quel que soit le jour devient un créneau réel, calculé. */}
            <FulfilmentPicker leadTimeHours={product.leadTimeHours} basketKg={estimate.grams / 1000} />

            <ul className="mt-6 space-y-1.5 text-caption leading-relaxed text-ardoise-600">
              <li className="flex items-start gap-2">
                <span aria-hidden="true" className="mt-px text-sauge-700">✓</span>
                {product.saleMode === "weight"
                  ? `Prix ajusté après pesée · vous ne payez jamais plus de ${TOLERANCE} % au-dessus de l'estimation`
                  : "Prix ferme, à la pièce · aucun ajustement après commande"}
              </li>
            </ul>


            {customer && (customer.tier === "trusted" || customer.tier === "reliable") && customer.customerFacingBenefit && (
              <p className="mt-2.5 flex items-start gap-2 rounded-lg bg-sauge-100/70 px-4 py-2.5 text-caption text-sauge-700">
                <span aria-hidden="true">★</span>
                {customer.customerFacingBenefit}
              </p>
            )}

            <a
              href="tel:0139471212"
              className="mt-3 flex min-h-11 items-center justify-center gap-2 rounded-pill border border-lin-400 text-small font-medium text-ardoise-800 transition-colors hover:border-ardoise-900 hover:bg-white"
            >
              <IconPhone size={16} /> Une hésitation ? Appelez le boucher
            </a>
          </div>

          {/* Fiche technique — dans une zone tonale : c'est du savoir, pas de
            * l'achat. Avant, ces deux blocs (fiche + lexique) étaient deux
            * surfaces blanches séparées par un simple filet, au même poids
            * visuel que le bouton d'ajout au panier. */}
          {/* ── PRD-01 · la référence se replie, l'achat ne se replie pas ────
            * La fiche mesurait 10 134 px de haut à 390 px, dix blocs de
            * référence déroulés d'office. Audit B : « le contenu le plus long
            * et l'intention la plus forte vivent sur la même page, en guerre
            * l'un contre l'autre ». Le principe retenu est celui du rapport :
            * **figer la boîte d'achat** — sélecteur, prix, bouton, contraintes
            * — et **replier la référence** derrière des résumés qui disent ce
            * qu'il y a dedans.
            *
            * Trois précautions que B ne pouvait pas prendre :
            *   · rien ne disparaît du DOM — `<details>` est natif, se déplie
            *     au clavier, et fonctionne sans JavaScript ;
            *   · le résumé **annonce le contenu** (race, origine, maturation…)
            *     au lieu de dire « en savoir plus », et tient en une seule
            *     ligne pour ne pas payer 130 px de haut sur mobile ;
            *   · les informations de sécurité et de conformité (traçabilité,
            *     conservation) restent visibles, hors accordéon : les replier
            *     reviendrait à cacher ce que la loi demande de montrer. */}
          {/* ══ LA FICHE DU BOUCHER — dépliée, ou repliée À LA MESURE ══════
           * Elle était un accordéon fermé par défaut (`<details open={false}>`),
           * c'est-à-dire du contenu de référence caché derrière un clic, avec
           * en plus deux en-têtes empilés qui annonçaient la même chose.
           *
           * Elle redevient une section ouverte, et c'est sa HAUTEUR qui
           * décide : au-delà de `FICHE_COLLAPSE_PX` (560 px, réglable), elle
           * se replie derrière « Afficher plus » ; en dessous, elle s'affiche
           * entière et aucun lien n'apparaît. Une fiche courte n'a pas à
           * payer un clic pour rien.
           *
           * Les informations de sécurité et de conformité ne passent jamais
           * dans le repli : elles vivent plus bas, hors de ce bloc. */}
          <section className="zone-block mt-8 px-5 py-4 sm:px-6" aria-labelledby="fiche-titre">
            <div className="flex items-center gap-2">
              <IconAging size={16} aria-hidden="true" />
              <p className="overline">Tout savoir</p>
            </div>
            <h2 id="fiche-titre" className="mt-1 text-h3 leading-tight text-ardoise-900">
              La fiche du boucher
            </h2>
            <p className="mt-1 max-w-[60ch] text-small leading-relaxed text-ardoise-600">
              Race, origine, maturation, découpe, conservation.
            </p>
            <MeasuredCollapse className="mt-5">
              <dl className="mt-5 grid gap-x-8 gap-y-5 border-t border-zone-line pt-5 sm:grid-cols-2">
              {product.breed && <SheetRow icon={<IconBreed size={16} />} label="Race / espèce" value={product.breed} />}
              <SheetRow
                icon={<IconOrigin size={16} />}
                label="Origine"
                value={
                  <span>
                    {product.origin.region ? `${product.origin.region}, ${product.origin.country}` : product.origin.country}
                    {product.origin.producer && <span className="block text-caption text-ardoise-500">{product.origin.producer}</span>}
                  </span>
                }
              />
              <SheetRow
                icon={<IconAging size={16} />}
                label="Maturation"
                value={product.maturation ? `${product.maturation.days} jours · ${product.maturation.method}` : "Non maturée"}
              />
              {product.persillage && (
                <SheetRow
                  icon={<IconMarbling size={16} />}
                  label="Persillé (BMS)"
                  value={
                    <span className="flex items-center gap-2">
                      <span className="flex gap-0.5" aria-hidden="true">
                        {Array.from({ length: 12 }).map((_, index) => (
                          <span key={index} className={cn("h-3 w-1.5 rounded-[1px]", index < product.persillage!.bms ? "bg-bordeaux-700" : "bg-lin-200")} />
                        ))}
                      </span>
                      <span className="tabular-nums">{product.persillage.bms}/12</span>
                    </span>
                  }
                />
              )}
              {product.scale && (
                <SheetRow
                  icon={<IconRuler size={16} />}
                  label="Dimensions de la pièce de référence"
                  value={
                    <span className="tabular-nums">
                      {product.scale.lengthCm} cm de long
                      {product.scale.thicknessCm ? ` · ${product.scale.thicknessCm} cm d'épaisseur` : ""}
                      {product.scale.referenceGrams ? (
                        <span className="mt-0.5 block text-caption text-ardoise-500">
                          soit {formatWeight(product.scale.referenceGrams)} pour la pièce de référence
                        </span>
                      ) : null}
                    </span>
                  }
                />
              )}
              <SheetRow
                icon={<IconScale size={16} />}
                label="Portion conseillée"
                /* `portionHint` répétait déjà les grammes (« 300 g par personne
                   avec l'os ») : la ligne affichait deux fois la même mesure.
                   On garde le chiffre formaté, puis la seule partie de la
                   précision qui n'est pas un doublon. */
                value={`${formatWeight(product.portion.gramsPerPerson)} par personne${
                  product.portion.portionHint && !product.portion.portionHint.includes(formatWeight(product.portion.gramsPerPerson))
                    ? ` · ${product.portion.portionHint}`
                    : ""
                }`}
              />
              {product.nutrition && (
                <SheetRow
                  icon={<IconLeaf size={16} />}
                  label="Valeurs nutritionnelles"
                  value={
                    <span className="tabular-nums">
                      {product.nutrition.proteines} g de protéines · {product.nutrition.lipides} g de lipides ·{" "}
                      {product.nutrition.sel} g de sel
                      <span className="mt-0.5 block text-caption text-ardoise-500">
                        pour 100 g cru · {product.nutrition.energie} kcal
                        {product.nutrition.omega3
                          ? ` · ${product.nutrition.omega3} mg d'oméga-3`
                          : ""}
                      </span>
                    </span>
                  }
                />
              )}
              <SheetRow
                icon={<IconColdChain size={16} />}
                label="Conservation"
                value={
                  <span>
                    {product.storage.fridge}
                    <span className="mt-0.5 block text-caption text-ardoise-500">{product.storage.freezer}</span>
                  </span>
                }
              />
              {product.cookingGuides.map((guide) => (
                <SheetRow
                  key={guide.method}
                  icon={<IconGrill size={16} />}
                  label={guide.label}
                  value={
                    <span>
                      {guide.durationLabel}
                      {guide.restingLabel && <span className="mt-0.5 block text-caption text-ardoise-500">{guide.restingLabel}</span>}
                      {guide.coreTemperatures && (
                        <span className="mt-1 flex flex-wrap gap-1.5">
                          {guide.coreTemperatures.map((temp) => (
                            <span key={temp.doneness} className="rounded-xs bg-lin-100 px-1.5 py-0.5 text-caption font-medium text-ardoise-600">
                              {temp.doneness} : {temp.celsius} °C à cœur
                            </span>
                          ))}
                        </span>
                      )}
                    </span>
                  }
                />
              ))}
            </dl>
            </MeasuredCollapse>
          </section>

          {/* Traçabilité et allergènes — HORS accordéon, et volontairement :
            * ce sont des mentions obligatoires et des informations de sécurité.
            * Les replier pour gagner de la hauteur serait exactement le travers
            * que les deux audits reprochent par ailleurs au pied de page.
            *
            * ── Ce qui n'allait pas, et ce qui est corrigé ─────────────────
            * Le bloc était un simple `<div>` posé APRÈS `</section>`, sans
            * aucune marge : collé au bas de « La fiche du boucher », il se
            * lisait comme sa dernière ligne. Pire, il contenait un SECOND
            * `zone-block` imbriqué dans le premier — deux cadres pour un seul
            * contenu, d'où une bordure intérieure qui donnait l'impression
            * d'un bloc dans le bloc.
            *
            * Et quand « Afficher plus » repliait la fiche du boucher, ce bloc
            * restait entier en dessous : on voyait un contenu tronqué, puis
            * des mentions complètes qui semblaient lui appartenir.
            *
            * C'est la PREMIÈRE des deux options demandées qui est retenue :
            * la traçabilité est une section à part entière, elle garde son
            * style propre, et « Afficher plus » reste où il doit être — à la
            * fin de la section qu'il replie, jamais après un autre contenu.
            *
            * `mt-8` la sépare franchement de la fiche ; le `zone-block`
            * intérieur disparaît (un seul cadre), et le titre devient un vrai
            * `<h2>`, ce qu'il n'était pas — un `<p>` en gras : ni annoncé
            * comme section par un lecteur d'écran, ni atteignable par la
            * navigation par titres. */}
          <section
            className="zone-block mt-8 px-5 py-4 sm:px-6"
            aria-labelledby="tracabilite-titre"
          >
              <h2 id="tracabilite-titre" className="text-small font-semibold tracking-[0.02em] text-ardoise-500">Traçabilité</h2>
              <ul className="mt-2 grid gap-x-6 gap-y-1.5 text-caption text-ardoise-700 sm:grid-cols-2">
                {product.origin.legalMentions.map((mention) => (
                  <li key={mention.step}>
                    <span className="text-ardoise-500">{mention.step} :</span> {mention.place}
                  </li>
                ))}
              </ul>

            {/* Allergènes / ingrédients */}
            {(product.allergens.length > 0 || Boolean(product.ingredients?.length)) && (
              <div className="mt-6 rounded-lg bg-ocre-100/60 px-4 py-4">
                <p className="text-small font-semibold tracking-[0.02em] text-ocre-700">Ingrédients & allergènes</p>
                {product.ingredients && (
                  <p className="mt-1.5 text-caption text-ardoise-700">{product.ingredients.join(" · ")}</p>
                )}
                <p className="mt-1.5 text-caption font-semibold text-ardoise-800">
                  {product.allergens.length === 0
                    ? "Aucun allergène déclaré (règlement INCO)."
                    : product.allergens.map((a) => `${a.presence === "contains" ? "Contient" : "Traces de"} : ${a.label}`).join(" · ")}
                </p>
              </div>
            )}

            {/* Labels détaillés */}
            {product.labels.length > 0 && (
              <ul className="mt-6 space-y-3">
                {product.labels.map((label) => (
                  <li key={label.key} className="border-t border-lin-200 pt-3">
                    <p className="text-small font-semibold text-ardoise-900">{label.fullLabel}</p>
                    <p className="mt-0.5 text-caption leading-relaxed text-ardoise-500">{label.description}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Conseil du boucher */}
          {product.butcherTip && (
            <figure className="mt-8 rounded-lg bg-ardoise-900 p-6">
              <blockquote className="text-h4 leading-snug text-lin-50">
                « {product.butcherTip.quote} »
              </blockquote>
              <figcaption className="mt-4 flex items-center gap-3 border-t border-lin-50/15 pt-4">
                <span className="flex size-11 items-center justify-center rounded-full bg-laiton-500 font-serif text-small text-ardoise-900" aria-hidden="true">
                  {product.butcherTip.author.split(" ").map((part) => part[0]).join("")}
                </span>
                <span>
                  <span className="block text-small font-semibold text-lin-50">{product.butcherTip.author}</span>
                  <span className="block text-caption text-lin-50/60">{product.butcherTip.role}</span>
                </span>
              </figcaption>
            </figure>
          )}

          {/* Lexique */}
          {product.glossaryKeys && product.glossaryKeys.length > 0 && (
            <section className="mt-7 border-t border-zone-line pt-6" aria-labelledby="lexique-titre">
              <SectionHeader overline="Lexique" title="Comprendre la pièce" size="compact" className="mb-3" anchor="lexique-titre" />
              <div className="space-y-0">
                {glossary.filter((entry) => product.glossaryKeys!.includes(entry.key)).map((entry) => (
                  /* Accordéon du lexique — cible de recette explicite.
                   * Avant : un simple filet, aucun fond au survol, aucun
                   * chevron, et le repère `▾` n'existait que sur l'autre
                   * accordéon de la page. Maintenant : ligne cliquable qui
                   * réagit au survol, chevron permanent qui pivote à
                   * l'ouverture, anneau de focus clavier. */
                  <details key={entry.key} className="group border-t border-lin-200">
                    <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 rounded-control px-2 py-3 text-small font-semibold text-ardoise-900 transition-colors hover:bg-lin-100 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-bordeaux-700 [&::-webkit-details-marker]:hidden">
                      {entry.term}
                      <span className="flex items-center gap-2.5">
                        <span className="text-caption font-normal text-ardoise-500">{entry.short}</span>
                        <Chevron />
                      </span>
                    </summary>
                    <p className="mt-2 text-caption leading-relaxed text-ardoise-600">{entry.definition}</p>
                    <p className="mt-1.5 text-caption italic text-ardoise-500">{entry.example}</p>
                  </details>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>

      {/* Recettes */}
      {recipes.length > 0 && (
        <section className="mt-[clamp(3.5rem,2rem+4vw,6rem)]" aria-labelledby="recettes-produit">
          <SectionHeader overline="Cuisiner" title="Avec cette pièce" anchor="recettes-produit" />
          <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-5 md:grid-cols-2">
            {recipes.map((recipe) => (
              <Link
                key={recipe.id}
                href={`/recettes/${recipe.slug}`}
                className="group card-surface card-interactive flex overflow-hidden"
              >
                <div className="w-32 shrink-0 overflow-hidden bg-lin-100 sm:w-40">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={recipe.image}
                    alt=""
                    width={320}
                    height={480}
                    className="size-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                  />
                </div>
                <div className="flex min-w-0 flex-1 flex-col p-4 sm:p-5">
                  <h3 className="text-h4 leading-snug text-ardoise-900 group-hover:text-bordeaux-700">
                    {recipe.title}
                  </h3>
                  <p className="mt-1 line-clamp-2 text-caption leading-relaxed text-ardoise-500">{recipe.subtitle}</p>
                  <p className="mt-auto pt-3 text-caption tabular-nums text-ardoise-600">
                    {recipe.prepMinutes + recipe.cookMinutes} min
                    <span aria-hidden="true" className="px-1.5 text-ardoise-300">·</span>
                    {recipe.servings} personnes
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Avis */}
      <section
        id="avis"
        className="zone-block mt-[clamp(3.5rem,2rem+4vw,6rem)] scroll-mt-32 p-5 sm:p-7 lg:p-9"
        aria-labelledby="avis-produit"
      >
        <SectionHeader
          anchor="avis-produit"
          overline="Avis vérifiés"
          title="Ce qu'on en dit"
          description={
            /* CNT-02 : la phrase affirme une pratique (« publiés uniquement
             * après une commande retirée ou livrée »). Elle mène maintenant à
             * la page qui dit COMMENT — et qui ajoute ce que la fiche ne peut
             * pas dire : la collecte, la non-modification, la date de mise à
             * jour. */
            <>
              Avis publiés uniquement après une commande retirée ou livrée. Nous ne supprimons pas les critiques.{" "}
              <TrustLink trust="avis">Comment nous vérifions</TrustLink>
            </>
          }
        />

        {/* ── PRD-05 · la synthèse, calculée sur les avis eux-mêmes ─────────
          *
          * Ce bloc a beaucoup changé, et il faut garder la trace du chemin,
          * parce que chaque étape a appris quelque chose :
          *
          *   1. la fiche annonçait « 312 avis » et n'en montrait que deux,
          *      sans le dire. Un chiffre qu'on ne peut pas vérifier n'est pas
          *      une preuve ;
          *   2. j'ai d'abord refusé la distribution, faute de décompte par
          *      étoile dans le modèle produit — la calculer sur deux
          *      commentaires aurait donné « 100 % de 5 étoiles » sous un
          *      titre annonçant 312 avis ;
          *   3. la bonne réponse n'était pas de renoncer, mais de **séparer
          *      l'API** : les avis ne sont pas dans le produit, ils ont leur
          *      propre cycle de vie. `reviewService` les expose, calcule la
          *      distribution et la moyenne sur le même tableau — la
          *      contradiction devient structurellement impossible.
          *
          * Ce qui reste vrai, et qui est désormais DIT : les avis publiés en
          * commentaire sont moins nombreux que les notes annoncées. La
          * synthèse donne les deux chiffres et laisse lire l'écart, au lieu
          * de choisir celui qui flatte.
          *
          * Le composant est partagé avec la page complète des avis : une
          * seule grammaire, deux contextes. */}
        <div className="mt-6 rounded-lg bg-lin-100 p-5 sm:p-6">
          <RatingSummary
            summary={ratingSummary}
            productCount={product.ratings.count}
            href={`/boutique/${product.categorySlug}/${product.slug}/avis`}
          />
        </div>

        {/* ── Le bouton secondaire : la liste complète ─────────────────────
          * Convention des places de marché : la fiche montre un aperçu et
          * quelques avis, le détail vit ailleurs. Le bouton est SECONDAIRE
          * (bordé, pas plein) : l'action principale de cette page reste
          * « Ajouter au panier », l'avis ne doit pas lui disputer la vedette.
          *
          * Il mène à une vraie page, pas à un dialogue : URL partageable,
          * filtre par note qui survit au rechargement, bouton « retour » du
          * navigateur qui fonctionne, et accessibilité native du défilement
          * et du focus. Le dialogue reste préférable sur une application
          * mobile ; ici, la vitrine est un site. */}
        <div className="mt-6 flex flex-wrap items-center gap-4">
          <Link
            href={`/boutique/${product.categorySlug}/${product.slug}/avis`}
            className="inline-flex min-h-12 items-center gap-2 rounded-pill border border-ardoise-900/25 bg-white px-5 text-small font-semibold text-ardoise-900 transition-colors hover:border-ardoise-900 hover:bg-lin-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700"
          >
            Voir tous les avis
            <span aria-hidden="true">→</span>
          </Link>
          <p className="text-caption text-ardoise-500">
            {ratingSummary.count > 0
              ? `${ratingSummary.count} ${ratingSummary.count > 1 ? "avis" : "avis"} · notes, filtres par étoile, réponses de la Maison.`
              : "Tous les avis publiés, sans filtre ni sélection."}
          </p>
        </div>

        {/* ── Le nombre d'avis affichés obéit à `PDP_REVIEWS_MAX` ──────────
          * Zéro est une configuration LÉGITIME, pas une panne : la fiche
          * n'affiche alors aucun avis et ne dit rien — le bouton
          * « Voir tous les avis » juste au-dessus porte l'information
          * (« 312 avis »), et une fiche qui annonce « aucun avis » alors
          * qu'elle en a 312 serait fausse.
          *
          * Entre 1 et 8, l'API renvoie au plus ce nombre : `slice` n'est
          * qu'une ceinture, au cas où la taille de page aurait été ignorée. */}
        {shownReviews.length > 0 && (
        <div className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-5 md:grid-cols-2 lg:gap-6">
          {shownReviews.map((review) => (
            <article key={review.id} className="card-surface flex flex-col p-5 sm:p-6">
              {/* `flex-wrap` plutôt qu'une rangée rigide : en confort 150 % à
                * 320 px, la date de l'avis (« 26 oct. 2026 », 113 px) était
                * calée en `shrink-0` face à la note, et l'ensemble dépassait
                * la page de 33 px. Une date ne rétrécit pas — c'est une
                * rangée qui se replie. */}
              <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                <Rating average={review.rating} count={1} compact />
                <span className="shrink-0 text-caption text-ardoise-400">
                  {new Date(review.createdAt).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" })}
                </span>
              </div>
              <h3 className="mt-2.5 text-h4 leading-snug text-ardoise-900">{review.title}</h3>
              <p className="mt-1.5 text-small leading-relaxed text-ardoise-600">{review.body}</p>
              {review.staffReply && (
                <p className="mt-3 border-l-2 border-laiton-300 pl-3 text-caption leading-relaxed text-ardoise-600">
                  <span className="font-semibold text-ardoise-800">Réponse de la Maison :</span> {review.staffReply}
                </p>
              )}
              <p className="mt-auto flex items-center gap-2 pt-4 text-caption text-ardoise-500">
                <span className="flex size-6 items-center justify-center rounded-full bg-lin-200 text-caption font-semibold text-ardoise-700" aria-hidden="true">
                  {review.author.slice(0, 1)}
                </span>
                {review.author}
                <span className="text-ardoise-300" aria-hidden="true">·</span>
                <span className="text-sauge-700">Achat vérifié</span>
              </p>
            </article>
          ))}
        </div>
        )}
        {shownReviews.length === 0 && reviews.length === 0 && (
          <p className="mt-6 text-small text-ardoise-500">Aucun avis pour cette pièce pour l&apos;instant. Soyez le premier !</p>
        )}
        <ReviewInvite productSlug={product.slug} />
      </section>

      {/* Cross-sell */}
      {crossSell.length > 0 && (
        <section className="mt-[clamp(3.5rem,2rem+4vw,6rem)]" aria-labelledby="cross-sell-titre">
          <SectionHeader overline="Souvent acheté avec" title="Complétez votre repas" anchor="cross-sell-titre" />
          {/* Passe 15 : la grille compte ses colonnes sur SON conteneur, et non
           * sur la fenêtre. Elle vit sous la fiche, en pleine largeur ou en
           * colonne étroite selon le point de rupture : seule la place réelle
           * dit combien de cartes tiennent. */}
          <div className="product-grid-scope">
          <div className="mt-8 grid grid-cols-2 gap-x-5 gap-y-9 @min-[560px]:grid-cols-3 lg:gap-x-6">
            {crossSell.map((item) => (
              /* PRD-06 : carte de suggestion, pas de rayon — voir `condensed`. */
              <ProductCard key={item.slug} product={item} condensed availability={crossSellAvailability[item.slug] ?? []} />
            ))}
          </div>
          </div>
        </section>
      )}

      {/* Barre collante mobile */}
      {stickyVisible && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-lin-200 bg-lin-50/95 p-3 backdrop-blur rise-in lg:hidden">
          <div className="flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <p className="truncate text-caption font-semibold text-ardoise-900">{product.shortName}</p>
              <p className="text-caption tnum text-ardoise-500">
                {formatWeight(estimate.grams)} · environ {formatEuros(estimate.priceCents)}
              </p>
            </div>
            {/* La barre collante est le contrôle que le pouce atteint sans
              * remonter : c'est donc **elle** qu'un rappel doit arrêter en
              * premier. Elle ignorait la reconnaissance et proposait
              * « Ajouter » pendant que la fiche disait « ne pas consommer ».
              *
              * Désactivée, elle ne disparaît pas : le client voit toujours le
              * prix et la quantité, et le libellé dit pourquoi. Faire
              * disparaître le bouton laisserait croire à une panne. */}
            <Button
              onClick={add}
              disabled={blockedByRecall}
              className="shrink-0"
              aria-describedby={blockedByRecall ? "rappel-produit" : undefined}
            >
              {blockedByRecall ? "Rappel en cours" : `Ajouter · ${formatEuros(estimate.priceCents)}`}
            </Button>
          </div>
        </div>
      )}

      {/* Modale « pourquoi des arrhes » */}
      <Dialog
        open={depositOpen}
        onClose={() => setDepositOpen(false)}
        title="Pourquoi une somme est-elle demandée aujourd'hui ?"
        description="Parce que votre pièce est découpée spécialement pour vous."
      >
        <div className="space-y-3 text-small text-ardoise-600">
          <p>
            Une côte de bœuf, un méchoui ou une pièce d'exception ne se remettent pas en vitrine : ils sont découpés sur
            commande, parfois commandés spécialement à l'éleveur. Si le créneau n'est pas honoré, la viande est perdue.
          </p>
          <p>
            Les arrhes réservent votre découpe. Le reste est calculé sur le poids réel, que vous réglerez{" "}
            <strong>au retrait</strong> (carte, espèces) ou <strong>en ligne</strong> si vous préférez.
          </p>
          <div className="rounded-xs bg-lin-100 p-3">
            <p className="text-small font-semibold tracking-[0.02em] text-ardoise-500">Règle appliquée</p>
            <p className="mt-1 text-caption text-ardoise-700">
              {product.depositClass === "exception"
                ? "Pièce d'exception : 50 % d'arrhes à la réservation."
                : "Découpe sur mesure : 50 % d'arrhes à la réservation."}{" "}
              Annulation gratuite jusqu'à 24 h avant votre créneau.
            </p>
          </div>
          <p className="text-caption text-ardoise-500">
            Les arrhes sont encadrées par l'article L214-1 du Code de la consommation : en cas de désistement, ils restent
            acquis à la Maison, sauf annulation à plus de 24 h du créneau.
          </p>
          <Button fullWidth onClick={() => setDepositOpen(false)}>J'ai compris</Button>
        </div>
      </Dialog>

      {/* Zoom photo */}
      <Dialog open={zoomOpen} onClose={() => setZoomOpen(false)} title={product.name} side="center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={product.media[activeMedia]?.src} alt={product.media[activeMedia]?.alt ?? product.name} className="w-full rounded" />
      </Dialog>
    </>
  );
}

function SheetRow({ icon, label, value }: { icon: React.ReactNode; label: string; value: React.ReactNode }) {
  return (
    /* Recette §4.4 : le filet de chaque ligne passe de `lin-200` (1,13:1,
     * invisible sur un écran de qualité moyenne) à `lin-350` (~2,1:1). La
     * structure en tableau se lit, sans dessiner de grille : le texte reste
     * ce qui domine. */
    <div className="min-w-0 border-t border-lin-350 pt-3">
      <dt className="flex items-center gap-1.5 text-small font-semibold tracking-[0.02em] text-ardoise-500">
        <span className="text-laiton-600" aria-hidden="true">{icon}</span>
        {label}
      </dt>
      <dd className="mt-1 text-small leading-relaxed text-ardoise-800">{value}</dd>
    </div>
  );
}

/* Coche des états sélectionnés : l'information ne doit pas reposer sur la
 * seule couleur (WCAG 1.4.1). 11 px, hérite de la couleur du texte. */
function CheckMark() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true" className="shrink-0">
      <path d="M2 6.4 4.6 9 10 3.4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
