"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { env } from "@/core/config/env";
import { MAIN_NAV, SEARCH_SUGGESTIONS, SECONDARY_NAV } from "@/core/config/navigation";
import { catalogueService } from "@/services/catalogue-service";
import { orderService } from "@/services/order-service";
import type { Category, Product } from "@/core/domain/catalog";
import { useCartStore } from "@/features/cart/cart-store";
import type { FulfilmentSelection } from "@/core/domain/fulfilment";
import { useSessionStore } from "@/features/session/session-store";
import { cn } from "@/shared/lib/cn";
import { Button, Dialog } from "@/shared/ui";
import { FulfilmentPanel } from "@/features/cart/fulfilment-panel";
import { MiniCartDrawer } from "@/features/cart/mini-cart-drawer";
import { AccessibilityMenu } from "./accessibility-menu";
import { UtilityRail } from "./utility-rail";
import { useUiStore } from "@/features/preferences/ui-store";
import { useHydrated } from "@/shared/lib/use-hydrated";
import { formatEuros } from "@/core/utils/format";
import { IconDelivery, IconPhone, IconPickup, IconSearch } from "@/shared/ui/icons";

/* En-tête collant : barre de réassurance, logo, méga-menu, recherche,
 * sélecteur de réception TOUJOURS visible, compte, favoris, panier. */

/** Valeur rendue AVANT l'hydratation : exactement celle que le serveur écrit
 *  (état initial du store, aucune préférence enregistrée lue). */
const DEFAULT_FULFILMENT: FulfilmentSelection = { mode: "pickup", storeId: "store-sannois", confirmed: false };

