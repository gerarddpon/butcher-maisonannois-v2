"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import type { Product } from "@/core/domain/catalog";
import { AVAILABILITY_LABEL, type StoreAvailability } from "@/core/domain/availability";
import { formatEuros, formatWeight } from "@/core/utils/format";
import { Button, Rating } from "@/shared/ui";
import { cn } from "@/shared/lib/cn";
import { FavoriteButton } from "@/features/favorites/favorite-button";
import { useCartStore } from "@/features/cart/cart-store";
import { toast } from "@/shared/ui/toast";
import { IconClock } from "@/shared/ui/icons";
import { env } from "@/core/config/env";

/* La tolérance de pesée vient de la configuration (C-4 de REGLES.md §2.1) :
 * elle ne s'écrit plus en dur dans un composant. Défaut 5 %, inchangé côté
 * affichage. */
const TOLERANCE = env.product.weightTolerancePercent;

/* Carte produit — refonte « galerie » :
 *  · la photo respire sur un fond lin dégradé, sans cadre ni bordure
 *  · le nom reste en serif mais compact ; le prix est le seul accent bordeaux
 *  · un seul badge (le plus signifiant) en haut à gauche, en verre dépoli
 *  · les faits clés deviennent une ligne secondaire, plus de 3 badges empilés
 *  · l'ajout rapide apparaît au survol sur desktop, toujours visible sur mobile
 *  · la carte entière est cliquable, l'ajout rapide reste un bouton à part
 */

/* ── Variantes de surface ──────────────────────────────────────────────────
 * Une carte produit vivait jusqu'ici sans fond : posée sur une bande lin, elle
 * se lisait comme du texte libre ; sur une bande claire, on ne voyait plus où
 * elle commençait. Trois variantes, une seule règle : la carte a toujours un
 * périmètre, jamais une ombre de « carte flottante ».
 *
 *   `plain`  blanc + filet lin, ombre très douce au survol (défaut)
 *   `tint`   lin-100 + filet, s'éclaircit au survol (bandes déjà crème)
 *   `bare`   aucun fond — réservé aux contextes qui portent déjà une surface
 */
export type ProductCardSurface = "plain" | "tint" | "bare";

const SURFACES: Record<ProductCardSurface, string> = {
  /* La carte porte une surface dès le premier écran : c'est ce que demandait
   * la revue (« fini le fond transparent »). Un filet l'ancre au lieu de
   * l'ombre, et c'est cette même ombre, très douce, qui répond au survol. */
  /* Recette §1.3 : le filet marqué (1 px lin-200) est retiré — il dessinait
   * une grille de cadres sur la page rayon.
   *
   * Passe 14 (§1.1) — le survol de la page Boutique sautait : la carte partait
   * du blanc pur, et TOUT cran plus clair de la rampe `lin` est plus SOMBRE
   * (lin-50 #fbf9f5 < lin-100 < lin-200). Il n'existe donc aucun cran « plus
   * clair que blanc » sur cette rampe : la seule façon d'éclaircir une carte
   * déjà blanche est d'aller vers une teinte franchement lumineuse et
   * légèrement chaude, d'où `--surface-hover` (#fdfcf9, défini dans
   * `globals.css`). C'est une surface OPAQUE, jamais un `transparent`.
   * La variante `tint` — bande crème de l'accueil — monte d'un vrai cran de
   * rampe : lin-100 → lin-50, ce qui ÉCLAIRCIT aussi, et reste sur la rampe. */
  plain: "bg-white ring-1 ring-inset ring-lin-200/90 hover:bg-[var(--surface-hover)] hover:ring-laiton-500/75 hover:shadow-[var(--shadow-card)]",
  tint: "bg-lin-100 ring-1 ring-inset ring-lin-200/80 hover:bg-lin-50 hover:ring-laiton-500/75 hover:shadow-[var(--shadow-card)]",
  bare: "",
};

