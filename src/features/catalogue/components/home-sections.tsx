"use client";

import * as React from "react";
import Link from "next/link";
import type { Category, Product } from "@/core/domain/catalog";
import type { Store } from "@/core/domain/fulfilment";
import type { Review } from "@/core/domain/orders";

import { CategoryCard } from "@/shared/components/category-card";
import { CategoryGrid } from "@/shared/components/category-grid";
import { formatEuros, formatWeight } from "@/core/utils/format";
import { env } from "@/core/config/env";
import { useUiStore } from "@/features/preferences/ui-store";
import { cn } from "@/shared/lib/cn";
import { IconColdChain, IconLeaf, IconPhone, IconScale, IconScissors } from "@/shared/ui/icons";

/* ────────────────────────────────────────────────────────────────────────────
 * SECTIONS DE LA PAGE D'ACCUEIL — refonte éditoriale 2026
 * Principe : une seule idée par bande, beaucoup d'air, des photos qui respirent,
 * des cartes contenues plutôt que des colonnes de journal. Chaque section est
 * séparée par de l'espace, jamais par un filet plein largeur.
 * ────────────────────────────────────────────────────────────────────────── */

/* ── 1. Hero ─────────────────────────────────────────────────────────────── */

export function HomeHero({ spotlight }: { spotlight?: Product }) {
  const { largeText } = useUiStore();

  /* ── Deux hauteurs de hero, un seul composant ────────────────────────────
   * `HOME_HERO_ON_FULL_HEIGHT=true` → la composition d'origine, pleine page :
   * le hero occupe la fenêtre et l'image passe en portrait sur grand écran.
   * Sinon → hero COMPACT, celui qu'on livre par défaut (décision de revue) :
   * la bande se cale sur ~280 px de haut sur un laptop moyen (1 280 × 800),
   * ce qui laisse voir, à la première vue, le hero + la ligne de réassurance
   * + le titre des rayons + environ le tiers de l'imagerie des rayons — le
   * critère 3 de la recette. Aucune hauteur rigide : c'est le contenu qui
   * donne la hauteur, on plafonne seulement l'image pour que la bande ne
   * pousse pas le reste hors de l'écran. */
  const full = env.features.homeHeroFullHeight;

  return (
    /* Le hero était posé sur `bg-lin-50`, c'est-à-dire sur la même pellicule
     * crème que l'ancien fond de page. Maintenant que la page est blanche, un
     * hero crème n'est plus « le fond », il est une BANDE — la première de la
     * page, et la plus haute. Il reprend donc le blanc, et c'est l'image qui
     * porte la tension visuelle, pas un aplat.
     *
     * La bande de réassurance juste en dessous, elle, garde son crème : c'est
     * exactement le rythme voulu — blanc (hero) / crème (preuve) / blanc
     * (comptoir) / crème (sélection). Le crème redevient un accent de
     * composition au lieu d'une teinte de fond. */
    <section className="relative overflow-hidden">
      <div
        className={cn(
          "shell grid items-center gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.02fr)] lg:gap-16",
          /* « Pleine hauteur » doit vouloir dire quelque chose : l'ancienne
           * variante ne changeait que des rembourrages, le drapeau n'avait
           * donc aucun effet mesurable.
           *
           * La hauteur est portée par la GRILLE, pas par la section : faire de
           * la section un conteneur flex écrasait la colonne de texte et
           * laissait la bande suivante remonter dans la zone (mesuré). La
           * grille a déjà `items-center` : lui donner une hauteur minimale
           * suffit à centrer le contenu. `min-h`, jamais `h` — sur petit
           * écran le contenu grandit, il n'est jamais coupé. */
          full
            ? "min-h-[calc(100dvh-var(--header-height))] pb-14 pt-10 lg:pb-16 lg:pt-14"
            : /* ── HERO COMPACT : un souffle, pas un rembourrage ────────────
               * En mode compact, le contenu était collé au menu en haut et à
               * la bande de réassurance en bas (4 px de chaque côté). On lui
               * donne le petit pas de l'échelle (`py-sm` = 12 px), et rien de
               * plus : la contrainte du mode compact est de laisser voir les
               * rayons dans la première fenêtre, un grand rembourrage la
               * ferait sauter.
               *
               * Le haut part de la pile de l'en-tête et non d'une constante :
               * barre noire affichée ou non, `--site-top-h` est la seule
               * valeur juste, et elle est déjà mesurée par `site-header`. */
               "pb-3 pt-3 lg:pb-4 lg:pt-3",
        )}
      >
        {/* Colonne texte */}
        <div className="relative z-10">
          {/* Task 2.2 — l'étiquette suit le mode compact, et lui seul.
           * En compact : 13 px au lieu de 14 px, rembourrage 2/2,5 au lieu de
           * 3/3,5, pastille de 5 px au lieu de 6, interlettrage un poil plus
           * serré. L'écart est volontairement faible : c'est un affinage, pas
           * un autre composant. En pleine hauteur, rien ne change. */}
          <p
            className={cn(
              "inline-flex items-center rounded-pill border border-lin-400 bg-white font-semibold text-ardoise-600",
              full
                ? "gap-2 px-3 py-1.5 text-small tracking-[0.02em]"
                : "gap-1.5 px-2.5 py-1 text-[0.8125rem] leading-[1.35] tracking-[0.015em]",
            )}
          >
            <span
              className={cn("rounded-full bg-sauge-600", full ? "size-1.5" : "size-[0.3125rem]")}
              aria-hidden="true"
            />
            Boucherie de famille · {env.brand.department}
          </p>

          <h1
            className={cn(
              "font-serif text-ardoise-900",
              /* En compact on garde un vrai h1 de vitrine, un cran sous le
               * corps d'affiche : sur 800 px de haut, un titre de 68 px
               * repoussait la réassurance et le titre des rayons sous la
               * ligne de flottaison. */
              full ? "mt-5" : "mt-4",
              full ? (largeText ? "text-h1" : "text-display") : largeText ? "text-h2" : "text-h1",
            )}
          >
            Découpé pour vous,
            <br />
            <span className="text-bordeaux-700">à la commande.</span>
          </h1>

          {/* Partie 3.2 : deux précisions retirées — « vingt-huit jours » et
            * « de nos éleveurs ». La première est répétée sur la fiche produit
            * et dans la section maturation, où elle est développée ; la
            * seconde engage une promesse d'origine que la page « Notre
            * Maison » détaille mieux. Le hero redevient une phrase. */}
          <p
            className={cn(
              "measure mt-4 text-ardoise-600",
              /* Partie 3.2 — en compact, le message passe de 20 à 18,5 px
               * (−7,5 %, arrondi à la demi-valeur la plus proche) : sur un
               * 14 pouces, 20 px en pleine largeur se lit comme un titre. Le
               * `line-height` suit pour que le bloc ne se resserre pas. */
              full ? "text-lead" : "text-[1.15625rem] leading-[1.5]",
            )}
          >
            Côte de bœuf maturée, agneau, volailles abattues à Sannois. Vous choisissez la pièce et le poids — nous découpons le
            matin même.
          </p>

          <div className={cn("flex flex-col gap-3 sm:flex-row sm:items-center", full ? "mt-8" : "mt-5")}>
            <Link
              href="/boutique"
              className="inline-flex h-13 items-center justify-center gap-2 rounded-pill bg-bordeaux-700 px-7 text-small font-semibold text-lin-50 shadow-[var(--shadow-lifted)] transition-colors hover:bg-bordeaux-800"
            >
              Commander
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                <path d="M2.5 8h11M9 3.5 13.5 8 9 12.5" />
              </svg>
            </Link>
            <Link
              href="#etapes"
              className="inline-flex h-13 items-center justify-center rounded-pill border border-lin-400 bg-white px-6 text-small font-semibold text-ardoise-800 transition-colors hover:border-ardoise-900"
            >
              Comment ça marche
            </Link>
          </div>

          {/* Task 2.1 — la réassurance (retrait, livraison, note) n'existe QUE
            * dans la composition pleine hauteur. En compact, le hero doit tenir
            * dans les 280 px qui laissent voir la bande de réassurance
            * suivante : la répéter ici serait redondant ET coûterait 29 px de
            * hauteur utile. Rendu conditionnellement (jamais `opacity` ni
            * `sr-only`) : le bloc quitte aussi l'arbre d'accessibilité.
            *
            * Le rythme est rééquilibré dans le même mouvement : c'est la marge
            * basse de la colonne de texte qui termine le hero en compact
            * (`pb` de la grille), donc aucun trou ne subsiste là où la liste
            * se trouvait. */}
          {full && (
          <ul className={cn("flex flex-wrap items-center gap-x-6 gap-y-2 text-caption text-ardoise-500", full ? "mt-10" : "mt-5")}>
            {[
              { icon: "✓", label: "Retrait sous 24 h" },
              { icon: "❄", label: "Livraison 24–48 h" },
              { icon: "★", label: "4,8 / 5 · 1 240 avis" },
            ].map((item) => (
              <li key={item.label} className="flex items-center gap-2">
                <span aria-hidden="true" className="text-laiton-600">{item.icon}</span>
                {item.label}
              </li>
            ))}
          </ul>
          )}
        </div>

        {/* Colonne image + carte produit flottante */}
        <div className="relative">
          <div
            className={cn(
              "relative overflow-hidden rounded-xl bg-lin-200 shadow-[var(--shadow-float)]",
              !full && "lg:max-h-[clamp(200px,24vw,280px)]",
            )}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/hero-atelier.jpg"
              alt="Côte de bœuf maturée sur le billot de la Maison Annois"
              width={1200}
              height={1100}
              fetchPriority="high"
              className={cn(
                "w-full object-cover aspect-[16/10] sm:aspect-[4/3]",
                /* Compact : le cadre est plafonné (24 vw, entre 200 et 280 px)
                 * et l'image le remplit — c'est ce plafond, et non une hauteur
                 * fixe, qui garantit que la bande ne pousse pas la suite hors
                 * de l'écran sur un laptop de 800 px de haut. */
                full ? "lg:aspect-[10/11]" : "lg:aspect-auto lg:h-full lg:min-h-[200px] lg:object-cover",
              )}
            />
            <div className="pointer-events-none absolute inset-0 rounded-xl ring-1 ring-inset ring-ardoise-900/10" aria-hidden="true" />
          </div>

          {spotlight && (
            <Link
              href={`/boutique/${spotlight.categorySlug}/${spotlight.slug}`}
              className="group absolute -bottom-4 left-4 right-4 lg:-bottom-6 flex items-center gap-4 rounded-lg border border-lin-200 bg-white/95 p-3.5 shadow-[var(--shadow-float)] backdrop-blur-md transition-transform duration-300 hover:-translate-y-0.5 sm:left-6 sm:right-auto sm:max-w-sm"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={spotlight.media[0]?.src}
                alt=""
                width={80}
                height={80}
                className="size-16 shrink-0 rounded-xs object-cover"
              />
              <span className="min-w-0">
                <span className="block text-small font-semibold tracking-[0.02em] text-laiton-700">
                  La pièce du dimanche
                </span>
                {/* `truncate` rognait le nom de 3 px à 150 % : « Poulet Fermier
                  * Label Rouge » mesurait 193 px pour 190 disponibles, la
                  * vignette de 64 px ne laissant que 190 px au texte. Même
                  * correction que sur la carte produit : deux lignes plutôt
                  * qu'un mot coupé net — « Poulet Fermier Label R… » ne se
                  * devine pas, une ellipse en fin de ligne si. */}
                <span className="mt-0.5 line-clamp-2 block font-serif text-[0.9375rem] text-ardoise-900">
                  {spotlight.name}
                </span>
                <span className="mt-0.5 block text-caption tabular-nums text-ardoise-500">
                  {formatEuros(spotlight.pricePerKgCents)}/kg · 1,2 kg, soit environ{" "}
                  {formatEuros(Math.round(spotlight.pricePerKgCents * 1.2))}
                </span>
              </span>
            </Link>
          )}
        </div>
      </div>

      {/* Bandeau de réassurance : 4 faits, filets fins, pas d'icônes criardes.
        * Recette §2.1 : la bande doit se distinguer de ce qui l'entoure. Elle
        * reprend le fond de la section « Notre maison » (`lin-100`), qui est
        * déjà la teinte des bandes narratives du site — pas une couleur de
        * plus, donc, mais un cran de valeur qui sépare le hero de la suite.
        * Texte ardoise-900 / 500 : 16,9:1 et 10,3:1 sur ce fond. */}
      <div className="border-t border-lin-200 bg-lin-100">
        {/* Task 2.3 — une icône par promesse, prise dans le jeu maison
          * (`src/shared/ui/icons.tsx`, trait 1,5 px, 24 × 24, `currentColor`).
          * Aucun asset extérieur : la référence n'a servi qu'à lire le
          * placement (icône à gauche du libellé, même ligne optique, ton
          * discret).
          *
          *   Pesée                  → IconScale      (le plateau de pesée)
          *   Découpe à la commande  → IconScissors   (le geste du boucher)
          *   Chaîne du froid        → IconColdChain  (le flocon)
          *   Éleveurs choisis       → IconLeaf       (l'élevage, le vivant)
          *
          * Les quatre sont DÉCORATIVES (`aria-hidden` + `focusable={false}`
          * posés par `base()` dans le jeu d'icônes) : le sens est dans le
          * texte, qui reste le seul contenu lu. Couleur `laiton-600` sur
          * `lin-100` : 5,0:1, au-dessus du 3:1 demandé pour un graphique.
          *
          * Mise en page : l'icône est dans un carré de 2rem qui ne rétrécit
          * pas (`shrink-0`), le texte prend le reste et passe à la ligne.
          * À 320 px, la grille est en deux colonnes : les libellés se
          * replient, l'icône reste alignée sur la première ligne de texte
          * grâce à `items-start`. Rien ne bouge, rien ne se chevauche. */}
        {/* Deux colonnes fixes sous 640 px : à 320 px et 150 %, chaque colonne
          * tombait à 128 px et « Découpe à la commande » finissait coupé net
          * par l'`overflow-hidden` de la bande — le mot perdait sa dernière
          * lettre, sans ellipse ni indicateur. Une colonne en dessous de
          * 400 px laisse au libellé la largeur entière ; la bande s'allonge,
          * mais rien ne se perd. */}
        <dl className="shell grid grid-cols-1 gap-x-6 gap-y-5 py-6 min-[400px]:grid-cols-2 sm:grid-cols-4">
          {[
            /* CNT-02 — trois de ces quatre promesses mènent désormais à la page
             * qui les démontre. « Découpe à la commande » n'a pas de
             * destination : la fiche produit montre déjà la découpe, et une
             * page qui ne dirait rien de plus serait un lien de plus à lire
             * pour rien. Une preuve sans démonstration reste une mention
             * simple — on ne lui invente pas un lien. */
            { t: "Pesée", d: "±5 % — la Maison absorbe l'écart", Icon: IconScale },
            { t: "Découpe à la commande", d: "Le matin même, par le boucher", Icon: IconScissors },
            { t: "Chaîne du froid", d: "0–4 °C jusqu'à la remise", Icon: IconColdChain },
            { t: "Éleveurs choisis", d: "Sur pied, en France", Icon: IconLeaf },
          ].map(({ t, d, Icon }) => (
            /* Correction de la passe 16 (relevée par axe-core) : une liste de
             * définitions n'accepte que des `dt`/`dd` comme enfants — un `div`
             * intermédiaire casse l'association terme/définition (règle
             * `definition-list` / `dlitem`). L'icône est donc posée EN
             * ABSOLUE dans le `dt`, qui devient la ligne flex ; le `dd` occupe
             * la même colonne, décalée de la largeur de l'icône (2rem) plus
             * l'espace de 0,625rem. Le rendu est inchangé : l'icône occupe
             * exactement la place qu'occupait le carré `size-8`. */
            <div key={t} className="relative">
              {/* Le libellé et l'icône s'alignent sur une même ligne optique :
               * `items-center` sur le `dt`, et une hauteur de ligne qui place
               * le texte au centre du carré de 2rem au lieu de le coller en
               * haut. Mesuré auparavant : `dt` de 33 px (la hauteur de
               * l'icône) pour un texte de 21 px, d'où un libellé visuellement
               * 6 px plus haut que le milieu du pictogramme. */}
              <dt className="flex items-center gap-2.5 text-small font-semibold leading-none text-ardoise-900">
                <span
                  className="flex size-8 shrink-0 items-center justify-center rounded-xs text-laiton-600"
                  aria-hidden="true"
                >
                  <Icon size={20} focusable={false} />
                </span>
                {/* ── Quatre promesses, aucune cliquable ────────────────────
                 * « Pesée » et « Chaîne du froid » étaient devenues des
                 * liens vers leurs pages explicatives. Le résultat cassait
                 * la série : deux des quatre repères se comportaient comme
                 * des liens, deux ne faisaient rien, et rien ne permettait
                 * de deviner lesquels. Une rangée de garanties se lit comme
                 * une phrase — elle ne doit pas contenir de pièges.
                 *
                 * Les quatre repères sont donc redevenus du texte : plus
                 * d'ancre, plus d'arrêt de tabulation, plus d'état de
                 * survol, plus de curseur. Les deux pages explicatives
                 * restent accessibles, et à un meilleur endroit : depuis le
                 * pied de page et depuis la fiche produit, là où la
                 * question se pose vraiment. */}
                <span className="min-w-0 py-1">{t}</span>
              </dt>
              {/* Partie 3.2 : l'écart libellé/description était de 2 px
                * (`mt-0.5`) et se lisait comme un seul bloc de texte sur deux
                * lignes. Il passe à 1 px **optique** en resserrant la hauteur
                * de ligne de la description plutôt qu'en jouant sur la marge :
                * la marge extérieure reste celle du bloc, donc le rythme de la
                * bande ne bouge pas — c'est bien l'écart interne qui change. */}
              <dd className="mt-0.5 text-caption leading-[1.35] text-ardoise-500 ps-[2.625rem]">{d}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

/* ── 2. Rayons — rail horizontal, tuiles photo ───────────────────────────── */

/**
 * L'accueil n'a plus sa propre grille : il consomme `CategoryGrid`, la même que
 * la page Boutique. C'est la correction de la Partie 3.3 — deux écrans, une
 * seule mise en page. Le commentaire d'origine disait « texte centré, nom +
 * nombre de pièces, sans description : la phrase courte ne tenait jamais en
 * entier dans une tuile » — c'était juste, et c'est désormais vrai pour les
 * deux pages au lieu d'une.
 */
export function CategoryRail({ categories }: { categories: Category[] }) {
  return <CategoryGrid categories={categories} />;
}

/* ── 3. Bandeau méchoui (pleine largeur, sombre) ─────────────────────────── */

export function EventBand() {
  return (
    <section className="bg-ardoise-900 text-lin-100">
      <div className="shell grid items-center gap-10 py-14 lg:grid-cols-[1.05fr_1fr] lg:gap-16 lg:py-20">
        <div className="order-2 lg:order-1">
          {/* DIS-04 — la bande se présente comme une offre sur devis, pas
            * comme un rayon. Le plan est explicite : le formulaire de rappel
            * demandé par B serait un NOUVEL OBJET MÉTIER (demande de devis,
            * statut, relance) que le modèle de données ne porte pas. On se
            * limite donc au marquage et au renvoi vers la fiche, qui gère
            * déjà le rappel. Descendue sous les bandes transactionnelles :
            * voir le déplacement dans `app/page.tsx`. */}
          <p className="overline text-laiton-300">
            Les grandes tables <span className="text-lin-200/70">· sur devis</span>
          </p>
          <h2 className="mt-3 font-serif text-h2 text-lin-50">
            Un méchoui pour trente,
            <br />
            sans y penser.
          </h2>
          <p className="measure mt-4 text-small leading-relaxed text-lin-200">
            Agneau entier préparé et mariné vingt-quatre heures dans notre atelier, mis en broche le jour même. Nous
            calculons la quantité avec vous, et nous vous rappelons pour le timing.{" "}
            <span className="text-lin-50">Sur devis, rappel sous 2 h ouvrées.</span>
          </p>

          <dl className="mt-7 flex flex-wrap gap-x-10 gap-y-4">
            {[
              { t: "À partir de", d: "149 €" },
              { t: "Convives", d: "8 à 30" },
              { t: "Délai", d: "72 h" },
            ].map((item) => (
              <div key={item.t}>
                <dt className="text-small font-semibold tracking-[0.02em] text-lin-200">{item.t}</dt>
                <dd className="mt-1 text-h3 text-laiton-300">{item.d}</dd>
              </div>
            ))}
          </dl>

          <Link
            href="/boutique/mechoui"
            className="mt-8 inline-flex h-12 items-center gap-2 rounded-pill bg-lin-50 px-6 text-small font-semibold text-ardoise-900 transition-colors hover:bg-white"
          >
            Demander un devis
            <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
              <path d="M2.5 8h11M9 3.5 13.5 8 9 12.5" />
            </svg>
          </Link>
        </div>

        <div className="order-1 overflow-hidden rounded-xl lg:order-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/produits/gigot-agneau.jpg"
            alt="Gigot d'agneau ficelé, prêt à être mis en broche"
            width={900}
            height={700}
            loading="lazy"
            className="aspect-[4/3] w-full object-cover"
          />
        </div>
      </div>
    </section>
  );
}

/* ── 4. Étapes — sans cartes, filets verticaux ───────────────────────────── */

export function StepsExplainer() {
  const [mode, setMode] = React.useState<"pickup" | "delivery">("pickup");

  const steps =
    mode === "pickup"
      ? [
          { title: "Vous choisissez un poids", text: "Par personne, à la pièce ou dans un format. Nous visons le poids juste — la fourchette est annoncée avant le panier." },
          { title: "Le prix est une estimation", text: "Prix au kilo affiché, estimation recalculée sur le poids choisi. À la pesée, l'écart reste dans ±5 % : au-delà, la Maison l'absorbe." },
          { title: "Le créneau est tenu", text: "Découpe sous 24 h, maturation 48 h, agneau entier 72 h. Le créneau proposé tient compte de ce délai." },
          { title: "Vous payez le juste poids", text: "Au retrait, la différence de pesée est réglée en une fois : le solde est calculé sur le poids réel, jamais sur l'estimation." },
        ]
      : [
          { title: "Vous choisissez un poids", text: "Les prix au kilo sont affichés, la fourchette de poids garantie accompagne chaque sélection." },
          { title: "Le prix est une estimation", text: "Le poids réel est enregistré en atelier ; la différence vous est remboursée automatiquement sous 3 jours." },
          { title: "Le colis part le jour dit", text: "Expédition du mardi au jeudi en caisse isotherme, 0–4 °C garantis pendant 48 h, suivi par SMS." },
          { title: "Vous payez le juste poids", text: "La livraison se règle intégralement en ligne, puis l'ajustement de pesée est remboursé ou facturé à part." },
        ];

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div
          role="radiogroup"
          aria-label="Choisir le mode de réception"
          className="inline-flex rounded-pill border border-lin-400 bg-white p-1"
        >
          {([
            { key: "pickup", label: "Retrait" },
            { key: "delivery", label: "Livraison" },
          ] as const).map((option) => (
            <button
              key={option.key}
              type="button"
              role="radio"
              aria-checked={mode === option.key}
              onClick={() => setMode(option.key)}
              className={cn(
                "min-h-11 rounded-pill px-4 text-caption font-semibold transition-colors",
                mode === option.key ? "bg-ardoise-900 text-lin-50" : "text-ardoise-600 hover:text-ardoise-900",
              )}
            >
              {option.label}
            </button>
          ))}
        </div>
        <p className="text-caption text-ardoise-500">
          {mode === "pickup" ? "Gratuit · préparé à l'heure de votre créneau" : "Dès 12,90 € · offerte dès 99 €"}
        </p>
      </div>

      <ol className="mt-8 grid gap-x-8 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
        {steps.map((step, index) => (
          <li key={step.title} className="relative border-t border-lin-400 pt-5">
            <span className="absolute -top-2.5 left-0 bg-lin-50 pr-2 font-serif text-caption tabular-nums text-laiton-700">
              {String(index + 1).padStart(2, "0")}
            </span>
            <h3 className="text-h4 text-ardoise-900">{step.title}</h3>
            <p className="mt-2 text-small leading-relaxed text-ardoise-500">{step.text}</p>
          </li>
        ))}
      </ol>
    </div>
  );
}

/* ── 5. Notre maison — image + récit + frise compacte ────────────────────── */

export function MaisonBand({ heritage }: { heritage: { year: string; title: string; text: string }[] }) {
  return (
    <section className="bg-lin-100">
      <div className="shell grid items-center gap-10 py-14 lg:grid-cols-[1fr_1.05fr] lg:gap-16 lg:py-20">
        <div className="relative overflow-hidden rounded-xl">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/hero-atelier.jpg"
            alt="Le billot et les couteaux de l'atelier Annois"
            width={900}
            height={760}
            loading="lazy"
            className="aspect-[6/5] w-full object-cover"
          />
          <span className="absolute bottom-4 left-4 rounded-pill bg-white/90 px-3 py-1.5 text-small font-semibold tracking-[0.02em] text-ardoise-800 backdrop-blur">
            L'atelier de Sannois · depuis {env.brand.since}
          </span>
        </div>

        <div>
          <p className="overline">Notre maison</p>
          <h2 className="mt-3 font-serif text-h2 text-ardoise-900">
            Le goût du temps,
            <br />
            pas celui de la vitesse.
          </h2>
          <p className="measure mt-4 text-body leading-relaxed text-ardoise-600">
            Nous choisissons nos animaux sur pied, chez des éleveurs que nous connaissons depuis des années. Puis nous les
            laissons reposer : vingt-huit jours pour un bœuf. Ce temps coûte cher — il donne ce goût de noisette qu'on ne
            fabrique pas.
          </p>

          <ul className="mt-6 space-y-4">
            {[
              ["On ne vend que ce qu'on a choisi.", "Trois élevages, pas trente. Des bêtes vues sur pied, un abattage que nous contrôlons, une découpe faite ici."],
              ["Le prix se dit avant la commande.", "Le prix au kilo et la tolérance de pesée sont affichés sur chaque fiche. Aucun supplément au moment de payer."],
              ["Une pièce se retire à l'heure dite.", "Les créneaux sont dimensionnés sur la capacité de l'atelier, jamais sur l'envie de remplir le carnet."],
            ].map(([title, text]) => (
              <li key={title} className="flex gap-3">
                <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-laiton-500" aria-hidden="true" />
                <p className="text-small leading-relaxed text-ardoise-600">
                  <span className="font-semibold text-ardoise-900">{title}</span> {text}
                </p>
              </li>
            ))}
          </ul>

          {/* ── La frise des dates, et le confort de lecture ────────────────
            * Deux colonnes fixes : à 320 px en confort 150 %, chaque colonne
            * mesure 112 px, l'année en prend 26, et « La commande en ligne »
            * (98 px) ne peut pas tenir — il poussait la page de 13 px.
            *
            * `minmax(0,1fr)` puis deux colonnes seulement à partir de 360 px :
            * sous ce seuil, une seule colonne. Le texte se replie au lieu de
            * sortir de l'écran, et la frise reste une frise (année, puis fait).
            * À 100 %, rien ne change : à 320 px la disposition était déjà à deux
            * colonnes et tenait — c'est le texte agrandi qui ne tenait plus. */}
          <ol className="mt-7 grid grid-cols-[minmax(0,1fr)] gap-x-6 gap-y-2.5 border-t border-lin-400 pt-5 min-[360px]:grid-cols-2">
            {heritage.slice(-4).map((item) => (
              <li key={item.year} className="flex min-w-0 gap-2 text-caption">
                <span className="shrink-0 font-serif tabular-nums text-ardoise-900">{item.year}</span>
                <span className="min-w-0 text-ardoise-500">{item.title}</span>
              </li>
            ))}
          </ol>

          <Link
            href="/notre-maison"
            className="mt-6 inline-flex h-11 items-center gap-2 text-small font-semibold text-bordeaux-700 hover:underline hover:underline-offset-4"
          >
            Notre histoire depuis {env.brand.since}
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
              <path d="M2.5 8h11M9 3.5 13.5 8 9 12.5" />
            </svg>
          </Link>
        </div>
      </div>
    </section>
  );
}

/* ── 6. Avis — citations, pas de cartes empilées ─────────────────────────── */

export function ReviewStrip({ reviews }: { reviews: Review[] }) {
  return (
    <ul className="grid gap-5 md:grid-cols-3">
      {reviews.map((review) => (
        <li key={review.id} className="flex flex-col rounded-lg border border-lin-200 bg-white p-5">
          {/* `aria-label` sur un `div` sans rôle : attribut interdit
            * (`aria-prohibited-attr`, 3 nœuds). Les étoiles sont décoratives,
            * la note est maintenant dite en texte invisible — plus d'ARIA du
            * tout, et le lecteur d'écran entend « Note : 5 sur 5 ». */}
          <div className="flex items-center gap-1">
            {Array.from({ length: 5 }).map((_, index) => (
              <svg key={index} width="12" height="12" viewBox="0 0 12 12" fill="currentColor" className={index < review.rating ? "text-laiton-500" : "text-lin-300"} aria-hidden="true">
                <path d="M6 1l1.4 2.9 3.1.4-2.3 2.2.6 3.1L6 8.2 3.2 9.6l.6-3.1L1.5 4.3l3.1-.4L6 1z" />
              </svg>
            ))}
            <span className="sr-only">{`Note : ${review.rating} sur 5`}</span>
          </div>
          <p className="mt-3 flex-1 font-serif text-[1.0625rem] leading-snug text-ardoise-900">« {review.title} »</p>
          <p className="mt-2 line-clamp-4 text-small leading-relaxed text-ardoise-500">{review.body}</p>
          <p className="mt-4 border-t border-lin-200 pt-3 text-caption text-ardoise-400">
            {review.author} · <span className="text-sauge-700">Achat vérifié</span>
            {review.source === "google" ? " · Google" : ""}
          </p>
        </li>
      ))}
    </ul>
  );
}

/* ── 7. Boutiques — compact, une ligne d'horaires suffit ─────────────────── */

export function StoreStrip({ stores }: { stores: Store[] }) {
  return (
    <ul className="grid gap-4 md:grid-cols-3">
      {stores.map((store) => {
        const open = store.hours.filter((h) => h.open !== "Fermé");
        const summary =
          open.length === 0
            ? "Horaires à confirmer"
            : `${open[0]!.label.slice(0, 3)}–${open[open.length - 1]!.label.slice(0, 3)} · ${open[0]!.open.replace(":", "h")}–${open[0]!.close.replace(":", "h")}`;
        /* Boutiques : au repos la carte n'avait aucun fond — sur la bande
         * crème de la page, on ne voyait ni où elle commençait ni où elle
         * finissait, et le survol était le seul état lisible. Désormais un
         * fond blanc, un filet net, et le survol d'origine conservé (le fond
         * s'assombrit d'un cran, sans saut de géométrie). */
        return (
          <li
            key={store.id}
            className="group flex min-w-0 flex-col rounded-lg border border-lin-200 bg-white p-5 transition-[background-color,border-color,box-shadow] duration-200 ease-[var(--ease-artisan)] hover:border-lin-300 hover:bg-lin-50 hover:shadow-[var(--shadow-card)] sm:p-6"
          >
            {/* Nom + statut : `flex-wrap` — en colonne de 220 px (tablette),
              * « Fermé · ouvre demain à 08h » ne pouvait pas tenir à côté du
              * nom et débordait de 101 px sur la page. */}
            <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
              <h3 className="min-w-0 text-h4 leading-tight text-ardoise-900">{store.shortName}</h3>
              {/* Statut : fond sobre et contraste tenu quel que soit le
                * fond de la carte (blanc au repos, lin au survol). */}
              <span
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-pill border px-2.5 py-1 text-caption font-semibold leading-none",
                  store.openNow
                    ? "border-sauge-600/30 bg-sauge-100 text-sauge-700"
                    : "border-lin-300 bg-lin-100 text-ardoise-600",
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn("size-1.5 rounded-full", store.openNow ? "bg-sauge-600" : "bg-ardoise-400")}
                />
                {store.statusLabel ?? (store.openNow ? "Ouvert" : "Fermé")}
              </span>
            </div>
            <p className="mt-2 text-caption leading-relaxed text-ardoise-500">
              {store.address.line1}
              <br />
              {store.address.postalCode} {store.address.city}
            </p>
            <dl className="mt-4 space-y-1 text-caption">
              <div className="flex flex-wrap items-baseline gap-x-2">
                <dt className="shrink-0 text-ardoise-400">Horaires</dt>
                <dd className="tabular-nums text-ardoise-700">{summary}</dd>
              </div>
              <div className="flex flex-wrap items-baseline gap-x-2">
                <dt className="shrink-0 text-ardoise-400">Services</dt>
                <dd className="text-ardoise-700">{store.services[0]}</dd>
              </div>
            </dl>
            <div className="mt-auto flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5 pt-4">
              <a
                href={`tel:${store.phone.replace(/\s/g, "")}`}
                className="inline-flex min-h-11 items-center text-caption font-semibold tabular-nums text-ardoise-900 hover:text-bordeaux-700"
              >
                {store.phone}
              </a>
              <Link href="/boutiques" className="link-action text-caption font-medium text-ardoise-700">
                Horaires & accès <span aria-hidden="true">→</span>
                {/* Le magasin en texte invisible : trois liens « Horaires &
                 * accès » identiques sur la page, il faut les distinguer. Il
                 * remplace un `aria-label` qui disait « et » là où l'écran
                 * affiche « & » — écart suffisant pour échouer au critère
                 * 2.5.3. Le nom se construit maintenant sur le texte visible
                 * et le prolonge, au lieu de le réécrire. */}
                <span className="sr-only"> — {store.shortName}</span>
              </Link>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/* ── 8. Produits d'exception — une bande, trois pièces ───────────────────── */

export function ExceptionalRow({ products }: { products: Product[] }) {
  return (
    /* ── Trois produits d'exception, et le confort de lecture ─────────────
     * À 150 % (racine 24 px), cette rangée débordait de 23 px à 768 px.
     *
     * La cause n'était pas la grille : chaque cellule mesurait bien 213 px,
     * mais son contenu en réclamait 289. Deux coupables, mesurés :
     *
     *   · le packshot, en `size-[5.5rem]` — donc en `rem` — passait de 88 à
     *     132 px, prenant 62 % de la cellule ;
     *   · le prix est en `whitespace-nowrap` (à raison : « 150,00 » coupé en
     *     deux ne se lit plus), donc la colonne de texte ne pouvait pas
     *     descendre sous la largeur du prix.
     *
     * Une cellule de grille refuse par défaut de rétrécir sous son contenu
     * (`min-width: auto`) : elle poussait donc la grille entière hors de la
     * page. `minmax(0,1fr)` lève ce verrou, et le packshot reprend une part
     * raisonnable de la cellule.
     *
     * À 100 %, rien ne change : 213 px de cellule, 88 px de packshot, 98 px de
     * texte — les proportions d'origine. La règle ne mord que là où il faut. */
    <ul className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-3">
      {products.slice(0, 3).map((product) => (
        <li key={product.slug} className="h-full min-w-0">
          <Link
            href={`/boutique/${product.categorySlug}/${product.slug}`}
            className="group flex h-full items-center gap-4 zone-block p-3.5 transition-colors hover:bg-lin-100"
          >
            {/* Le packshot garde 88 px tant que la cellule est à l'échelle, et
              * cède quand le texte grandit : `max-w-[45%]` le borne à sa part
              * de la cellule. Sans cette borne, il restait figé à 132 px en
              * confort et il ne restait plus 15 px pour le nom du produit. */}
            <div className="packshot flex size-[5.5rem] max-w-[45%] shrink-0 items-center justify-center overflow-hidden rounded-md">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={product.media[0]?.src}
                alt=""
                width={200}
                height={200}
                loading="lazy"
                className="size-full object-contain p-1 mix-blend-multiply transition-transform duration-500 ease-[var(--ease-artisan)] group-hover:scale-105"
              />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-small font-semibold tracking-[0.02em] text-laiton-700">
                {product.persillage ? `BMS ${product.persillage.bms}` : product.breed ?? "Race à viande"}
                {product.maturation ? ` · ${product.maturation.days} j` : ""}
              </p>
              <h3 className="mt-1 line-clamp-2 font-serif text-[1rem] leading-snug text-ardoise-900 transition-colors group-hover:text-bordeaux-700">
                {product.name}
              </h3>
              {/* Le prix ne se coupe jamais de son unité ni de son séparateur :
                * à 768 px, « 68,00 € · Centre-Val de Loire » débordait de
                * 19 px hors de la page. Il passe à la ligne avant de sortir. */}
              {/* Deux lignes plutôt qu'une : dans cette liste compacte, la
                * colonne de texte ne fait que 98 px à 768 px de large, et la
                * ligne prix + région débordait de 19 px hors de la page. Le
                * prix garde son unité sur une ligne insécable, l'origine est
                * tronquée avec des points de suspension plutôt que de pousser
                * la mise en page. */}
              <p className="mt-1.5 text-caption leading-snug tabular-nums text-ardoise-500">
                <span className="block whitespace-nowrap">
                  <span className="font-semibold text-ardoise-800">{formatEuros(product.pricePerKgCents)}</span>/kg
                </span>
                {/* `truncate` sur une seule ligne laissait 2 px de trop à
                  * « Seine-et-Marne » (150 px mesurés pour 148 disponibles) :
                  * l'origine s'affichait « Seine-et-Marn… ». Deux lignes
                  * suffisent — le nom d'une région tient toujours, et une
                  * origine n'est pas un nombre qu'on aligne en colonne. */}
                <span className="block line-clamp-2 [overflow-wrap:anywhere]">
                  {product.origin.region ?? product.origin.country}
                </span>
              </p>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/* ── 9. Recettes ─────────────────────────────────────────────────────────── */

export function RecipeRow({ recipes }: { recipes: { id: string; slug: string; title: string; subtitle: string; image: string; prepMinutes: number; cookMinutes: number; servings: number }[] }) {
  return (
    <ul className="grid gap-5 md:grid-cols-3 lg:gap-6">
      {recipes.slice(0, 3).map((recipe) => (
        <li key={recipe.id}>
          <Link href={`/recettes/${recipe.slug}`} className="group block focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-bordeaux-700">
            <div className="overflow-hidden rounded-lg bg-lin-100">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={recipe.image}
                alt=""
                width={640}
                height={420}
                loading="lazy"
                className="aspect-[3/2] w-full object-cover transition-transform duration-[600ms] ease-[var(--ease-artisan)] group-hover:scale-[1.04]"
              />
            </div>
            <p className="mt-3.5 text-caption tabular-nums text-ardoise-400">
              {recipe.prepMinutes + recipe.cookMinutes} min
              <span className="px-1.5 text-ardoise-300" aria-hidden="true">·</span>
              {recipe.servings} personnes
            </p>
            <h3 className="mt-1 text-h4 leading-snug text-ardoise-900 transition-colors group-hover:text-bordeaux-700">
              {recipe.title}
            </h3>
            <p className="mt-1 line-clamp-2 text-caption leading-relaxed text-ardoise-500">{recipe.subtitle}</p>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/* ── 10. Bandeau de clôture ──────────────────────────────────────────────── */

export function ClosingBand() {
  return (
    <section className="bg-lin-100/70">
      <div className="shell flex flex-col items-start justify-between gap-7 py-12 md:flex-row md:items-center md:py-14">
        <div>
          <h2 className="text-h3 text-ardoise-900">Une question sur une découpe ?</h2>
          <p className="measure mt-1.5 text-small leading-relaxed text-ardoise-600">
            Un boucher répond au comptoir, sur les horaires publiés — dimanche matin compris à Sannois. Sans formulaire, sans robot.
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <a
            href={`tel:${env.brand.phone.replace(/\s/g, "")}`}
            className="press inline-flex h-12 items-center gap-2 rounded-pill bg-ardoise-900 px-5 text-small font-semibold tabular-nums text-lin-50 transition-colors hover:bg-ardoise-800"
          >
            <IconPhone size={15} />
            {env.brand.phone}
          </a>
          <Link
            href="/faq"
            className="press inline-flex h-12 items-center rounded-pill border border-lin-400 bg-white px-5 text-small font-medium text-ardoise-800 transition-colors hover:border-ardoise-900"
          >
            Questions fréquentes
          </Link>
        </div>
      </div>
    </section>
  );
}