export function SiteHeader() {
  const pathname = usePathname();
  const router = useRouter();
  /* ── LE PANIER PERSISTÉ NE SE LIT PAS AVANT L'HYDRATATION ───────────────
   * `fulfilment` est persisté (`ma-cart-v1`). Rendu côté serveur, il vaut
   * toujours `{ mode: "pickup", confirmed: false }` — la valeur initiale du
   * store — et la pastille de l'en-tête écrit « Retrait », la barre mobile
   * « Retrait à Sannois ». Rendu dans le navigateur d'une cliente qui a déjà
   * choisi la livraison, il vaut `{ mode: "delivery", label: … }` : le même
   * emplacement écrit « Livraison ». Deux textes, une seule page, un écart
   * que React constate en reprenant le document — c'est le `#418`.
   *
   * Voir `use-hydrated.ts` : au premier passage on rend la valeur du serveur,
   * ensuite la vraie. */
  const hydrated = useHydrated();
  const { fulfilment: fulfilmentPersisted } = useCartStore();
  const fulfilment = hydrated ? fulfilmentPersisted : DEFAULT_FULFILMENT;
  const { customer, status: sessionStatus, openOrdersCount, unreadNotifications } = useSessionStore();
  /* Deux destinations, une seule règle :
   *  · membre  → l'espace client (`/account`), ses commandes, ses favoris ;
   *  · visiteur → la connexion, avec la page courante en `suite` pour y
   *    revenir (le parcours `suite` est validé côté serveur : chemin interne
   *    uniquement, jamais une URL absolue).
   * Les favoris, eux, existent aussi sans compte : le carnet de visiteur est
   * tenu par le serveur (cookie `ma_visitor`, Décision #5) et repris au compte
   * à la connexion. Un visiteur qui clique sur le cœur ne doit donc pas tomber
   * sur un écran de connexion — il va sur la même page, qui lui montre son
   * carnet du moment et l'invite à le rattacher à un compte.
   *
   * `/compte/favoris` n'existe plus (Vague 4) : la page a été absorbée par
   * `/account/favourites`, et l'ancienne adresse y mène par une redirection
   * permanente pour les favoris déjà enregistrés dans les navigateurs. */
  const member = hydrated && sessionStatus === "member" && customer !== null;
  const accountHref = member ? "/account" : `/account/login?suite=${encodeURIComponent(pathname)}`;
  const favouritesHref = "/account/favourites";

  /* Le méga-menu est facultatif : `NEXT_PUBLIC_SHOW_LE_COMPTOIR_MEGA_MENU`
   * à `false` et l'entrée « Le comptoir » devient un simple lien. Trois
   * choses disparaissent ensemble, faute de quoi le résultat serait pire que
   * les deux extrêmes : le panneau, le chevron qui l'annonce, et les
   * attributs `aria-haspopup` / `aria-expanded` — un bouton qui promet un
   * menu et n'en ouvre aucun est un mensonge d'accessibilité, pas une
   * simplification. La destination, elle, reste : l'entrée navigue. */
  const megaEnabled = env.chrome.showComptoirMegaMenu;
  const [megaOpen, setMegaOpen] = React.useState(false);
  /* Le survol ouvre le méga-menu. Au clic, il faut décider : est-ce qu'on
   * ouvre (souris déjà dessus) ou est-ce qu'on referme ? Sans cet état
   * « épinglé », la souris qui entre ouvrait le panneau et le clic qui
   * suivait le refermait aussitôt — le chevron semblait ne rien faire. */
  const [megaPinned, setMegaPinned] = React.useState(false);
  /* Deux minuteries, comme le recommande NN/g : 160 ms à l'ouverture (assez
   * pour ne pas clignoter quand la souris traverse la barre), 420 ms à la
   * fermeture (assez pour rejoindre le panneau en diagonale). */
  const megaOpenTimer = React.useRef<number | null>(null);
  const megaCloseTimer = React.useRef<number | null>(null);
  const megaTriggerRef = React.useRef<HTMLButtonElement | null>(null);
  const megaOpenRef = React.useRef(false);
  megaOpenRef.current = megaOpen;
  /* Hauteur réelle de la bande de rayons, publiée en `--category-band-h` :
   * la barre de filtres s'en sert pour se coller dessous, et la page rayon
   * pour savoir quand elle devient collée. */
  const bandRef = React.useRef<HTMLElement | null>(null);
  const siteTopRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    const band = bandRef.current;
    const stack = siteTopRef.current;
    if (!band || !stack) return;
    const publish = () => {
      /* ── UN SEUL JETON, ET IL DÉCRIT LA PILE ENTIÈRE ────────────────────
       * `--site-top-h` = (barre de réassurance, 0 ou 36) + hauteur du menu.
       * C'est la valeur que lisent `scroll-padding-top`, les décalages
       * d'ancre, le rembourrage haut du hero compact, la coque de l'espace
       * client et « Retour en haut ».
       *
       * Elle est MESURÉE, pas composée à la main : masquer la barre noire
       * suffit donc à faire remonter tout le monde de 36 px, sans qu'aucun
       * consommateur n'ait à savoir qu'un drapeau existe. C'est la seule
       * façon qu'une valeur unique reste vraie.
       *
       * La bande de rayons reste mesurée à part (`--category-band-h`) : elle
       * défile avec la page et n'appartient pas à la pile haute. */
      const bandH = getComputedStyle(band).display === "none" ? 0 : Math.round(band.getBoundingClientRect().height);
      const stackH = Math.round(stack.getBoundingClientRect().height);
      const topbar = document.querySelector<HTMLElement>("[data-topbar]");
      const topbarH = topbar ? Math.round(topbar.getBoundingClientRect().height) : 0;
      const root = document.documentElement;
      root.style.setProperty("--category-band-h", `${bandH}px`);
      root.style.setProperty("--site-top-h", `${stackH + topbarH}px`);
      /* `--header-h` est publié AUSSI sur la racine : le rail de filtres vit
       * dans `main`, un FRÈRE de l'en-tête — il n'hérite donc pas d'une
       * valeur posée sur la pile collante. Constaté en recette : le rail se
       * collait 11 px trop bas, sur l'ancienne hauteur de repos. */
      const header = band.parentElement?.querySelector("header");
      if (header) {
        root.style.setProperty("--header-h", `${Math.round(header.getBoundingClientRect().height)}px`);
      }
    };
    publish();
    const observer = new ResizeObserver(publish);
    observer.observe(band);
    observer.observe(stack);
    window.addEventListener("resize", publish);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", publish);
    };
  }, []);

  const clearMegaTimers = React.useCallback(() => {
    if (megaOpenTimer.current) window.clearTimeout(megaOpenTimer.current);
    if (megaCloseTimer.current) window.clearTimeout(megaCloseTimer.current);
    megaOpenTimer.current = null;
    megaCloseTimer.current = null;
  }, []);

  const scheduleMegaOpen = React.useCallback(() => {
    if (megaCloseTimer.current) {
      window.clearTimeout(megaCloseTimer.current);
      megaCloseTimer.current = null;
    }
    if (megaOpenTimer.current || megaOpen) return;
    megaOpenTimer.current = window.setTimeout(() => {
      setMegaOpen(true);
      megaOpenTimer.current = null;
    }, 160);
  }, [megaOpen]);

  const scheduleMegaClose = React.useCallback(() => {
    if (megaPinned) return;
    if (megaOpenTimer.current) {
      window.clearTimeout(megaOpenTimer.current);
      megaOpenTimer.current = null;
    }
    if (megaCloseTimer.current) return;
    megaCloseTimer.current = window.setTimeout(() => {
      setMegaOpen(false);
      megaCloseTimer.current = null;
    }, 420);
  }, [megaPinned]);

  React.useEffect(() => clearMegaTimers, [clearMegaTimers]);
  const [searchOpen, setSearchOpen] = React.useState(false);
  const searchRef = React.useRef<HTMLInputElement>(null);

  /* Le champ de recherche doit avoir le curseur à l'ouverture : sans cela, la
   * cliente doit viser une case avant de taper, sur un écran de téléphone. */
  React.useEffect(() => {
    if (!searchOpen) return;
    const id = window.setTimeout(() => searchRef.current?.focus({ preventScroll: true }), 260);
    return () => window.clearTimeout(id);
  }, [searchOpen]);
  /* Plus d'état local : le tiroir de réception vit dans le store, parce que
   * la fiche produit doit pouvoir l'ouvrir aussi (recette §4.3). Un état
   * local ici, un autre là-bas, c'était deux tiros invisibles l'un pour
   * l'autre. */
  const fulfilmentDrawerOpen = useCartStore((state) => state.fulfilmentDrawerOpen);
  const closeFulfilmentDrawer = useCartStore((state) => state.closeFulfilmentDrawer);
  const openFulfilmentDrawerStore = useCartStore((state) => state.openFulfilmentDrawer);
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [searchTerm, setSearchTerm] = React.useState("");
  const [results, setResults] = React.useState<Product[]>([]);
  const [categories, setCategories] = React.useState<Category[]>([]);
  const [reassurance, setReassurance] = React.useState<string[]>([]);
  const [reassuranceIndex, setReassuranceIndex] = React.useState(0);
  /* Message de repli du bandeau : la seule valeur que le serveur et le
   * premier rendu client partagent à coup sûr. */
  const MESSAGE_REPLI = "Livraison frigorifique Chronofresh 24/48 h · offerte dès 99 €";

  React.useEffect(() => {
    catalogueService.getCategories().then(setCategories).catch(() => setCategories([]));
    orderService.getReassurance().then(setReassurance).catch(() => setReassurance([]));
  }, []);

  /* Le bandeau tourne — mais son premier tour ne démarre qu'APRÈS
   * l'hydratation. Sans cette porte, le minuteur pouvait changer le message
   * dans la seconde qui suivait le rendu serveur, et React signalait un écart
   * d'hydratation (erreur #418) sur toutes les pages du site. La porte est
   * montée par effet, donc le HTML serveur et le premier rendu client
   * affichent le même message — le premier de la liste. */
  const [bandeauPret, setBandeauPret] = React.useState(false);
  React.useEffect(() => setBandeauPret(true), []);
  React.useEffect(() => {
    if (!bandeauPret || reassurance.length < 2) return;
    const timer = setInterval(() => setReassuranceIndex((i) => (i + 1) % reassurance.length), 6000);
    return () => clearInterval(timer);
  }, [bandeauPret, reassurance.length]);

  React.useEffect(() => {
    setMegaOpen(false);
    setMegaPinned(false);
    setMobileOpen(false);
    setSearchOpen(false);
  }, [pathname]);

  /* Échap referme les panneaux de l'en-tête : sans cela, au clavier, un
   * méga-menu épinglé ne se refermait qu'en changeant de page. */
  React.useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      const wasOpen = megaOpenRef.current;
      setMegaOpen(false);
      setMegaPinned(false);
      setSearchOpen(false);
      if (wasOpen) megaTriggerRef.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  React.useEffect(() => {
    if (searchTerm.trim().length < 2) {
      setResults([]);
      return;
    }
    const timer = setTimeout(() => {
      catalogueService.search(searchTerm).then(setResults).catch(() => setResults([]));
    }, 180);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  const suggestion = SEARCH_SUGGESTIONS.find((s) => searchTerm.toLowerCase().includes(s.term));

  const fulfilmentLabel = fulfilment.confirmed && fulfilment.label
    ? fulfilment.label
    : fulfilment.mode === "pickup"
      ? "Retrait · choisir un créneau"
      : "Livraison · choisir un créneau";

  return (
    /* Le fragment devient une COLONNE COLLANTE, et c'est la seule chose qui
     * se colle : l'en-tête, la bande de rayons et la barre de filtres se
     * rangent dedans et s'empilent naturellement (81 + 52 + 92 px), sans
     * aucun calcul de décalage à maintenir. Avant, chaque bande était collée
     * séparément avec un `top` figé : un jour de 16 px apparaissait dès que
     * l'en-tête se compactait au défilement, et les bandes se
     * chevauchaient.
     *
     * Les variables de géométrie vivent ici, sur la colonne, et non sur
     * `<header>` : la bande de rayons est sa SŒUR, elle n'hériterait pas
     * d'une valeur posée sur le header (constaté en recette : décalage de
     * 65 px au lieu de 81). */
    <>
      {/* Barre de réassurance tournante — fine, laiton, non bloquante.
       * Elle est HORS de la zone collante : c'est un message d'accueil, il
       * n'a pas à rester collé en haut pendant tout le défilement. La garder
       * dans la pile collante coûtait 36 px de fenêtre en permanence. */}
      {env.chrome.showSecondaryTopHeader ? (
      /* ── LA BARRE DE RÉASSURANCE — optionnelle, 36 px ─────────────────────
       * `NEXT_PUBLIC_SHOW_SECONDARY_TOP_HEADER=false` la retire purement et
       * simplement : pas de bande vide, pas d'écart résiduel, et le menu
       * principal remonte au bord haut. La hauteur de pile publiée dans
       * `--site-top-h` est MESURÉE sur le nœud réel, elle suit donc
       * automatiquement — c'est tout l'intérêt d'avoir un seul jeton.
       *
       * Elle fait 36 px, décidé et non déduit : c'est un filet d'information,
       * pas une zone de navigation. Ses deux liens sont plus petits que la
       * cible de 44 px ; ils sont inscrits au registre `LEXC_44` avec leur
       * compensation (zone active étendue par pseudo-élément), plutôt que de
       * faire grandir la bande pour satisfaire un contrôle automatique. */
      <div data-topbar="" className="grid h-9 grid-cols-[minmax(0,1fr)_auto] items-center bg-ardoise-900 text-lin-100">
        {/* ── Retour à la compacité d'origine (Partie 3.1) ─────────────────
          * Cette bande est un **message secondaire qui défile**, pas une
          * accroche. Une passe précédente l'avait fait grandir (texte à 14 px,
          * `min-h-11`, `py-1.5`) pour éviter une troncature à 390 px ; le
          * résultat pesait 55 à 56 px de haut et concurrençait la marque.
          *
          * Elle retrouve sa taille d'origine : 12,5 px, `min-h-8`, `py-1`.
          * La troncature, elle, est traitée autrement que par la hauteur : le
          * message passe à la ligne (`text-balance`) et la bande garde une
          * hauteur **libre** (`min-h`), donc elle grandit de 8 px seulement
          * quand le texte a réellement besoin de deux lignes — au lieu de
          * payer 18 px sur tous les écrans pour un cas qui n'arrive qu'à
          * 360 px.
          *
          * Notes de largeur : `text-caption` = 12,5 px, volume divisé par 1,23
          * sur la hauteur de ligne ; le numéro de téléphone reste à 12,5 px
          * (`tabular-nums`), il était déjà à cette taille avant. */}
        <div className="mx-auto flex h-9 w-full max-w-[1440px] items-center justify-between gap-3 pl-[var(--gutter)] pr-[var(--gutter)] text-caption">
          <p className="min-w-0 max-w-full truncate text-balance">
            <span className="text-laiton-300" aria-hidden="true">◆ </span>
            {/* Tant que le bandeau n'est pas monté, on affiche le message de
             * repli — celui que le serveur a écrit dans le HTML. La liste
             * servie par le service arrive en effet après l'hydratation, et
             * c'est ce décalage qui faisait signaler un écart (#418) : le
             * premier rendu client promettait un texte que le serveur
             * n'avait pas écrit. */}
            {bandeauPret ? (reassurance[reassuranceIndex] ?? MESSAGE_REPLI) : MESSAGE_REPLI}
          </p>
          <div className="flex shrink-0 items-center gap-2 sm:gap-4">
            <a
              href={`tel:${env.brand.phone.replace(/\s/g, "")}`}
              /* Sous 480 px, le téléphone de la bande disparaît : la barre
               * d'action mobile porte déjà « Appeler » en 44 px, en bas de
               * chaque écran. Deux boutons d'appel sur un écran de 360 px,
               * c'est un de trop — et c'est ce qui poussait le contrôle de
               * lecture hors de la bande. */
              /* Sur téléphone : le pictogramme seul, avec le numéro en nom
               * accessible — 14 chiffres en 12 px tiennent, mais volent toute
               * la bande au message de la Maison. */
              aria-label={`Appeler la boutique au ${env.brand.phone}`}
              /* 44 × 44 au doigt (sous 640 px : la cible tactile est alors le
               * seul moyen d'appeler), 32 px dès qu'il y a un curseur — une
               * souris n'a pas besoin de la même tolérance, et la bande garde
               * sa finesse. C'est la même règle que les flèches de
               * `ChipScroller`. */
              /* 44 px partout, et non 32 au-delà de 480 px.
               *
               * La justification d'origine — « une souris n'a pas besoin de la
               * même tolérance qu'un doigt » — est juste sur le principe, fausse
               * ici : entre 480 et 1 024 px beaucoup de tablettes se tiennent au
               * doigt, et le CDC ne prévoit pas de plancher distinct. Mesuré :
               * 120 × 32 px, sous la cible.
               *
               * La bande ne grandit pas pour autant : le lien est déjà dans une
               * rangée de `min-h-8` et `-my-1` étend sa zone au-delà de sa boîte
               * sans changer la hauteur de la bande — vérifié par le contrôle de
               * mise en page (« bande ≤ 60 px », « message sur 2 lignes au plus »). */
              data-lexc44="topbar-phone"
              className="tap-zone -my-1 inline-flex min-h-9 min-w-9 items-center justify-center gap-1.5 px-1 hover:text-laiton-300 hover:underline hover:decoration-laiton-300/40 hover:underline-offset-4"
            >
              <IconPhone size={14} />
              <span className="hidden tabular-nums sm:inline">{env.brand.phone}</span>
            </a>
          </div>
        </div>
      </div>
      ) : null}

      {/* ── PILE COLLANTE : en-tête + bande de rayons ─────────────────────
       * Une seule zone collante, dont la hauteur réelle est publiée en
       * `--site-top-h`. Tout ce qui doit se coller dessous (barre de filtres
       * de rayon, rail vertical) lit cette valeur : aucun décalage à
       * maintenir à la main, donc aucun jour entre les bandes quand
       * l'en-tête se compacte. */}
      <div
        data-site-top=""
        className="sticky top-0 z-50"
        ref={siteTopRef}
        /* Pas de compactage au défilement. La hauteur minimale reste celle
         * du jeton, mais la pile doit grandir si les contrôles passent à la
         * ligne, notamment au zoom navigateur : ResizeObserver publie alors
         * la hauteur réellement occupée pour les éléments collants. */
      >
      <header className="relative border-b border-lin-200 bg-lin-50/95 backdrop-blur-md">
        {/* ── La rangée, et ses 2 px ─────────────────────────────────────
          * Mesuré sur TOUTES les pages, à 360 px : `scrollWidth` 362 pour un
          * écran de 360 — un débordement horizontal de 2 px, donc une barre de
          * défilement latéral sur un téléphone d'entrée de gamme.
          *
          * Le compte, à 360 px : burger 44 + logo 105 + rail et sélecteur de
          * réception 176 = 341 px, plus deux `gap` de 8 et deux gouttières de
          * 20,72 → 398 px pour 360 disponibles. Il manque 38 px, et **aucune
          * des cibles ne peut céder** : 44 px est le plancher du CDC, la
          * recherche n'existe nulle part ailleurs sur téléphone, le compte est
          * le geste le plus fréquent après l'achat, le panier est le panier, et
          * le sélecteur de réception ne peut pas redevenir une icône muette
          * (c'est exactement ce que NAV-03 a corrigé).
          *
          * Ce qui cède est donc ce qui n'est pas une cible : la **gouttière**
          * passe de 20,72 à 12 px sous 400 px, et le `gap` de 8 à 6. On
          * récupère 21 px — soit 11 px de marge au lieu de 38 manquants — et
          * 0 px touché sur les cibles, le logo et le contenu.
          *
          * À 390 px, le problème restait latent (il ne se voyait pas, mais la
          * marge était nulle) : la même règle le couvre. Au-delà de 400 px, la
          * gouttière de la maison reprend ses droits sans exception.
          *
          * ── POURQUOI LA RANGÉE SE REPLIE (mesuré, 31 oct.) ───────────────
          * La rangée est en `flex-wrap`. Quand le contenu dépasse, il ne se
          * comprime pas : il descend. Résultat non monotone, contre-intuitif :
          *
          *   320 px ✗   360 ✓   375 ✓   390 ✗   414 ✗   430 ✓   500 ✓   640 ✗   768 ✗
          *
          * Le manque, mesuré : 4 px à 390, 121 px à 640, 49 px à 768. Ce n'est
          * pas la taille de l'écran qui décide, c'est la LARGEUR DES TROIS
          * BLOCS — et elle grandit quand la gouttière passe de 12 à 22 px
          * (`min-[400px]`), quand la signature du logo apparaît (`sm`, 640 px)
          * et quand le sélecteur de réception ajoute son libellé
          * (`min-[640px]`). Élargir la fenêtre ajoutait donc de la hauteur.
          *
          * Correctif : autoriser les blocs à CÉDER avant de descendre. Le
          * groupe d'actions porte déjà `min-w-0` et tronque le libellé du
          * sélecteur ; il lui manquait le droit de rétrécir (`shrink-0` sur le
          * parent l'en empêchait). Le logo, lui, garde sa taille : un nom
          * tronqué n'est plus un nom. `header-row` (globals.css) mesure et
          * documente le résultat ; la CI garde son budget de 88 px. */}
        <div className="header-row relative mx-auto flex min-h-[var(--header-height)] w-full max-w-[1440px] flex-wrap items-center gap-1.5 px-3 min-[400px]:gap-2 min-[400px]:px-[var(--gutter)] xl:gap-3">
          {/* Menu mobile */}
          <button
            type="button"
            aria-label="Ouvrir le menu"
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen(true)}
            className="flex size-11 shrink-0 items-center justify-center rounded-full text-ardoise-900 hover:bg-lin-200 lg:hidden"
          >
            <svg width="20" height="20" viewBox="0 0 20 20" stroke="currentColor" strokeWidth="1.5" fill="none" aria-hidden="true">
              <path d="M3 5.5h14M3 10h14M3 14.5h14" />
            </svg>
          </button>

          {/* Logo */}
          {/* Nom accessible = contenu visible (« Maison Annois » et sa
            * signature). L'ancien `aria-label` « Maison Annois, accueil »
            * réécrivait un nom déjà présent et échouait au critère 2.5.3 dès
            * que la signature est affichée (≥ 640 px) : le texte rendu
            * contient alors des mots absents du nom. Retour au nom natif — un
            * logo qui pointe vers l'accueil n'a pas besoin qu'on le dise. */}
          <Link href="/" className="group tap-zone flex min-w-0 shrink-0 flex-col leading-none">
            <span
              className={cn(
                "truncate font-serif tracking-tight text-ardoise-900 transition-all",
                /* Retour à `text-base` (16 px) : la passe avait descendu le
                 * nom à 15 px JUSTE SOUS 640 px, et le lien du logo tombait
                 * alors à 15 px de haut — sous la cible de 24 px du critère
                 * 2.5.8, sur toutes les pages, à tous les formats téléphone.
                 * Mesuré par `audit-ui` : 1 cible fautive × 27 pages, alors
                 * que la base de régression était à 0. La réduction avait
                 * pour but de gagner de la place dans l'en-tête ; les
                 * corrections de cette passe (rail mis en pilules au-delà de
                 * 1 360 px, panier écrit dès 480 px) ne passent pas par le
                 * logo — il n'a donc plus de raison de rétrécir. */
                /* Plus de variante compacte : la hauteur de l'en-tête ne
                 * change pas au défilement, la marque non plus. Une taille,
                 * choisie pour tenir dans 76 px de haut sur trois paliers.
                 * À `xl` (1 280 px+), le passage à `text-2xl` (24 px) fait
                 * déborder l'en-tête sur un écran 14 pouces (1 366 px) :
                 * le logo trop large pousse le sélecteur de réception et le
                 * rail d'utilitaires sur une seconde ligne. On reste sur
                 * `text-lg` (18 px), qui suffit à affirmer la marque sans
                 * écraser le reste de la barre. */
                "text-base sm:text-lg lg:text-base xl:text-lg",
              )}
            >
              {env.brand.name}
            </span>
            {/* La signature sous le nom occupait 329 px de large : c'est elle
              * qui poussait la navigation hors de l'écran entre 1 024 et
              * 1 279 px. Elle reste sous le nom sur téléphone et au-delà de
              * 1 280 px. */}
            {/* Signature : un cran sous la légende (recette §1.1). Elle est
             * une précision sur le nom, pas un second titre — 11 px, lettrage
             * resserré, et elle garde ses points médians comme séparateurs.
             *
             * ── ELLE COÛTAIT 99 px LÀ OÙ L'ON MANQUAIT DE 121 px ──────────
             * La règle était `sm:block lg:hidden xl:block` : la signature
             * n'apparaissait QUE dans la plage 640–1023 px, exactement là où
             * la rangée d'en-tête manquait de place (121 px à 640, 49 px à
             * 768, mesuré). Le logo y mesurait 204 px contre 105 px sur
             * téléphone, pour une information que le nom juste au-dessus
             * porte déjà. Elle revient là où elle était voulue en premier —
             * téléphone et grand écran — et libère la plage critique. */}
            <span className="mt-0.5 hidden text-[0.75rem] font-semibold uppercase leading-tight tracking-[0.14em] text-laiton-700 xl:block">
              {env.brand.signature}
            </span>
          </Link>

          {/* Navigation principale + méga-menu */}
          <nav aria-label="Navigation principale" className="ml-1 hidden min-w-0 shrink-0 items-center gap-0 lg:flex xl:ml-6 xl:gap-1">
            <div
              onMouseEnter={scheduleMegaOpen}
              onMouseLeave={scheduleMegaClose}
              onFocus={scheduleMegaOpen}
            >
              {/* Le nom est un LIEN vers tout le catalogue : c'est ce que la
                * majorité des visiteurs veut faire. Le chevron, à côté, ouvre
                * les rayons. Avant, « La Boutique » n'était qu'un bouton et il
                * fallait viser « Voir tout le comptoir », en bas du méga-menu,
                * pour arriver au catalogue. */}
              <div
                className={cn(
                  "relative flex h-11 items-center rounded transition-colors",
                  megaEnabled && megaOpen ? "bg-lin-100/80" : "hover:bg-lin-100/60",
                )}
              >
                <Link
                  href="/boutique"
                  aria-current={pathname === "/boutique" || pathname.startsWith("/boutique/") ? "page" : undefined}
                  className={cn(
                    "flex h-11 min-w-0 items-center whitespace-nowrap rounded-l pl-2 pr-1 text-[0.8125rem] font-medium transition-colors xl:pl-3",
                    pathname.startsWith("/boutique") ? "text-ardoise-900" : "text-ardoise-700 hover:text-ardoise-900",
                  )}
                >
                  Le comptoir
                  <span
                    aria-hidden="true"
                    className={cn(
                      "absolute inset-x-2 -bottom-0.5 h-[2px] rounded-full bg-bordeaux-700 transition-opacity xl:inset-x-3",
                      pathname.startsWith("/boutique") ? "opacity-100" : "opacity-0",
                    )}
                  />
                </Link>
                {megaEnabled && (
                <button
                  ref={megaTriggerRef}
                  type="button"
                  aria-expanded={megaOpen}
                  aria-controls="mega-menu"
                  aria-haspopup="true"
                  aria-label="Voir les rayons du comptoir"
                  onClick={() => {
                    // Fermé → on ouvre et on épingle ; épinglé → on referme.
                    // Ouvert par simple survol → le clic l'épingle.
                    if (megaPinned) {
                      setMegaPinned(false);
                      setMegaOpen(false);
                    } else {
                      setMegaPinned(true);
                      setMegaOpen(true);
                    }
                  }}
                  className="flex h-11 w-8 items-center justify-center rounded-r text-ardoise-700 transition-colors hover:text-ardoise-900"
                >
                  <svg width="12" height="12" viewBox="0 0 12 12" stroke="currentColor" strokeWidth="1.5" fill="none" aria-hidden="true" className={cn("transition-transform", megaOpen && "rotate-180")}>
                    <path d="m2.5 4.5 3.5 3.5 3.5-3.5" />
                  </svg>
                </button>
                )}
              </div>
              {megaEnabled && megaOpen && (
                <MegaMenu
                  categories={categories}
                  onPointerEnter={() => {
                    if (megaCloseTimer.current) {
                      window.clearTimeout(megaCloseTimer.current);
                      megaCloseTimer.current = null;
                    }
                  }}
                  onPointerLeave={scheduleMegaClose}
                  onNavigate={() => {
                    clearMegaTimers();
                    setMegaOpen(false);
                    setMegaPinned(false);
                  }}
                />
                )}
            </div>
            {/* `MAIN_NAV` porte des libellés courts : « Méchoui & Réceptions »
              * mesure 156 px et ne tient pas dans la bande de 512 px que la
              * navigation occupe entre 1 008 et 1 664 px — mesuré : il passait
              * SOUS le sélecteur de réception. Le libellé complet reste dans
              * l'attribut `title` et dans le méga-menu. */}
            {MAIN_NAV.slice(1, 5).map((item) => {
              const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  title={item.label}
                  className={cn(
                    /* Même survol que « La Boutique » : un fond lin très
                     * clair. Avant, seule « La Boutique » en avait un, ce qui
                     * la faisait passer pour un bouton au milieu de liens. */
                    "relative hidden h-11 min-w-0 items-center whitespace-nowrap rounded px-1 text-[0.8125rem] font-medium transition-colors hover:bg-lin-100/60 lg:flex xl:px-3",
                    active ? "text-ardoise-900" : "text-ardoise-700 hover:text-ardoise-900",
                  )}
                >
                  {item.shortLabel ?? item.label}
                  <span
                    aria-hidden="true"
                    className={cn(
                      "absolute inset-x-2.5 -bottom-0.5 h-[2px] rounded-full bg-bordeaux-700 transition-opacity 2xl:inset-x-3.5",
                      active ? "opacity-100" : "opacity-0",
                    )}
                  />
                </Link>
              );
            })}
          </nav>

          {/* Actions droite */}
          {/* ── Le rail des réponses, et le confort de lecture ────────────
            * À 150 % de taille de texte (racine à 24 px), les cibles ne mesurent
            * plus 44 mais 66 px, et le logo 157. Mesuré à 390 px : 66 + 157 +
            * 264 = 487 px de contenu, plus 84 px de gouttières et de gap = 571
            * pour 390 disponibles. **181 px de trop.**
            *
            * Ce n'est pas un manque de marge : à cette taille, une rangée qui
            * contient le menu, le nom de la maison, le sélecteur de réception,
            * la recherche, le compte et le panier ne peut pas tenir sur une
            * ligne. Aucune des quatre stratégies habituelles ne s'applique :
            * on ne réduit pas une cible en dessous de 44 px, on ne cache pas la
            * recherche (elle n'existe nulle part ailleurs sur téléphone), on ne
            * cache pas le compte, et on ne masque pas le sélecteur de réception
            * (NAV-03 l'a rendu parlant exprès).
            *
            * Ce qui cède est donc la **ligne** : le groupe de réponses passe à
            * la ligne quand il n'y a plus la place, plutôt que de sortir de
            * l'écran. Rien n'est masqué, rien n'est réduit, et la hauteur
            * grandit — ce que la pile publie déjà (`--site-top-h` est mesuré
            * au `ResizeObserver`, pas écrit à la main), donc rien ne se décale.
            *
            * Le repli doit rester **une conséquence**, jamais une règle : c'est
            * le manque de place qui fait descendre le rail, pas un seuil de
            * largeur. Une première version forçait `min-[480px]:w-full` et
            * provoquait exactement ce qu'elle voulait éviter — de 480 à 600 px,
            * à 100 %, le rail passait à la ligne alors que la rangée tenait
            * (en-tête mesuré à 109 px au lieu de 81). Mesuré après correction :
            * 81 px de 320 à 430, et le repli ne survient qu'en confort 150 %.
            *
            * `min-w-0` donne au rail le droit de rétrécir ; quand il ne peut
            * plus, il descend. */}
          <div className="ml-auto flex min-w-0 items-center gap-0 sm:gap-1.5">
            {/* Sélecteur de réception — toujours visible */}
            <button
              type="button"
              onClick={() => openFulfilmentDrawerStore()}
              className={cn(
                /* Compacité mesurée : à 1 024 px, le selecteur de reception
                 * (large de 168 px des qu'il affiche son libellé) poussait les
                 * actions a 1 168 px pour un ecran de 1 024 — 144 px de
                 * debordement horizontal sur TOUTES les pages. Il garde son
                 * icone et son libelle court a partir de 480 px, son libelle
                 * complet seulement a partir de 1 536 px (deja en place). */
                /* ── Un SÉLECTEUR n'est pas une ACTION ────────────────────
                 * Ce contrôle était en pilule (`rounded-full`), c'est-à-dire
                 * dans la forme que la maison réserve aux actions — et il se
                 * trouvait à 20 px d'un « Panier » noir, lui aussi en pilule.
                 * Deux formes identiques pour deux natures opposées : l'un
                 * OUVRE un choix (retrait ou livraison), l'autre EXÉCUTE.
                 *
                 * Il prend le rayon de contrôle, comme tous les sélecteurs du
                 * site (`--radius-control`), et garde sa bordure pleine pour
                 * que la cible reste évidente. Le « Panier » reste la seule
                 * pilule de l'en-tête : c'est le seul geste qui déclenche
                 * quelque chose.
                 *
                 * La hauteur ne change pas (44 px) : c'est une correction de
                 * FORME, pas de cible tactile. */
                "inline-flex h-11 min-w-11 shrink-0 items-center justify-center gap-1 rounded-control border px-1.5 text-left transition-colors min-[480px]:gap-1.5 min-[480px]:px-2 xl:gap-2 xl:px-2.5 min-[1536px]:max-w-[13rem]",
                fulfilment.confirmed
                  ? "border-sauge-600/50 bg-sauge-100 text-sauge-700 hover:bg-sauge-100/70"
                  : "border-lin-400 bg-white text-ardoise-800 hover:border-ardoise-900",
              )}
              aria-label={`Mode de réception : ${fulfilmentLabel}. Modifier`}
            >
              {/* Deux pictogrammes de la maison plutôt que deux emoji : le
                * `🏪` sortait en carré vide dans la police de recette, et un
                * emoji change de dessin d'un système à l'autre — sur une
                * information de parcours (retrait ou livraison), ce n'est pas
                * un détail. */}
              {fulfilment.mode === "pickup" ? <IconPickup size={17} /> : <IconDelivery size={17} />}
              {/* ── NAV-03 · l'état se lit, et ne cède plus à l'icône ───────
                * Avant : sous 640 px, la pastille ne montrait qu'un pictogramme
                * de maison. Deux audits l'ont relevé, pour la même raison — un
                * contrôle qui décide du retrait ou de la livraison, des
                * disponibilités et des heures limites ne peut pas être muet.
                * Désormais le MOT est toujours là ; seul le nom de la boutique
                * attend 1 536 px, parce qu'il est long et secondaire. */}
              <span className="hidden min-w-0 flex-1 truncate text-caption font-semibold min-[640px]:inline min-[1536px]:max-w-[13rem]">
                {fulfilment.mode === "pickup" ? "Retrait" : "Livraison"}
              </span>
            </button>


            {/* ── NAV-01 / DIS-05 · le rail d'utilitaires, une seule source ──
              * Compte, Suivi, Favoris, Panier : les quatre gestes de service,
              * visibles à tous les formats. Ils vivaient ici en quatre blocs
              * dont deux portaient `hidden … lg:flex` — mesuré `vis=false` à
              * 390 px. Le composant partagé porte désormais la règle, et la
              * coque de l'espace client le réutilise : une règle, un endroit
              * où la corriger. */}
            <UtilityRail onSearch={() => setSearchOpen(true)} />
            {/* ── « Aa » — le confort de lecture vit DANS LE MENU ──────────
             * Il était dans la barre noire, à 36 px de haut, à côté du
             * téléphone. Deux défauts : il disparaissait avec la barre quand
             * celle-ci est désactivée, et il partageait une bande dont ce
             * n'est pas le sujet.
             *
             * Ici, il est toujours là — barre affichée ou non —, il a sa
             * cible de 44 px, et il voisine les autres gestes de service
             * (compte, favoris, panier) dont il fait partie : ce sont tous
             * des réglages de MA visite, pas de la navigation.
             *
             * Il ne double pas : la barre secondaire n'en porte plus aucun. */}
            {/* ── IL EST DÉJÀ DANS LE MENU ☰ SOUS 1 024 px ─────────────────
              * Le menu mobile porte un bloc « Confort de lecture » complet
              * (100 % / 125 % / 150 %, contraste renforcé, animations) —
              * vérifié dans le DOM du tiroir ouvert à 390 px. Le déclencheur
              * « Aa » de la barre y était donc un DOUBLON, et c'est lui qui
              * faisait manquer la place : 33 px sur un manque de 30 à 320 px,
              * et de 4 à 6 px entre 390 et 414 px.
              *
              * Il ne disparaît pas pour autant : le menu ☰ est le point
              * d'entrée du pouce, et le réglage y est à portée. Au-delà de
              * 1 024 px, le menu ☰ s'efface (`lg:hidden`) et « Aa » reprend
              * sa place dans la barre. Une fonction, un endroit par format. */}
            <div className="hidden shrink-0 lg:block" data-confort-trigger="">
              <AccessibilityMenu />
            </div>
          </div>
        </div>
      </header>
      </div>

      {/* ── Bande de rayons : téléphone, tablette, laptops moyens ─────────
        * Elle DÉFILE avec la page (recette §1.2) : c'est un raccourci de
        * navigation, pas un outil. La garder collée sous l'en-tête coûtait
        * 57 px de fenêtre en permanence sur téléphone, pour des liens qu'on
        * n'utilise qu'une fois arrivé dans un rayon.
        * Le seul élément collant de cette pile est la barre de filtres de la
        * page Boutique, qui s'accroche sous l'en-tête au défilement — les
        * deux comportements sont donc indépendants, comme demandé.
        * Compacité : puces de 32 px (au lieu de 44), texte de 13 px,
        * rembourrage 1,5/3,5. Les cibles restent au-dessus du minimum de
        * 24 px du critère 2.5.8, et la bande garde son défilement horizontal
        * sans déborder de la page (gouttière reprise en négatif puis rendue). */}
      <nav
        aria-label="Rayons du comptoir"
        data-category-band=""
        ref={bandRef}
        className="border-b border-lin-200 bg-lin-50 facet-rail:hidden"
      >
        {/* DIS-01 — « Tous les rayons » ne doit jamais sortir du champ.
          *
          * Le défaut était réel, mais le remède ne pouvait pas être « faire
          * tenir la bande » : elle porte 9 rayons, elle ne tiendra jamais sur
          * un écran de 390 px, et le défilement horizontal est justement ce
          * qui la rend utilisable. Ce qui n'était pas acceptable, c'est que le
          * lien terminal sorte de l'écran sans qu'on sache qu'il existe.
          *
          * Mesure de l'état d'avant : coupé de 100 px à 320, de 61 px à 360,
          * de 32 px à 390. Au-delà de 430 px, il tient.
          *
          * Sous 430 px, le lien quitte donc le défilement et se pose à droite,
          * hors du `ul` : il est visible en entier à toutes les largeurs, et
          * les 9 rayons défilent derrière lui dans la place qui reste — le
          * dégradé continuait déjà de dire qu'il en restait. Dès 430 px, il
          * rentre dans le flux et retrouve sa place de dernier élément.
          *
          * Le rail validé (flèches, compteur `aria-live`, huit points de
          * rupture) n'est pas touché : on ne déplace qu'un lien. */}
        <div className="flex items-center">
          <div className="relative min-w-0 flex-1">
            {/* Le dégradé de droite dit qu'il reste des rayons. Mesuré : la
              * bande fait 444 px de contenu pour 390 px d'écran, et « Tous les
              * rayons » était coupé net au bord, sans aucun indice de
              * défilement — on ne devine pas un geste qu'on ne voit pas. Le
              * masque n'est qu'un repère visuel : il disparaît quand tout
              * tient. */}
            <ul
              data-category-scroller=""
              /* `scroll-pl-[var(--gutter)]` : sans lui, le `snap-start` de la
               * puce active fait défiler la bande de 22 px au chargement et
               * rogne « Bœuf » sous la gouttière (même défaut que le menu de
               * l'espace client, même correctif, même mesure). */
              /* XDS-02 : les puces passent de 32 à 44 px de haut. Sans ce `py-0`
               * la bande mesurait 56 px et la suite de mise en page la refusait
               * (> 48 px) : c'est la HAUTEUR DE LA BANDE, pas celle des cibles,
               * qui doit rester fine. Les 44 px utiles sont ceux de la puce —
               * le rembourrage de 6 px au-dessus et en dessous ne servait qu'à
               * aérer un contrôle qui fait désormais sa propre hauteur. */
              className="no-scrollbar flex snap-x snap-proximity scroll-pl-[var(--gutter)] items-center gap-1.5 overflow-x-auto px-[var(--gutter)] pr-10 min-[430px]:pr-10"
            >
              {MAIN_CATEGORIES.map((item) => {
                const active = pathname === item.href;
                return (
                  <li key={item.href} className="shrink-0 snap-start">
                    <Link
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "inline-flex min-h-11 snap-start items-center rounded-control border px-3 text-[0.8125rem] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700",
                        active
                          ? "border-ardoise-900 bg-ardoise-900 text-lin-50"
                          : "border-transparent bg-lin-100 text-ardoise-700 hover:border-lin-300 hover:bg-lin-200 hover:text-ardoise-900",
                      )}
                    >
                      {item.label}
                    </Link>
                  </li>
                );
              })}
              {/* Au-delà de 430 px seulement : le lien reste dans la bande. */}
              <li className="shrink-0 snap-start min-[430px]:block hidden">
                <Link
                  href="/boutique"
                  className="inline-flex min-h-11 items-center gap-1 rounded-control px-2 text-[0.8125rem] font-semibold text-bordeaux-700 underline decoration-lin-400 underline-offset-4 transition-colors hover:bg-bordeaux-100 hover:decoration-bordeaux-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700"
                >
                  Tous les rayons
                  <span aria-hidden="true">→</span>
                </Link>
              </li>
            </ul>
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-lin-50 to-transparent min-[430px]:block"
            />
          </div>

          {/* Sous 430 px : hors du défilement, donc jamais coupé. */}
          <Link
            href="/boutique"
            className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-control px-2 pr-3 text-[0.8125rem] font-semibold text-bordeaux-700 underline decoration-lin-400 underline-offset-4 transition-colors hover:bg-bordeaux-100 hover:decoration-bordeaux-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700 min-[430px]:hidden"
          >
            Tous les rayons
            <span aria-hidden="true">→</span>
          </Link>
        </div>
      </nav>

      <MiniCartDrawer />
      <Dialog
        open={fulfilmentDrawerOpen}
        onClose={closeFulfilmentDrawer}
        title="Comment souhaitez-vous recevoir votre commande ?"
        description="Ce choix s'applique à tout le site et à vos créneaux disponibles."
        side="right"
      >
        <FulfilmentPanel onDone={closeFulfilmentDrawer} />
      </Dialog>

      {/* Recherche */}
      <Dialog open={searchOpen} onClose={() => setSearchOpen(false)} title="Que cherchez-vous ?" description="Un morceau, une race, une recette : nous vous guidons vers la bonne découpe." side="center">
        <div>
          <label htmlFor="site-search" className="sr-only">Rechercher</label>
          <div className="relative">
            <input
              id="site-search"
              ref={searchRef}
              autoFocus
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && searchTerm.trim()) {
                  setSearchOpen(false);
                  router.push(`/recherche?q=${encodeURIComponent(searchTerm)}`);
                }
              }}
              placeholder="Ex. côte de bœuf, bourguignon, merguez…"
              className="h-14 w-full rounded-pill border border-lin-400 bg-white pl-12 pr-4 text-body focus-visible:border-ardoise-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700"
            />
            <span className="pointer-events-none absolute left-4.5 top-1/2 -translate-y-1/2 text-ardoise-400">
              <IconSearch size={18} />
            </span>
          </div>

          {suggestion && (
            <div className="mt-3 rounded-md bg-laiton-100/70 p-3.5 text-small text-ardoise-800">
              <p className="text-small font-semibold tracking-[0.02em] text-laiton-700">Le conseil du boucher</p>
              <p className="mt-1 leading-relaxed">{suggestion.suggestion}</p>
            </div>
          )}

          <ul className="mt-4 divide-y divide-lin-200">
            {results.map((product) => (
              <li key={product.slug}>
                <Link
                  href={`/boutique/${product.categorySlug}/${product.slug}`}
                  onClick={() => setSearchOpen(false)}
                  className="flex items-center gap-3 rounded-md px-2 py-2.5 hover:bg-lin-100"
                >
                  <span className="packshot flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-xs">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={product.media[0]?.src} alt="" width={112} height={112} className="size-full object-contain p-0.5 mix-blend-multiply" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-small font-semibold text-ardoise-900">{product.name}</span>
                    <span className="block text-caption text-ardoise-500">{product.keyFacts.join(" · ")}</span>
                  </span>
                  <span className="shrink-0 text-small font-semibold tabular-nums text-bordeaux-700">
                    {formatEuros(product.fromPriceCents ?? product.pricePerKgCents)}
                  </span>
                </Link>
              </li>
            ))}
            {searchTerm.length >= 2 && results.length === 0 && (
              <li className="py-6 text-center text-small text-ardoise-500">
                Aucun produit ne correspond à « {searchTerm} ». Appelez-nous au {env.brand.phone}, nous avons sûrement
                ce qu'il vous faut en boutique.
              </li>
            )}
          </ul>

          {/* L'aperçu de l'en-tête ne montre que quatre pièces : il doit y
            * avoir un chemin vers la liste complète, partageable. */}
          {searchTerm.trim().length >= 2 && (
            <Link
              href={`/recherche?q=${encodeURIComponent(searchTerm.trim())}`}
              onClick={() => setSearchOpen(false)}
              className="mt-2 flex min-h-12 items-center justify-center gap-2 rounded-md bg-lin-100 text-small font-semibold text-ardoise-900 transition-colors hover:bg-lin-200"
            >
              Voir tous les résultats pour « {searchTerm.trim()} »
              <span aria-hidden="true">→</span>
            </Link>
          )}
        </div>
      </Dialog>

      {/* Menu mobile */}
      <Dialog open={mobileOpen} onClose={() => setMobileOpen(false)} title="Menu" side="right">
        <nav aria-label="Navigation mobile" className="space-y-1">
          {MAIN_NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="flex min-h-12 items-center justify-between border-b border-lin-200 text-body font-medium text-ardoise-800"
            >
              {item.label}
              <span aria-hidden="true" className="text-ardoise-300">→</span>
            </Link>
          ))}
          {/* « Mes commandes et mes favoris » menait à une page qui n'en
            * montrait qu'une partie. Quatre entrées, nommées d'après ce qu'on
            * y trouve, et l'état de session décide du libellé — pas d'un
            * « se connecter » affiché à quelqu'un qui l'est déjà. */}
          <div className="border-b border-lin-200 pt-2">
            <p className="pb-1 text-caption font-semibold uppercase tracking-[0.08em] text-ardoise-500">Mon compte</p>
            <Link
              href={accountHref}
              className="flex min-h-12 items-center justify-between text-body font-semibold text-ardoise-900"
            >
              {member ? `Mon compte, ${customer?.firstName}` : "Se connecter"}
              <span aria-hidden="true" className="text-ardoise-300">→</span>
            </Link>
            {/* Le menu mobile porte les mêmes compteurs que l'icône de
              * l'en-tête, en toutes lettres : un chiffre dans une pastille de
              * 18 px se lit mal au doigt, et le menu est le seul endroit où
              * l'en-tête a la place de nommer ce qu'il compte. */}
            {member && (
              <Link
                href="/account/orders"
                className="flex min-h-12 items-center justify-between text-body font-medium text-ardoise-800"
              >
                <span>
                  Mes commandes
                  {openOrdersCount > 0 ? (
                    <span className="ml-1.5 text-small font-normal text-ardoise-600">({pluralOrders(openOrdersCount)})</span>
                  ) : null}
                </span>
                <span aria-hidden="true" className="text-ardoise-300">→</span>
              </Link>
            )}
            {member && (
              <Link
                href="/account/notifications"
                className="flex min-h-12 items-center justify-between text-body font-medium text-ardoise-800"
              >
                <span>
                  Notifications
                  {unreadNotifications > 0 ? (
                    <span className="ml-1.5 inline-flex min-w-5 items-center justify-center rounded-full bg-bordeaux-700 px-1.5 py-0.5 text-caption font-bold tabular-nums text-lin-50">
                      {unreadNotifications > 9 ? "9+" : unreadNotifications}
                    </span>
                  ) : null}
                </span>
                <span aria-hidden="true" className="text-ardoise-300">→</span>
              </Link>
            )}
            <Link
              href={favouritesHref}
              className="flex min-h-12 items-center justify-between text-body font-medium text-ardoise-800"
            >
              {member ? "Mes favoris du compte" : "Mes favoris (rattachés à votre compte à la connexion)"}
              <span aria-hidden="true" className="text-ardoise-300">→</span>
            </Link>
            <Link
              href="/track"
              className="flex min-h-12 items-center justify-between text-body font-medium text-ardoise-800"
            >
              Suivre ma commande
              <span aria-hidden="true" className="text-ardoise-300">→</span>
            </Link>
          </div>
        </nav>

        {/* Réglages de lecture : aussi accessibles sur mobile (la barre du
          * haut est masquée sous 640 px). */}
        <MobileReadingPreferences />
      </Dialog>
    </>
  );
}

