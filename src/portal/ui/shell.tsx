/**
 * Coque du portail client.
 * ────────────────────────────────────────────────────────────────────────────
 * Trois choses et rien de plus : qui est connecté, où l'on peut aller, et par où
 * sortir. La navigation a **deux formes, une seule source** :
 *
 *   · sur téléphone, **un bouton « Menu » et un tiroir**, jamais un panneau
 *     déployé dans le flux. Mesure du 31/10/2026 : sur `/account` et
 *     `/account/payments`, le dépliant s'ouvrait par défaut — parce que la page
 *     courante y vit — et la navigation occupait **851 px d'un écran de 844**.
 *     Le titre de la page commençait à 1 433 px, soit deux écrans de défilement
 *     avant le premier mot utile (« Votre maison, Marie »). La barre latérale
 *     est un outil, pas le contenu : elle ne mange pas la première page ;
 *   · sur grand écran, la même liste, en colonne, **groupée avec des titres de
 *     section** : dix-huit entrées à plat se lisent comme un inventaire.
 *
 * Le tiroir est un `Dialog` partagé : piège de focus, fermeture par Échap,
 * restitution du focus à l'ouverture — la même mécanique que le panier et le
 * menu du site, éprouvée par les suites d'accessibilité.
 *
 * Détails qui comptent :
 *   · ce composant **n'est pas un `<main>`** — la région principale appartient à
 *     la coque du site. Deux `<main>` imbriqués cassaient la navigation par
 *     repères (WCAG 2.4.1) ;
 *   · l'entrée courante porte `aria-current="page"` et un filet bordeaux à
 *     gauche, pas seulement une inversion de couleurs ;
 *   · les compteurs viennent du serveur (`counts`) — un chiffre affiché ici est
 *     toujours celui d'un service, jamais un état local.
 */

"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { PortalCustomer } from "@/portal/data/store";
import { signOutAction } from "@/portal/actions/auth";
import { env } from "@/core/config/env";
import { NavCount, PortalNav } from "./portal-nav";
import { activeHref, ALL_ITEMS, type NavItem } from "./nav-model";
import { Badge } from "@/shared/ui/badge";
import { Dialog } from "@/shared/ui/dialog";
import { cx } from "./kit";