export function ProductCard({
  product,
  layout = "grid",
  priority = false,
  surface = "plain",
  condensed = false,
  availability,
}: {
  product: Product;
  /** Lecture indicative, jamais utilisée pour empêcher l'ajout au panier. */
  availability?: StoreAvailability[];
  layout?: "grid" | "list";
  priority?: boolean;
  /** Surface de la carte — voir `SURFACES`. */
  surface?: ProductCardSurface;
  /* ── PRD-06 · carte de suggestion : plus dense, jamais amputée ─────────
   * Dans « Souvent acheté avec », la carte n'a pas à argumenter : le client a
   * déjà choisi sa pièce principale. L'audit proposait d'alléger en retirant
   * des éléments. Une première version de ce composant a suivi la proposition
   * trop loin — elle retirait les pastilles de convives ET le bouton
   * « Ajouter », en laissant le clic vers la fiche.
   *
   * C'est une erreur, et elle a été corrigée : **on ne confisque pas un
   * contrôle au client sous prétexte de sobriété.** Quelqu'un qui veut les
   * trois merguez en plus doit pouvoir les ajouter d'ici ; l'envoyer sur une
   * autre page, c'est lui faire payer la mise en page de son temps. Les
   * badges (Label Rouge, Maturé 28 jours…) doivent rester aussi : c'est un
   * critère de choix, pas un ornement.
   *
   * `condensed` ne change donc que la DENSITÉ — rembourrage, taille du
   * visuel, hauteur des contrôles. Tous les contrôles restent là, et restent
   * atteignables au clavier et au doigt.
   *
   * Le prix n'est pas davantage simplifié en « ≈ 12 € les 640 g » : la maison
   * ne montre jamais un prix de pièce sans sa référence au kilo (P3), et une
   * suggestion n'y fait pas exception. */
  condensed?: boolean;
}) {
  const { addLine, openDrawer } = useCartStore();
  const [portion, setPortion] = React.useState<2 | 4 | 6>(4);
  const portionGrams = product.portion.gramsPerPerson * portion;
  const portionPrice = Math.round((product.pricePerKgCents * portionGrams) / 1000);
  /* Bornes de la fourchette : la tolérance de pesée de la maison (±5 %).
   * Au-delà, l'écart est absorbé par la Maison — c'est écrit sous la carte. */
  const portionMin = Math.round(portionPrice * (1 - TOLERANCE / 100));
  const portionMax = Math.round(portionPrice * (1 + TOLERANCE / 100));
  const image = product.media[0];
  const href = `/boutique/${product.categorySlug}/${product.slug}`;
  const isWeight = product.saleMode === "weight";
  const [badge, ...otherBadges] = product.badges;

  const quickAdd = () => {
    addLine({
      product,
      input: { inputMode: isWeight ? "guests" : "piece", guests: isWeight ? portion : undefined, appetite: "normal" },
      options: product.preparationOptions
        .filter((option) => option.type === "single" && option.defaultValue)
        .map((option) => ({
          optionId: option.id,
          valueId: option.defaultValue!,
          label: option.values?.find((v) => v.id === option.defaultValue)?.label ?? "",
        })),
      tolerancePercent: TOLERANCE,
      // Ajout rapide : le panier ne s'ouvre plus tout seul. Mesure au doigt sur
      // 390 px : trois pieces coutaient 6 gestes (ajouter + fermer, trois fois)
      // parce que chaque ajout ouvrait le tiroir par-dessus la grille.
      silent: true,
    });
    toast({
      tone: "success",
      title: `${product.shortName} ajouté au panier`,
      description: isWeight
        ? `Portion pour ${portion} personnes · de ${formatEuros(portionMin)} à ${formatEuros(portionMax)}`
        : `environ ${formatEuros(product.unitPriceCents ?? 0)} — prix ajusté après pesée`,
      action: { label: "Voir le panier", onClick: openDrawer },
    });
  };

  return (
    <article
      className={cn(
        "group/card relative flex min-w-0 flex-col rounded-lg transition-[background-color,border-color,box-shadow] duration-200 ease-[var(--ease-artisan)]",
        /* `h-full` : dans un rail de carrousel, les <li> s'étirent à la hauteur
         * du plus grand (c'est le défaut de flex), mais l'article restait à sa
         * hauteur naturelle et flottait en haut de son emplacement.
         * Mesuré sur l'accueil à 1 280 px, avant correction :
         *   hauteurs des articles : 555 px × 11, puis 489 px  → écart de 66 px
         *   hauteurs des <li>    : 555 px × 12              → les li étaient bien alignés
         * La carte ne remplissait pas son emplacement. C'est cela, et rien
         * d'autre, que voyait le client. */
        "h-full",
        /* Le rembourrage n'apparaît qu'avec une surface : une carte nue garde
         * l'alignement optique de la grille, sans décalage. */
        surface !== "bare" && (condensed ? "p-2 sm:p-2.5" : "p-2.5 sm:p-3"),
        SURFACES[surface],
        layout === "list" && "gap-4 sm:flex-row",
      )}
    >
      {/* Une seule surface de clic pour toute la carte : le nom du produit
          reste le lien réel (un lien = un nom accessible), la couche ne fait
          qu'agrandir la cible. Les contrôles sont posés au-dessus (z-10). */}
      <Link href={href} className="absolute inset-0 z-0" aria-hidden="true" tabIndex={-1} />
      {/* ── Visuel ─────────────────────────────────────────────────────── */}
      <div
        className={cn(
          "relative",
          layout === "list" && "sm:size-32 sm:shrink-0",
        )}
      >
      <Link
        href={href}
        tabIndex={-1}
        aria-hidden="true"
        className={cn(
          "block overflow-hidden rounded-lg packshot",
          /* 3/2, et non 4/5 : toutes les sources — packshots comme planches —
             sont des images 1408 × 768. Un cadre 4/5 les rognait de 37 % en
             largeur et coupait la légende des planches ; en 3/2 le produit
             garde son cadrage d'origine, et la carte perd 66 px de hauteur. */
          layout === "grid" ? "aspect-[3/2]" : "size-full",
        )}
      >
        {image?.src ? (
          <Image
            src={image.src}
            alt=""
            width={640}
            height={427}
            priority={priority}
            sizes={layout === "list" ? "128px" : "(min-width: 1024px) 25vw, (min-width: 640px) 33vw, 50vw"}
            className="h-full w-full object-cover mix-blend-multiply transition-transform duration-[600ms] ease-[var(--ease-artisan)] group-hover/card:scale-[1.04]"
          />
        ) : (
          <span aria-hidden="true" className="block h-full w-full bg-lin-100" />
        )}

        {/* ── Le badge, et ce qu'il devient quand il n'y a pas la place ────
          * `truncate` coupait le mot lui-même : à 390 px en deux colonnes, la
          * pastille affichait « Label R… » — un mot tronqué au milieu ne se
          * devine pas, contrairement à une phrase coupée en fin de ligne.
          *
          * Deux changements, mesurés à 164 px de carte : le texte peut passer
          * sur deux lignes (`line-clamp-2`, jamais plus) au lieu d'être coupé
          * horizontalement ; et le retrait de droite n'est plus réservé quand
          * aucun second badge n'est présent — la pastille « +1 » n'existe pas
          * sur toutes les cartes, et les 3,25 rem retirés pour elle rognaient
          * le badge de toutes les autres.
          *
          * « Label Rouge » tient désormais en entier sur deux lignes ; sur une
          * carte plus étroite encore, la seconde ligne se termine par une
          * ellipse — mais l'ellipse est en fin de texte, pas au milieu d'un
          * mot. */}
        {badge && (
          <span
            className={cn(
              "absolute left-3 top-3 rounded-pill border border-lin-200/80 bg-white/95 px-2.5 py-1 text-small font-semibold leading-tight tracking-[0.02em] text-ardoise-900 shadow-[0_1px_2px_rgba(18,19,22,0.06)] backdrop-blur-sm",
              otherBadges.length > 0 ? "line-clamp-2 max-w-[calc(100%-3.25rem)]" : "line-clamp-2 max-w-[calc(100%-1.5rem)]",
            )}
          >
            {badge}
          </span>
        )}

        {otherBadges.length > 0 && (
          <span className="absolute right-3 top-3 rounded-pill bg-ardoise-900/95 px-2 py-1 text-caption font-semibold uppercase tracking-[0.08em] text-lin-50 backdrop-blur-sm">
            +{otherBadges.length}
          </span>
        )}
      </Link>

        {/* Le cœur vit en dehors du lien du visuel : deux actions ne doivent
            jamais s'imbriquer (un bouton dans un lien n'est pas valide). Il
            reste ancré sur l'image, pas sur la carte. */}
        <FavoriteButton
          slug={product.slug}
          name={product.shortName}
          className={cn("absolute", layout === "grid" ? "bottom-3 right-3" : "right-1.5 top-1.5")}
        />
      </div>

      {/* ── Contenu ────────────────────────────────────────────────────── */}
      <div className="mt-3.5 flex flex-1 flex-col">
        {/* Le titre occupe une hauteur fixe, exprimée en nombre de lignes : les
            prix restent alignés d'une carte à l'autre, même quand un nom est
            plus long.
            Sous 640 px, la grille est en deux colonnes et il ne reste que
            ~154 px de texte par carte : à 17 px, « Merguez de canard, douce ou
            piquante » était coupé après « douce ou… », c'est-à-dire avant le
            mot qui distingue le produit. On descend donc d'un cran (15 px) : la
            mesure des 47 noms du catalogue donne alors 2 lignes au maximum,
            sans aucune coupe — alors qu'à 17 px une dizaine passaient à la
            troisième. `min-h` vaut exactement deux lignes (line-height `snug`
            = 1.375), à toutes les tailles. */}
        {/* Le `min-h` réserve deux lignes **plus le padding du lien** (4 px) :
            * sans les 4 px, un nom de deux lignes dépassait la réserve et
            * faisait descendre prix et descriptions de 4 px dans une même
            * rangée — deux hauteurs de titre mesurées, 47 et 51 px. */}
        <h3 className="line-clamp-2 min-h-[calc(2.75em+0.25rem)] font-serif text-[0.9375rem] leading-snug text-ardoise-900 sm:text-[1.0625rem]">
          {/* La zone cliquable de la carte est posée une seule fois, sur le
              conteneur : tout le bloc mène à la fiche, sauf les contrôles
              (portions, bouton d'ajout) qui restent au-dessus. */}
          {/* `py-0.5` porte la hauteur de la cible de 21 à 25 px : le lien est
              * le seul arrêt de tabulation de la carte (la couche
              * `absolute inset-0` est `aria-hidden` et hors tabulation), et il
              * mesurait 2 px de moins que le minimum de WCAG 2.2 (2.5.8).
              *
              * Le `line-clamp-2` vit sur le LIEN, pas sur le `h3` : posé sur le
              * `h3`, le clamp s'arrêtait à l'inline-block du lien (un seul
              * « bloc » pour la boîte du titre) et les noms de deux lignes
              * faisaient grandir le titre de 4 px au-delà de son `min-h`,
              * décalant prix et descriptions d'une carte à l'autre dans la
              * même rangée. Ici la hauteur du lien reste bornée à deux lignes
              * plus son padding, donc toujours sous le `min-h` du titre. */}
          <Link href={href} className="line-clamp-2 py-0.5 hover:text-bordeaux-700">
            {product.name}
          </Link>
        </h3>

        {/* ── Deux lignes, à TOUTE largeur ────────────────────────────────
          * Le commentaire précédent disait : « une ligne suffit dès qu'il y a
          * la place ». C'était vrai pour une carte large, faux pour les cartes
          * du catalogue à quatre colonnes — mesuré à 1 280 px, « Canard & bœuf
          * · Fait maison le matin » y demandait plus que la largeur utile et
          * sortait en « Canard & bœuf · Fait… ». Or c'est précisément le mot
          * coupé (« Fait… ») qui porte l'information : la pièce est
          * préparée le matin même.
          *
          * `sm:line-clamp-1` est donc retiré : deux lignes partout, et le
          * clamp n'est plus qu'un garde-fou contre une donnée aberrante.
          * Les faits sont rendus séparément plutôt que concaténés : chacun
          * reste une unité que le navigateur peut replier proprement. */}
        <p className="mt-1 line-clamp-2 text-caption text-ardoise-400">
          {product.keyFacts.slice(0, 2).map((fact, index) => (
            <React.Fragment key={fact}>
              {index > 0 && <span aria-hidden="true"> · </span>}
              {fact}
            </React.Fragment>
          ))}
        </p>

        {/* ── La disponibilité par boutique n'est PLUS sur la carte ─────────
          * Elle y était rendue en liste : un point de vente par ligne, avec son
          * nom et son état. Mesuré sur `/boutique` : 47 cartes en portaient une,
          * trois lignes, 58 px de plus — et cela grandit d'autant à chaque
          * boutique ouverte au back-office. Une carte produit doit rester
          * comparable à ses voisines : sa hauteur ne peut pas dépendre du
          * nombre de points de vente de l'enseigne.
          *
          * L'information n'est pas perdue : elle vit sur la fiche produit,
          * derrière le réglage `NEXT_PUBLIC_PRODUCT_SHOW_AVAILABILITY`
          * (fermé par défaut). Voir `src/features/catalogue/components/
          * product-detail.tsx`.
          *
          * La prop `availability` reste acceptée ci-dessous : les six appelants
          * qui la passent n'ont pas à être modifiés, et la retirer du jour au
          * lendemain casserait leurs types sans rien apporter au client. */}

        <div className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          {isWeight ? (
            <>
              {/* Le prix de référence au kilo — l'information contractuelle de
                  la maison, toujours en tête. */}
              <span className="text-[1rem] font-semibold tabular-nums text-bordeaux-700">
                {formatEuros(product.pricePerKgCents)}
                <span className="text-caption font-normal text-ardoise-400">/kg</span>
              </span>
              {/* ── La fourchette, pas un « environ » nu ────────────────────
                * Une estimation seule se lit comme un risque budgétaire. Deux
                * bornes calculées sur la tolérance de pesée disent l'inverse :
                * ce que le client peut payer au maximum. */}
              <span className="w-full text-caption tabular-nums text-ardoise-600">
                <span className="font-semibold text-ardoise-900">
                  {formatEuros(portionMin)} – {formatEuros(portionMax)}
                </span>{" "}
                <span className="text-ardoise-400">pour {formatWeight(portionGrams)}</span>
              </span>
            </>
          ) : (
            <span className="text-[1rem] font-semibold tabular-nums text-bordeaux-700">
              {product.priceFromLabel ?? formatEuros(product.unitPriceCents ?? 0)}
            </span>
          )}
        </div>

        {/* Ajout rapide — cibles de 44 px (règle de la maison), et empilées
            sous 640 px : dans une carte de 170 px de large, portions + bouton
            ne tiennent pas sur une ligne à cette taille de cible. */}
        {/* `flex-wrap` : dans une carte de 3 colonnes (≥ 1 180 px de page),
         * portions + « Ajouter » ne tiennent pas sur une ligne — mesuré, le
         * bouton recouvrait la dernière puce de 19 px. Le bouton descend donc
         * d'une ligne au lieu de se superposer. */}
        <div className="relative z-10 mt-3 flex flex-col flex-wrap gap-1.5 min-[420px]:flex-row min-[420px]:items-center">
          {isWeight && (
            /* Trois crans de portion + un bouton « Ajouter » se disputaient
             * 170 px sur téléphone : les valeurs étaient en corps de texte et
             * l'unité en capitales, d'où le chevauchement. Désormais une puce
             * de 32 px de haut, valeur en 13 px, unité en 11 px atténuée. */
            <div className="flex w-full min-w-0 shrink items-center gap-px rounded-pill bg-lin-100 p-0.5 min-[420px]:w-auto" role="group" aria-label={`Portion conseillée — ${formatWeight(portionGrams)}, de ${formatEuros(portionMin)} à ${formatEuros(portionMax)}`}>
              {([2, 4, 6] as const).map((guests) => (
                <button
                  key={guests}
                  type="button"
                  onClick={() => setPortion(guests)}
                  aria-pressed={portion === guests}
                  className={cn(
                    /* XDS-02 — la puce garde 40 px de haut, sa zone active
                     * en fait 46. Même raison que le bouton : trois crans
                     * collés dans une pilule de fond ne supportent pas 44 px
                     * de haut chacun sans devenir des pavés. */
                    /* Point 1.1 de la recette : les valeurs `2 · 4 · 6` et le mot « pers. »
 * prennent toute la largeur de la carte. On descend la valeur à 12 px et
 * l'unité à 10 px (`text-2xs`), en gardant la cible tactile à 36 px :
 * trois puces + « Ajouter » tiennent désormais sans se toucher. */
                    /* Recette §1.3 : la coche de sélection a été retirée — le
                     * fond ardoise plein dit déjà « choisi », et ses 15 px
                     * coûtaient précisément la place qui manquait pour tenir
                     * sur une ligne dans une carte à 4 colonnes (241 px). */
                    /* Depuis la passe 15, la puce de portion est une PILULE,
                     * comme le bouton « Ajouter » qu'elle précède : c'était la
                     * seule rupture de forme de la rangée (segments à 10 px de
                     * rayon contre une action à 999 px). Le rayon est pris sur
                     * `--radius-pill` ; la cible et le corps de texte ne
                     * changent pas. */
                    "flex min-h-10 min-w-0 flex-1 cursor-pointer items-center justify-center gap-0.5 rounded-pill px-1 text-[0.75rem] font-semibold leading-none tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700 min-[420px]:px-1",
                    portion === guests
                      ? "bg-ardoise-900 text-lin-50"
                      : "text-ardoise-700 hover:bg-white hover:text-ardoise-900",
                  )}
                >
                  {guests}
                  {/* Sur téléphone, le mot est abrégé mais lisible ;
                    * le nom accessible dit « portion pour N personnes ». */}
                  <span
                    className={cn(
                      /* 12 px, pas 10 : le « pers. » tient dans la pilule, il n'avait
                     * aucune raison de passer sous le plancher de la maison. La
                     * pilule est en `min-h-10` ; deux pixels de plus de texte
                     * ne la font pas grandir. */
                      "text-[0.75rem] font-normal leading-none",
                      portion === guests ? "text-lin-200" : "text-ardoise-400",
                    )}
                  >
                    <span className="min-[420px]:hidden">p.</span>
                    <span className="hidden min-[420px]:inline">pers.</span>
                  </span>
                  {/* Le nom accessible se construit sur le contenu visible
                   * (« 2 p. pers. ») et se prolonge ici en texte invisible :
                   * poids et fourchette de prix pour cette portion.
                   * Audit de clôture : un `aria-label` qui commençait par
                   * « Portion pour 2 personnes » ne reprenait pas le texte
                   * visible « 2 p. pers. » — 129 nœuds en échec sur WCAG 2.5.3
                   * (`label-content-name-mismatch`). Le texte caché, lui, fait
                   * partie du nom : aucune divergence possible, et le lecteur
                   * d'écran entend toujours le poids et le prix. */}
                  <span className="sr-only">
                    {` — portion conseillée : environ ${formatWeight(product.portion.gramsPerPerson * guests)}, de ${formatEuros(
                      Math.round(((product.pricePerKgCents * product.portion.gramsPerPerson * guests) / 1000) * (1 - TOLERANCE / 100)),
                    )} à ${formatEuros(
                      Math.round(((product.pricePerKgCents * product.portion.gramsPerPerson * guests) / 1000) * (1 + TOLERANCE / 100)),
                    )}`}
                  </span>
                </button>
              ))}
            </div>
          )}
          <Button
            size="sm"
            variant="primary"
            onClick={quickAdd}
            className={cn(
              /* Géométrie et corps de texte seulement : le filet, le fond et
               * le survol viennent de la variante `secondary`. Les redéfinir
               * ici créait deux vérités pour le même état (et le survol
               * ardoise plein ne venait que de cette copie locale). */
              /* Recette §1.3 : « Ajouter » redevient une ACTION — fond
               * ardoise plein, texte lin. Les états viennent de la variante
               * `primary` (survol, actif, focus, désactivé) : rien n'est
               * redéfini ici, sauf la géométrie.
               *
               * Passe 14 (§1.1-2) : la forme redevient la PILULE de la maison
               * (`--radius-pill`), comme toutes les autres actions du site.
               * Le rayon est écrit ici, après la variante, parce que la
               * géométrie de ce bouton est locale à la carte : les autres
               * instances de `Button` ne bougent pas d'un pixel.
               * `grow-0` + `h-9` : le bouton garde sa largeur naturelle et
               * passe à la ligne quand la carte est trop étroite. `min-w-9`
               * garantit que la pilule ne se replie jamais en ovale sur
               * téléphone, où le bouton occupe toute la largeur.
               * XDS-02, et une nuance apprise à la mesure : la cible doit
               * faire 44 px, la PILULE n'a pas à en faire autant. Un premier
               * passage a porté le bouton à `h-11` ; à 390 px il occupe toute
               * la largeur de la carte et devenait une masse noire de 44 px
               * sous une rangée de portions de 40 px — disproportionné, et
               * sans rien apporter au doigt puisque la surface est déjà
               * pleine largeur. On garde donc la pilule à 36 px et c'est sa
               * ZONE ACTIVE qui s'étend à 46 px (`tap-zone`) : le doigt gagne
               * 10 px de haut, l'œil ne voit rien changer. */
              "tap-zone ml-auto h-9 min-w-11 w-full shrink-0 grow-0 gap-1.5 rounded-pill bg-ardoise-900 px-2 text-[0.8125rem] text-lin-50 hover:bg-ardoise-800 active:bg-ardoise-900 min-[420px]:w-auto min-[420px]:px-3",
            )}
            aria-label={`Ajouter ${product.shortName} au panier${isWeight ? ` pour ${portion} personnes, de ${formatEuros(portionMin)} à ${formatEuros(portionMax)}` : ""}`}
          >
            Ajouter
          </Button>
        </div>

        {/* La règle de la maison, dite sur la carte et pas seulement dans la
          * fiche. Réglable par `DISPLAY_NOTE_ON_PRODUCT_CARD` (défaut : true) —
          * la fiche produit, elle, garde toujours l'information : c'est là
          * qu'on décide du montant, elle n'est pas optionnelle. */}
        {isWeight && env.features.noteOnProductCard && (
          /* Point 1.1 : la note explicative pesait autant que les
           * informations utiles de la carte. Un cran sous la légende la
           * ramène à son rôle de précision, sans la supprimer. */
          <p className="mt-1 text-[0.75rem] leading-snug text-ardoise-500">
            Pesée réelle entre ces deux bornes, écart absorbé par la Maison.
          </p>
        )}
        <div className="mt-2 flex flex-col gap-1 text-caption leading-snug text-ardoise-400 sm:flex-row sm:items-center sm:justify-between sm:gap-2">
          <span className="flex items-center gap-1.5">
            <IconClock size={12} />
            {product.leadTimeHours === 0
              ? "Prêt dès demain 10h"
              : product.leadTimeHours >= 72
                ? `Sur commande · ${product.leadTimeHours} h`
                : `Préparé sous ${product.leadTimeHours} h`}
          </span>
          {/* PRD-05 — le nombre d'avis à côté de la note. Seul, « 4,9 » ne dit
            * pas s'il vient de six personnes ou de trois cents : c'est
            * exactement l'ambiguïté que la maison s'interdit. `compact` ne
            * retire que le « /5 », il ne doit pas retirer le compte. */}
          <Rating average={product.ratings.average} count={product.ratings.count} className="text-caption" compact />
        </div>
      </div>
    </article>
  );
}