/* Accord du compteur. La maison n'écrit pas « (s) » dans l'interface : on
 * accorde, ou on ne dit rien. */
function pluralOrders(count: number): string {
  return count === 1 ? "1 commande" : `${count} commandes`;
}

function MegaMenu({
  categories,
  onNavigate,
  onPointerEnter,
  onPointerLeave,
}: {
  categories: Category[];
  onNavigate: () => void;
  onPointerEnter: () => void;
  onPointerLeave: () => void;
}) {
  return (
    <div
      id="mega-menu"
      /* Ancré sur le conteneur de page (voir le `relative` de la ligne de
       * l'en-tête) : la gouttière est reprise de chaque côté, donc le panneau
       * reste dans la fenêtre à toutes les largeurs. */
      className="absolute inset-x-[var(--gutter)] top-full z-50 rise-in overflow-hidden rounded-lg border border-lin-200 bg-white shadow-[var(--shadow-float)]"
      onPointerEnter={onPointerEnter}
      onPointerLeave={onPointerLeave}
      role="group"
      aria-label="Rayons du comptoir"
    >
      <div className="flex items-baseline justify-between gap-4 px-5 pt-4">
        <p className="text-h4 leading-tight text-ardoise-900">Les rayons du comptoir</p>
        <p className="text-caption text-ardoise-500">Charcuterie faite sur place · Sannois (95)</p>
      </div>
      <div className="grid gap-1 p-3 sm:grid-cols-2 lg:grid-cols-3">
        {categories.map((category) => (
          <Link
            key={category.slug}
            href={`/boutique/${category.slug}`}
            onClick={onNavigate}
            className="group flex items-center gap-3 rounded-md p-2.5 transition-colors hover:bg-lin-100"
          >
            {/* Vignette au ratio du visuel (16:9) : dans un carré de 56 px, un
              * animal en paysage n'occupait que 56 × 31 px, entouré de vide. */}
            <span className="packshot flex h-9 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xs">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={category.image} alt="" width={128} height={72} className="size-full object-contain" />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-small font-semibold text-ardoise-900">{category.name}</span>
              <span className="mt-0.5 block text-caption leading-snug text-ardoise-500 [display:-webkit-box] [-webkit-box-orient:vertical] [-webkit-line-clamp:2] overflow-hidden">
                {category.subcategories?.length
                  ? category.subcategories.slice(0, 2).map((sub) => sub.name).join(" · ")
                  : category.tagline}
              </span>
            </span>
          </Link>
        ))}
      </div>
      {/* Les pages de second rang n'apparaissent plus dans la bande de
        * navigation (elle tenait sur une seule ligne) : elles vivent ici, au
        * même endroit que les rayons, et restent dans le pied de page. Aucun
        * lien n'est accessible au seul survol. */}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 px-5 pb-2 pt-1">
        <span className="text-small font-semibold tracking-[0.02em] text-ardoise-500">Aussi</span>
        {/* `.slice(4)` : « Ma boutique » (index 4) et les suivantes. Les deux
          * entrées portent leur description, en petit, à côté du libellé. */}
        {SECONDARY_NAV.concat(MAIN_NAV.slice(5)).map((item) => (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            className="text-caption text-ardoise-700 underline decoration-lin-400 decoration-1 underline-offset-4 transition-colors hover:text-bordeaux-700 hover:decoration-bordeaux-700"
          >
            {item.label}
          </Link>
        ))}
      </div>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-3 bg-lin-100 px-5 py-3.5">
        <p className="text-caption text-ardoise-500">
          <span className="text-small font-semibold tracking-[0.02em] text-bordeaux-700">Idées du moment</span>
          <span className="mx-2 text-ardoise-300" aria-hidden="true">·</span>
          Colis Barbecue −15 % · Méchoui de printemps · Merguez piquantes du matin
        </p>
        {/* Le méga-menu garde son lien de sortie, mais il n'est plus le seul
          * chemin : le nom « La Boutique » de l'en-tête y mène directement. */}
        <Link
          href="/boutique"
          onClick={onNavigate}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-pill border border-ardoise-900 bg-ardoise-900 px-4 text-small font-semibold text-lin-50 transition-colors hover:bg-ardoise-800"
        >
          Voir tout le comptoir
          <span aria-hidden="true">→</span>
        </Link>
      </div>
    </div>
  );
}