export function PortalShell({
  customer,
  counts = {},
  children,
}: {
  customer: PortalCustomer;
  /** Compteurs par destination, calculés côté serveur. */
  counts?: Record<string, number>;
  children: React.ReactNode;
}) {
  const pathname = usePathname() ?? "/account";
  const active = activeHref(pathname);
  const currentLabel = ALL_ITEMS.find((item) => item.href === active)?.label ?? "Mon espace";

  /* Le tiroir de navigation : fermé au chargement, fermé à chaque navigation.
   * L'état vit ici et non dans `PortalNav` parce que le bouton qui l'ouvre est
   * dans le flux, au-dessus du contenu, alors que le plan est dans le tiroir. */
  const [navOpen, setNavOpen] = React.useState(false);
  React.useEffect(() => {
    setNavOpen(false);
  }, [pathname]);

  /* ── Distinguer le cliquable du titre (Partie 4.2) ────────────────────
   * Constat mesuré sur la sidebar existante : les deux niveaux se
   * ressemblaient. Un titre de section (« Vos commandes ») et un lien
   * (« Commandes ») pesaient pareil — 14 px, mêmes couleurs, à deux pixels
   * près — et le titre était même le plus sombre des deux, donc celui qui
   * attirait l'œil. Rien ne disait ce qu'on pouvait cliquer.
   *
   * Trois signaux, désormais disjoints :
   *
   *   TITRES DE SECTION — petites capitales espacées, laiton foncé (même
   *   famille que l'overline d'accueil), 11,5 px, avec un filet au-dessus :
   *   ils étiquettent, ils ne se cliquent pas. Ils sont hors de tout `<ul>`
   *   de liens et n'ont ni cible tactile ni survol.
   *
   *   LIENS — 14 px, interlettrage neutre, ardoise-800, toujours soulignés
   *   d'un filet transparent à gauche (la gouttière de l'état actif, vide
   *   quand on n'est pas dessus) : la structure se voit même au repos.
   *
   *   LIEN ACTIF — fond teinté + filet bordeaux plein + semibold, comme avant.
   *
   * Le survol ajoute une flèche de fin de ligne (`→`) qui ne s'affiche jamais
   * sur l'élément actif : « où aller » plutôt que « où je suis ».
   *
   * Vérifié plus bas : contraste des titres 6,7:1 (laiton-700 sur lin-50), des
   * liens 13,1:1 (ardoise-800) — les deux au-delà de 4,5:1 à cette taille.
   */
  const linkClass = (isActive: boolean) =>
    cx(
      "flex min-h-11 items-center justify-between gap-2 rounded-md border-l-2 px-3 py-2 text-small no-underline transition-colors",
      isActive
        ? "border-l-bordeaux-700 bg-lin-100 font-semibold text-ardoise-900"
        /* Filet de gouttière TRANSPARENT au repos, et non `lin-200` : un filet
         * visible dessinait un liseré sur les dix-neuf liens à la fois, ce qui
         * faisait une colonne de cadres — l'inverse du but. La structure se lit
         * par l'alignement et les titres de section, pas par dix traits. */
        : "border-l-transparent text-ardoise-800 hover:border-l-laiton-500 hover:bg-lin-100 hover:text-ardoise-900",
    );

  const groupLabelClass =
    "flex items-center gap-2 border-t border-lin-200 px-3 pb-2 pt-3 text-[0.78125rem] font-semibold uppercase tracking-[0.055em] text-laiton-700";

  const renderLink = (item: NavItem, onNavigate?: () => void) => {
    const isActive = item.href === active;
    const count = counts[item.href];
    return (
      <Link
        href={item.href}
        aria-current={isActive ? "page" : undefined}
        onClick={onNavigate}
        className={linkClass(isActive)}
      >
        <span className="min-w-0">
          {item.label}
          {item.gloss ? (
            <span className="block text-caption font-normal leading-snug text-ardoise-500">{item.gloss}</span>
          ) : null}
        </span>
        {typeof count === "number" && count > 0 ? (
          <NavCount count={count} countLabel={item.countLabel} className="text-ardoise-700" />
        ) : null}
      </Link>
    );
  };

  /* Partie 4.5 — l'ouverture de l'espace client était réglée sur
   * `--section-y`, le rythme des **bandes éditoriales** de la vitrine :
   * `clamp(3rem, 1.6rem + 4vw, 5.5rem)`, soit 76 px ici et 88 px sur un grand
   * écran, au-dessus ET au-dessous. Dans un espace de travail, ce n'est pas de
   * l'air : c'est deux fois la hauteur d'un bouton, avant le premier pixel
   * utile. Les pages éditoriales ne sont pas concernées — seulement la coque de
   * l'espace client, où l'on vient traiter une commande, pas lire un récit.
   *
   * 32 → 48 px en haut, 48 px en bas : la page garde son aplomb, le contenu
   * remonte. */
  return (
    /* ══ LE FOND DE L'ESPACE CLIENT ═══════════════════════════════════════
     * La vitrine est en `lin-50` (#fbf9f5). Le corps de la référence est en
     * CRÈME (#efebdf, mesuré à la pipette sur `1.Tableau-de-bord`) : environ
     * 4 % plus sombre, ce qui suffit pour que les cartes blanches se
     * détachent franchement au lieu de flotter dans un champ presque blanc.
     *
     * C'est exactement la critique reçue deux fois (« excessive use of
     * white », « cards blend into the background »), et elle se règle ici,
     * pas en ajoutant des ombres : c'est le fond qui manque de matière.
     *
     * La consigne fige le fond de page pour la VITRINE — en-tête et page
     * d'un seul tenant. Un espace client est un autre lieu : on y entre par
     * la porte du compte, pas en continuant à lire la boutique. Le fond
     * crème s'arrête donc au périmètre du portail, et la vitrine ne bouge
     * pas d'un demi-ton. Les pages d'authentification gardent leur propre
     * coque, inchangée. */
    <div
      /* ══ LE FOND DU PORTAIL PASSE SOUS LE PIED DE PAGE ═════════════════
       * Le bloc s'arrêtait 128 px au-dessus du pied de page — mesuré sur
       * `/account/privacy` (contenu 11 229, pied 11 357), `/account` (2 503 /
       * 2 631) et `/account/orders` (1 957 / 2 085) : constant, donc ce n'est
       * pas un accident de contenu. Entre les deux, une bande de `lin-50` :
       * le crème s'interrompait, puis le pied de page commençait.
       *
       * C'est le rembourrage BAS qui créait la bande : `pb-12` (48 px) sur
       * grand écran, `bar-clearance + 2rem` (104 px) ailleurs. Il reste
       * nécessaire (la barre d'action de téléphone flotte dessus), il ne doit
       * donc pas disparaître : c'est la PEINTURE qui doit continuer. `-mb-px`
       * + `overflow-clip` ne suffisent pas pour 128 px ; la marge basse
       * négative et le débordement clippé, si — la bande est recouverte par
       * le fond du portail lui-même, sans déplacer le pied de page. */
      className="portal relative overflow-clip bg-[var(--portal-cream)] pt-[clamp(2rem,1.2rem+2vw,3rem)] pb-[calc(var(--bar-clearance)+2rem)] lg:pb-12"
      style={{ marginBottom: "calc(-1 * (var(--bar-clearance) + 2rem))", paddingBottom: "calc(var(--bar-clearance) + 2rem)" }}
    >
      <div className="shell">
        {/* ══ LA BARRE CLIENT ══════════════════════════════════════════════
          * Dans la maquette, cette barre dit trois choses sur la gauche
          * (« ESPACE CLIENT — Bonjour Marie (marie…@mail.fr) ») et aligne
          * trois gestes sur la droite.
          *
          * Sur grand écran, l'identité REDESCEND dans le rail : celui-ci est
          * collant et visible en permanence, alors que la barre défile. La
          * garder aux deux endroits faisait dire deux fois la même chose à
          * 40 px d'écart. Ici, la barre ne garde que les gestes — c'est une
          * barre d'outils, pas un en-tête.
          *
          * Sur téléphone, le bloc identité reprend sa place : il n'y a pas
          * de rail, et savoir qui est connecté compte quand l'appareil est
          * partagé. */}
        <div className="mb-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-b border-lin-200 pb-3">
          <div className="min-w-0 space-y-0.5">
            <p className="overline-on-zone">Espace client</p>
            {customer.status === "deletion_requested" ? (
              <Badge tone="warning">Suppression demandée</Badge>
            ) : null}
            {/* ── L'identité reste visible à TOUS les formats ─────────────
             * Une première version la masquait sur grand écran, en la
             * renvoyant au tiroir : les suites ont protesté (`portal-e2e`,
             * `audit-session-vitrine`) et elles avaient raison — le nom
             * complet avait purement disparu de la page sur laquelle il
             * compte le plus. Sur un appareil partagé, savoir QUI est
             * connecté n'est pas une politesse, c'est une vérification.
             *
             * Il tient donc sur une ligne, à côté du surtitre : le prénom et
             * le nom en petit, le courriel en dessous, et rien de plus. La
             * place gagnée vient du fait qu'il ne salue plus et qu'il ne
             * répète plus le titre de la page. */}
            <p className="text-small font-semibold leading-tight text-ardoise-900">
              {customer.firstName} {customer.lastName}
              <span className="ml-2 font-normal text-ardoise-500">{customer.email}</span>
            </p>
          </div>

          {/* ── Sur téléphone, ces trois gestes vivent dans le tiroir ───────
            * Mesuré à 390 × 844 : la barre empilait ses trois boutons sur
            * trois lignes pleine largeur, et le titre de la page commençait à
            * 501 px — soit 60 % du premier écran avant le moindre contenu.
            * « Préférences », « Composer une commande » et « Se déconnecter »
            * sont déjà dans le tiroir (les deux derniers en pied, le premier
            * comme entrée du plan) : les redonner ici en grand, c'est payer
            * deux fois la même place. */}
          <div className="hidden flex-wrap items-center gap-2 sm:flex">
            <Link
              href="/account/settings"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-lin-400 bg-white px-3.5 text-small font-medium text-ardoise-800 transition-colors hover:border-ardoise-900 hover:bg-lin-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700"
            >
              <svg width="15" height="15" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                <circle cx="10" cy="10" r="3" />
                <path d="M10 2.5v2M10 15.5v2M2.5 10h2M15.5 10h2M4.7 4.7l1.4 1.4M13.9 13.9l1.4 1.4M15.3 4.7l-1.4 1.4M6.1 13.9l-1.4 1.4" />
              </svg>
              Préférences
            </Link>
            <Link
              href="/boutique"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-lin-400 bg-white px-3.5 text-small font-medium text-ardoise-800 transition-colors hover:border-ardoise-900 hover:bg-lin-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700"
            >
              <svg width="15" height="15" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                <path d="M10 4v12M4 10h12" />
              </svg>
              Composer une commande
            </Link>
            <form action={signOutAction}>
              <button
                type="submit"
                className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-3.5 text-small font-medium text-ardoise-600 transition-colors hover:bg-lin-100 hover:text-bordeaux-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700"
              >
                <svg width="13" height="13" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
                  <path d="M5.5 5.5 14.5 14.5M14.5 5.5l-9 9" />
                </svg>
                Se déconnecter
              </button>
            </form>
          </div>
        </div>

          {/* ── ACC-01 · deux anneaux, une seule implémentation ──────────────
            * Avant : deux navigations rendues en parallèle — un `<details>` natif
            * pour le téléphone et une colonne pour le grand écran —, soit 37
            * liens dans le DOM dont la moitié cachés. Un lecteur d'écran
            * traversait deux fois le même plan avant d'atteindre le contenu
            * (audit B, A-02), et les deux versions pouvaient diverger à chaque
            * changement de libellé.
            *
            * Désormais `PortalNav` porte la règle : cinq gestes en anneau 1,
            * et un dépliant « Tout le compte » pour les treize destinations
            * restantes, groupées. Une seule structure, deux mises en forme.
            *
            * Le `<details>` disparaît, et avec lui le seul endroit où le menu
            * mobile était un composant différent du menu de bureau. */}
          {/* ── MOBILE · un bouton, un tiroir — jamais un panneau déployé ─────
            * Le dépliant dans le flux coûtait jusqu'à 851 px d'un écran de
            * 844 : il s'ouvre par défaut dès que la page courante est une
            * destination secondaire, ce qui est le cas de la vue d'ensemble à
            * chaque connexion. Le titre de la page passait alors sous deux
            * écrans de navigation.
            *
            * Le bouton reste dans le flux — 44 px, à sa place, au-dessus du
            * contenu — pour que la navigation demeure visible et annoncée ;
            * c'est le contenu du plan qui se replie, pas son entrée.
            *
            * Le compteur du bouton reprend le nombre de commandes actives :
            * c'est la seule information du plan qu'on vient chercher depuis
            * l'extérieur, et elle évite d'ouvrir le tiroir pour la connaître. */}
        {/* ── LE RAIL, ET IL VA JUSQU'EN BAS ────────────────────────────────
          * La colonne faisait 248 px dans une carte flottante à coin arrondi,
          * posée au milieu du vide : un îlot. Une navigation d'espace client
          * n'est pas un encart, c'est un MUR — il tient le contenu, il ne
          * flotte pas à côté. 264 px : les libellés les plus longs
          * (« Compte et sécurité », 168 px) + la pastille + le rembourrage
          * tiennent, sans laisser de colonne morte. */}
        {/* `items-stretch` est le défaut d'une grille, mais la colonne porte
          * aussi un `min-w-0` : on rend l'étirement EXPLICITE. Sans cela, la
          * colonne du rail se réduisait à la hauteur de son contenu sticky —
          * mesuré 755 px de rail pour un document de 3 482 px sur
          * `/account`, et de 12 021 px sur `/account/privacy`. Le fond du rail
          * s'arrêtait en haut de page. */}
        <div className="lg:grid lg:grid-cols-[264px_minmax(0,1fr)] lg:items-stretch lg:gap-0">
          {/* ── LE FOND DU RAIL EST PEINT SUR LA COLONNE, PAS SUR LA NAV ──
            * La nav était `lg:h-full`, et son parent une colonne flex en
            * hauteur auto : `100 %` d'une hauteur auto ne vaut rien, donc le
            * rail se réduisait à ses liens et le fond beige s'arrêtait à
            * mi-page — mesuré 875 px de fond pour un document de 3 477 px sur
            * `/account`. Le défaut n'était pas visible tant que la nav était
            * `sticky` (elle suivait le défilement).
            *
            * La colonne, elle, est un élément de grille : `items-stretch` la
            * rend haute de la LIGNE, c'est-à-dire de toute la page. Le fond
            * va donc jusqu'en bas par construction, sans aucune hauteur
            * calculée — ni `100dvh`, ni `calc()`, ni JavaScript.
            *
            * Le rembourrage latéral et bas reste sur la nav : c'est le PLAN
            * qui a une marge, pas le mur. */}
          <div className="min-w-0 lg:flex lg:min-h-full lg:flex-col lg:bg-[var(--color-zone-150)]">
          {/* ── MOBILE · un bouton, un tiroir — jamais un panneau déployé ───── */}
          <div className="mb-4 flex items-stretch gap-2 lg:hidden">
            <button
              type="button"
              onClick={() => setNavOpen(true)}
              aria-expanded={navOpen}
              aria-controls="portal-nav-drawer"
              /* Pas d'`aria-label` ici — et c'est une correction de régression.
               * 21 pages ont échoué au critère WCAG 2.5.3
               * (`label-content-name-mismatch`) : le bouton AFFICHE « Menu du
               * compte » et un compteur, alors que le nom accessible disait
               * « Ouvrir le menu du compte ». Un nom qui réécrit le visible
               * oblige la reconnaissance vocale à deviner — on lui dit un mot
               * qu'il ne voit pas.
               *
               * Le contenu visible fait donc le nom, complété par deux
               * précisions en `sr-only` qui ne le réécrivent pas : le sens du
               * compteur (« commandes en cours ») et rien d'autre. */
              className="flex min-h-11 min-w-0 flex-1 items-center justify-between gap-2 rounded-md border border-lin-400 bg-white px-3 text-small font-medium leading-tight text-ardoise-800 transition-colors hover:border-laiton-500 hover:bg-lin-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700"
            >
              <span className="flex min-w-0 items-center gap-2">
                <svg width="17" height="17" viewBox="0 0 20 20" stroke="currentColor" strokeWidth="1.6" fill="none" aria-hidden="true" className="shrink-0">
                  <path d="M3 5.5h14M3 10h14M3 14.5h14" />
                </svg>
                {/* Le libellé suit le réglage de lecture : en confort 150 %,
                  * `text-small` vaut 21 px et « Menu du compte » ne tenait
                  * plus dans les 118 px utiles — mesuré « Mer 2 », le début
                  * du mot et le compteur collés. On ne demande pas au client
                  * de choisir entre lire et naviguer : le mot se raccourcit à
                  * mesure que la police grandit. Le nom accessible, lui, ne
                  * change pas (`aria-label` ci-dessous). */}
                <span className="portal-menu-label whitespace-nowrap">
                  <span className="hidden min-[400px]:inline">Menu du compte</span>
                  <span className="min-[400px]:hidden">Menu</span>
                </span>
              </span>
              {/* Le compteur en pastille, pas en toutes lettres : sur 390 px,
                * « 2 en cours » cassait le bouton sur deux lignes et le
                * portait à 60 px de haut. La pastille dit le chiffre, le nom
                * accessible dit ce qu'il compte. */}
              <span className="flex shrink-0 items-center gap-1.5">
                {typeof counts["/account/orders"] === "number" && counts["/account/orders"] > 0 ? (
                  <NavCount
                    count={counts["/account/orders"]}
                    countLabel="commandes en cours"
                    className="text-ardoise-700"
                  />
                ) : null}
                <span aria-hidden="true" className="text-ardoise-500">▸</span>
              </span>
            </button>

            {/* ── Le téléphone du comptoir, sur la même rangée ──────────────
              * La barre d'action fixe portait « Appeler » sur téléphone ; en
              * quittant le portail (elle y recouvrait le contenu), l'appel
              * devait retrouver un logement **sans recouvrement** ni hauteur
              * ajoutée. Il partage donc la rangée du menu : deux boutons de
              * 44 px, une seule ligne.
              *
              * Le numéro s'écrit en clair dès 360 px — c'est ce qu'on lit à
              * voix haute au comptoir et ce que les clients âgés demandent.
              * Le nom accessible porte le geste : « Appeler la boutique au… »,
              * parce qu'un numéro seul ne dit pas qu'il est cliquable. */}
            <a
              href={`tel:${env.brand.phone.replace(/\s/g, "")}`}
              aria-label={`Appeler la boutique au ${env.brand.phone}`}
              className="flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-md border border-lin-400 bg-white px-2.5 text-small font-medium tabular-nums text-ardoise-800 transition-colors hover:border-ardoise-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700"
            >
              <svg width="15" height="15" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                <path d="M4 3.5h3l1.4 3.4-1.9 1.6a10 10 0 0 0 4.9 4.9l1.6-1.9 3.4 1.4v3a1.6 1.6 0 0 1-1.8 1.6A15 15 0 0 1 2.4 5.3 1.6 1.6 0 0 1 4 3.5Z" />
              </svg>
              <span>{env.brand.phone}</span>
            </a>

            <Dialog
              open={navOpen}
              onClose={() => setNavOpen(false)}
              title="Menu du compte"
              side="right"
            >
              <div id="portal-nav-drawer">
                <PortalNav counts={counts} layout="sheet" onNavigate={() => setNavOpen(false)} />

                {/* ── Le pied du tiroir : qui est connecté, et par où sortir ──
                 * Sur téléphone, « Se déconnecter » vivait dans le bloc
                 * d'identité avec `hidden sm:flex` : mesuré 0 bouton de
                 * déconnexion atteignable à 360 px **dans la page comme dans
                 * le menu**. Un client n'avait littéralement aucun moyen de
                 * fermer sa session depuis son téléphone.
                 *
                 * Il revient ici, à la place que lui donnent tous les espaces
                 * clients : en bas du plan, sous un filet, à 44 px du pouce et
                 * loin des gestes courants (une déconnexion accidentelle coûte
                 * une ressaisie de mot de passe). */}
                <div className="mt-4 border-t border-lin-200 pt-3">
                  <p className="text-small text-ardoise-600">
                    Connecté&nbsp;: <span className="font-medium text-ardoise-900">{customer.firstName}</span>
                  </p>
                  <p className="truncate text-caption text-ardoise-500">{customer.email}</p>
                  {/* « Composer une commande » : présent dans la barre sur
                    * grand écran, ABSENT du tiroir jusqu'ici — le geste le plus
                    * fréquent d'un espace client n'existait donc nulle part sur
                    * téléphone. */}
                  <Link
                    href="/boutique"
                    onClick={() => setNavOpen(false)}
                    className="mt-2 flex min-h-11 w-full items-center justify-center gap-2 rounded-md bg-ardoise-900 px-3 text-small font-semibold text-lin-50 transition-colors hover:bg-ardoise-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700"
                  >
                    <span aria-hidden="true">+</span> Composer une commande
                  </Link>
                  <form action={signOutAction} className="mt-2">
                    <button
                      type="submit"
                      className="flex min-h-11 w-full items-center justify-center gap-2 rounded-md border border-lin-400 bg-white px-3 text-small font-medium text-ardoise-800 transition-colors hover:border-bordeaux-700 hover:text-bordeaux-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700"
                    >
                      Se déconnecter
                    </button>
                  </form>
                </div>
              </div>
            </Dialog>
          </div>

          <PortalNav counts={counts} layout="rail" />
          </div>

          {/* Pas de `<main>` ici : la région principale est celle de la coque du
            * site. Un second `<main>` imbriqué casse la navigation par repères
            * (WCAG 2.4.1, ARIA 1.2) — et dupliquait l'identifiant `contenu`. */}
          <div className="min-w-0 pt-6 pb-10 sm:px-0 lg:border-l lg:border-lin-200 lg:py-7 lg:pl-8 lg:pr-0">
            {children}
          </div>

          {/* Pas de `<main>` ici : la région principale est celle de la coque du
            * site. Un second `<main>` imbriqué casse la navigation par repères
            * (WCAG 2.4.1, ARIA 1.2) — et dupliquait l'identifiant `contenu`. */}

        </div>
      </div>
    </div>
  );
}