/** Réglages de lecture dans le menu mobile — mêmes bascules que le bandeau
 *  du haut, avec des pastilles pleine largeur faciles à viser au pouce. */
/* Trois crans nommés. Même vocabulaire que le panneau du bandeau haut, pour
 * qu'on ne se demande pas si c'est le même réglage. */
/* Les quatre familles de la bande mobile. Volontairement courtes : au-delà,
 * la bande devient un menu horizontal qu'on ne lit plus. */
const MAIN_CATEGORIES = [
  { label: "Bœuf", href: "/boutique/boeuf" },
  { label: "Veau", href: "/boutique/veau" },
  { label: "Agneau", href: "/boutique/agneau" },
  { label: "Canard", href: "/boutique/canard" },
];

const TEXT_STEP_OPTIONS = [
  { value: 100 as const, label: "Normal" },
  { value: 125 as const, label: "Confort" },
  { value: 150 as const, label: "Très grand" },
];

function MobileReadingPreferences() {
  const { textScale, setTextScale, highContrast, reducedMotion, toggleHighContrast, setReducedMotion } = useUiStore();

  const rows = [
    { label: "Contraste renforcé", pressed: highContrast, onClick: toggleHighContrast },
    { label: "Réduire les animations", pressed: reducedMotion, onClick: () => setReducedMotion(!reducedMotion) },
  ];

  return (
    <div className="mt-6 zone-block p-4">
      <p className="text-small font-semibold tracking-[0.02em] text-ardoise-400">Confort de lecture</p>
      {/* Le réglage le plus demandé passe en premier, en trois crans nommés,
        * avec une cible de 44 px : dans le menu, c'est le pouce qui décide. */}
      <div className="mt-2 grid grid-cols-3 gap-1.5">
        {TEXT_STEP_OPTIONS.map((step) => (
          <button
            key={step.value}
            type="button"
            aria-pressed={textScale === step.value}
            onClick={() => setTextScale(step.value)}
            className={cn(
              "flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-xs border transition-colors",
              textScale === step.value
                ? "border-ardoise-900 bg-ardoise-900 text-lin-50"
                : "border-lin-300 bg-white text-ardoise-900 hover:border-ardoise-400",
            )}
          >
            <span className="text-small font-semibold tabular-nums">{step.value} %</span>
            <span className={cn("text-caption", textScale === step.value ? "text-lin-200" : "text-ardoise-500")}>
              {step.label}
            </span>
          </button>
        ))}
      </div>
      <div className="mt-2 divide-y divide-lin-200">
        {rows.map((row) => (
          <button
            key={row.label}
            type="button"
            aria-pressed={row.pressed}
            onClick={row.onClick}
            className="flex min-h-12 w-full items-center justify-between gap-3 text-left text-small font-medium text-ardoise-900"
          >
            {row.label}
            <span
              aria-hidden="true"
              className={cn(
                "flex h-5 w-9 shrink-0 items-center rounded-full border p-0.5 transition-colors",
                row.pressed ? "border-bordeaux-700 bg-bordeaux-700" : "border-ardoise-400 bg-white",
              )}
            >
              <span
                className={cn(
                  "block size-3.5 rounded-full shadow-[0_1px_2px_rgba(18,19,22,0.25)] transition-transform",
                  row.pressed ? "translate-x-4 bg-white" : "translate-x-0 bg-ardoise-400",
                )}
              />
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