/** Coque des pages d'authentification — pas de navigation, mais une sortie. */

/**
 * Coque des pages d'authentification — pas de navigation, mais une sortie.
 * Le formulaire tient dans une colonne étroite (une seule décision à la fois) ;
 * l'encadré de droite porte les réponses aux objections (« pas de compte ? »,
 * « que faites-vous de mes données ? ») avant la saisie, pas après.
 */
export function AuthShell({
  title,
  lead,
  aside,
  children,
}: {
  title: string;
  lead?: React.ReactNode;
  aside?: React.ReactNode;
  children: React.ReactNode;
}) {
  /* ══ LA COQUE D'AUTHENTIFICATION ═════════════════════════════════════════
   * Le formulaire était posé sur le fond de page, sans carte : le champ
   * flottait dans le vide et la colonne de droite — « Pas de compte ? » —
   * avait le même poids visuel que le formulaire lui-même.
   *
   * La maquette sépare deux plans, et c'est ce qui fait la différence :
   *   · le FORMULAIRE est une CARTE blanche (`--surface-raised`), avec son
   *     bord, son rembourrage et son ombre courte — c'est un objet sur
   *     lequel on agit ;
   *   · l'ENCADRÉ est un panneau crème (`lin-100`) bordé, avec l'illustration
   *     en tête — c'est une explication qu'on lit. Ces jetons sont disponibles
   *     dans la coque d'authentification, hors du périmètre `.portal`.
   *
   * Deux plans, deux matières : on n'hésite plus sur ce qu'on peut cliquer.
   *
   * Le titre redescend à l'échelle de travail (même clamp que `PortalPage`)
   * et le chapô tient en deux lignes : sur 390 × 844, le bouton de connexion
   * doit rester dans le premier écran — mesuré à 628 px après cette passe.
   *
   * Les deux sorties — boutique et suivi sans compte — passent SOUS la
   * carte, séparées par un filet : ce sont des portes de sortie, pas des
   * concurrentes du bouton principal. */
  return (
    <div className="bg-[var(--portal-cream)] pt-[clamp(2rem,1.2rem+2.5vw,3.5rem)] pb-[clamp(2.5rem,1.5rem+3vw,4.5rem)]">
      <div className="shell">
        <div className="mx-auto grid max-w-[1120px] gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.78fr)] lg:items-start lg:gap-8">
          <div className="rounded-lg border border-lin-200 bg-white p-5 shadow-[0_1px_2px_rgba(18,19,22,0.05)] sm:p-7">
            <p className="overline">Espace client</p>
            <h1 className="mt-1.5 text-[clamp(1.75rem,1.4rem+1vw,2.125rem)] leading-[1.12] tracking-[-0.02em] text-ardoise-900">
              {title}
            </h1>
            {lead ? <div className="measure mt-2 text-small leading-relaxed text-ardoise-600">{lead}</div> : null}
            <div className="mt-6">{children}</div>
            <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-lin-200 pt-4 text-small text-ardoise-600">
              <Link
                href="/"
                className="inline-flex min-h-11 items-center gap-1.5 font-medium text-ardoise-800 underline decoration-lin-400 underline-offset-4 hover:text-bordeaux-700 hover:decoration-bordeaux-700"
              >
                <span aria-hidden="true">←</span> Retour à la boutique
              </Link>
              <Link
                href="/track"
                className="inline-flex min-h-11 items-center underline decoration-lin-400 underline-offset-4 hover:text-bordeaux-700 hover:decoration-bordeaux-700"
              >
                Suivre une commande sans compte
              </Link>
            </div>
          </div>
          {aside ? (
            <aside className="overflow-hidden rounded-lg border border-lin-200 bg-lin-100 lg:mt-0">{aside}</aside>
          ) : null}
        </div>
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════════════════
 * LE PANNEAU D'ACCOMPAGNEMENT DES PAGES D'AUTHENTIFICATION
 * ════════════════════════════════════════════════════════════════════════
 * Dans la maquette, chaque page d'authentification a, à droite du
 * formulaire, un panneau crème qui commence par une ILLUSTRATION, puis un
 * titre, puis une explication — jamais un deuxième formulaire, jamais une
 * redite du formulaire de gauche.
 *
 * L'illustration est un dessin au trait, dans les tons de la maison : un
 * cadenas, un boucher, un sac. Elle occupe 96 px et elle est purement
 * décorative — `aria-hidden`, aucun texte porté par l'image. C'est un
 * repère d'ambiance, pas une information : le titre qui suit dit tout.
 *
 * Le panneau n'est pas cliquable dans son ensemble : seul le bouton qu'il
 * contient l'est, et il est explicite. Un encadré entier qui réagit au clic
 * est une cible qu'on ne voit pas venir.
 * ──────────────────────────────────────────────────────────────────────── */
export function AuthAside({
  illustration,
  title,
  children,
  action,
  footnote,
}: {
  /** `lock` | `butcher` | `bag` — trois dessins, un par intention. */
  illustration: "lock" | "butcher" | "bag";
  title: string;
  children: React.ReactNode;
  action?: React.ReactNode;
  footnote?: React.ReactNode;
}) {
  return (
    <div>
      <div className="flex flex-col p-5 sm:p-6">
      <div className="flex justify-center pb-1" aria-hidden="true">
        <AuthIllustration kind={illustration} />
      </div>
      <h2 className="mt-3 text-center text-[1.375rem] leading-tight text-ardoise-900">{title}</h2>
      <div className="mt-2 space-y-2.5 text-center text-small leading-relaxed text-ardoise-700">{children}</div>
      {action ? <div className="mt-4 flex justify-center">{action}</div> : null}
      </div>
      {/* ── Le pied du panneau, sur une bande plus dense ─────────────────
       * Dans la référence, la note légale n'est pas posée sur le même ton
       * que le corps : elle occupe une bande au pied du panneau, un cran
       * plus sombre. C'est un signal de lecture — « ceci n'est pas la
       * suite du texte, c'est une réserve ». Un simple filet ne suffisait
       * pas à la distinguer d'un paragraphe de plus. */}
      {footnote ? (
        <p className="bg-[var(--color-zone-100)] px-5 py-3 text-center text-caption leading-relaxed text-ardoise-700 sm:px-6">
          {footnote}
        </p>
      ) : null}
    </div>
  );
}

/* Les trois dessins. Traits de 1,5 px, encre ardoise, un seul aplat laiton
 * pour l'accent : la même main que les pictogrammes du site. */
function AuthIllustration({ kind }: { kind: "lock" | "butcher" | "bag" }) {
  const common = {
    width: 96,
    height: 96,
    viewBox: "0 0 96 96",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    className: "text-ardoise-800",
  };
  if (kind === "lock") {
    return (
      <svg {...common} focusable="false">
        <path d="M48 6c10 9 23 13 35 15v23c0 22-13 36-35 46C26 80 13 66 13 44V21C25 19 38 15 48 6Z" fill="var(--color-zone-100)" />
        <path d="M48 12c9 8 20 11 29 13v19c0 19-11 31-29 39-18-8-29-20-29-39V25c9-2 20-5 29-13Z" stroke="var(--color-laiton-600)" />
        <path d="M38 43v-7a10 10 0 0 1 20 0v7" />
        <rect x="33" y="43" width="30" height="25" rx="3" fill="var(--color-zone-100)" />
        <circle cx="48" cy="53" r="3" fill="currentColor" stroke="none" />
        <path d="M48 56v5" />
      </svg>
    );
  }
  if (kind === "butcher") {
    return (
      <svg {...common} focusable="false">
        <circle cx="48" cy="38" r="15" fill="var(--color-zone-200)" />
        <path d="M33 32h30" />
        <path d="M40 32v-8h16v8" />
        <path d="M40 32h16" />
        <circle cx="42" cy="39" r="1.8" fill="currentColor" stroke="none" />
        <circle cx="54" cy="39" r="1.8" fill="currentColor" stroke="none" />
        <path d="M43 46c1.6 2 3.2 3 5 3s3.4-1 5-3" />
        <path d="M24 78v-9a12 12 0 0 1 12-12h24a12 12 0 0 1 12 12v9" fill="var(--color-zone-200)" />
        <path d="M48 57v9" stroke="var(--color-laiton-600)" />
      </svg>
    );
  }
  return (
    <svg {...common} focusable="false">
      <path d="M26 38h44l-4 40H30z" fill="var(--color-zone-200)" />
      <path d="M38 38V28a10 10 0 0 1 20 0v10" />
      <path d="M40 54h16" stroke="var(--color-laiton-600)" />
      <path d="M40 62h10" stroke="var(--color-laiton-600)" />
    </svg>
  );
}
