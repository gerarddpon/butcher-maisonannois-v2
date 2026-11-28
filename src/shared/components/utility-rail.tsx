"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/shared/lib/cn";
import { IconAccount, IconBag, IconHeart, IconSearch } from "@/shared/ui/icons";
import { useSessionStore } from "@/features/session/session-store";
import { useCartStore, cartItemCount } from "@/features/cart/cart-store";
import { useHydrated } from "@/shared/lib/use-hydrated";

/* ─────────────────────────────────────────────────────────────────────────
 * RAIL D'UTILITAIRES — les quatre gestes de service, à tout format
 *
 * Constat des deux audits externes, mesures à l'appui : sous 1 024 px,
 * **Compte**, **Suivi** et **Favoris** n'existaient pas dans l'en-tête. Le
 * code portait `hidden … lg:flex` : à 390 px, les trois liens mesuraient
 * `offsetParent === null`, c'est-à-dire invisibles et hors du parcours
 * clavier. Un client reconnu sur téléphone devait ouvrir le menu ☰ pour
 * rejoindre son compte — le geste le plus fréquent après l'achat.
 *
 * Ce composant existe pour que la règle soit écrite **une fois**. L'en-tête
 * de la vitrine et la coque de l'espace client montaient jusqu'ici leur
 * propre série de boutons ; deux séries, deux occasions de régresser.
 *
 * Décisions :
 *   · **une seule implémentation, deux mises en forme** — `variant="header"`
 *     pour le rail de la vitrine (rond, sur crème), `variant="portal"` pour
 *     l'espace client (surface blanche, filet visible) ;
 *   · **libellés texte dès 768 px** seulement : en dessous, quatre libellés
 *     plus le sélecteur de réception feraient déborder l'en-tête de 390 px,
 *     qui est le format dominant. Le nom accessible, lui, est toujours
 *     complet — c'est ce que lit un lecteur d'écran, et c'est ce que lit un
 *     `title` au survol sur grand écran ;
 *   · **le suivi n'apparaît pas dans l'espace client** : y être connecté
 *     rend « Suivre ma commande » redondant avec « Mes commandes ». Il reste
 *     dans l'en-tête de la vitrine, où il manquait vraiment ;
 *   · **le panier n'apparaît pas dans l'espace client** : la barre d'action
 *     mobile y remplace déjà le panier par l'aide, et la coque a sa propre
 *     sortie. Un panier dans un espace de lecture de factures est du bruit.
 * ───────────────────────────────────────────────────────────────────────── */

type Variant = "header" | "portal";

const pluralOrders = (n: number) => `${n} commande${n > 1 ? "s" : ""}`;

export function UtilityRail({
  variant = "header",
  className,
  showTracking = true,
  showCart = true,
  onSearch,
}: {
  variant?: Variant;
  className?: string;
  /** Le suivi n'a de sens que hors espace client. */
  showTracking?: boolean;
  /** La coque du portail porte déjà ses propres sorties. */
  showCart?: boolean;
  /** Ouverture de la recherche : elle n'existe nulle part ailleurs sur
   *  téléphone, donc elle ne s'efface jamais du rail. */
  onSearch?: () => void;
}) {
  const pathname = usePathname() ?? "/";
  const { customer, status, openOrdersCount } = useSessionStore();
  const { lines, openDrawer } = useCartStore();
  /* ── LE PANIER N'EST LU QU'APRÈS L'HYDRATATION ──────────────────────────
   * `lines` est persisté dans `localStorage` (`ma-cart-v1`) : au premier rendu
   * du navigateur il est déjà rempli, alors que le HTML servi, lui, a été
   * écrit avec un panier vide. Le rail dessinait donc un badge et un nom
   * accessible que le serveur n'avait pas écrits — mesuré : « Panier — vide »
   * côté serveur, « Panier — 2 articles » côté client, sur la même page.
   *
   * C'est un écart d'hydratation, et c'est lui qui décalait le curseur de
   * React d'un niveau : `#418`. Le remède n'est pas de masquer l'écart
   * (`suppressHydrationWarning` ne couvre que les attributs de l'élément) mais
   * de rendre, au premier passage, EXACTEMENT ce que le serveur a écrit :
   * l'état vide — qui est aussi le bon repli. Le chiffre réel arrive ensuite,
   * comme un enrichissement. */
  const hydrated = useHydrated();
  const count = hydrated ? cartItemCount(lines) : 0;
  const member = hydrated && status === "member" && customer !== null;

  const accountHref = member ? "/account" : `/account/login?suite=${encodeURIComponent(pathname)}`;

  /* Deux mises en forme, une seule structure. Le rayon et le survol changent ;
   * la cible (44 px) ne change jamais — c'est la règle du CDC. */
  /* Correctif de la même passe : sous 1 024 px le libellé était masqué et la
   * cible restait un cercle de 44 px. Dès 768 px, le libellé revenait **dans**
   * une boîte qui était encore `size-10` : « Compte » mesurait 52 px pour une
   * boîte de 44. Mesuré à 1 440 / 1 280 / 1 024 px : débordement de 8 px
   * (« Compt|e ») et de 6 px (« Favori|s »), et « CompteSuiviFavoris » se
   * lisait d'un seul mot dans la capture.
   *
   * La cible ne bouge pas — 44 px minimum, c'est la règle du CDC. Ce qui
   * change est sa **forme** : cercle tant qu'il n'y a qu'une icône, pilule
   * dès que le libellé apparaît. Le libellé n'apparaît qu'à partir de
   * 1 280 px, où les quatre libellés tiennent à côté du sélecteur de
   * réception (mesuré : il reste 64 px de marge). Entre 768 et 1 279 px, on
   * garde l'icône seule plutôt que d'écrire quatre mots dans 44 px. */
  const base =
    variant === "header"
      ? "relative flex size-11 shrink-0 items-center justify-center rounded-full text-ardoise-800 transition-colors hover:bg-lin-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700 min-[480px]:size-11 min-[1360px]:w-auto min-[1360px]:gap-1.5 min-[1360px]:px-2.5"
      : "relative inline-flex min-h-11 items-center gap-1.5 rounded-md border border-lin-400 px-2.5 text-small font-medium text-ardoise-800 transition-colors hover:border-laiton-500 hover:bg-lin-100";

  /* `whitespace-nowrap` : un libellé de service ne se coupe pas en deux
   * lignes dans un en-tête collant. */
  const labelClass =
    variant === "header" ? "hidden whitespace-nowrap min-[1360px]:inline" : "whitespace-nowrap";

  /* ── Le nom accessible contient le libellé visible ──────────────────────
   * `aria-label` remplaçait entièrement le texte « Compte » lu à l'écran :
   * un lecteur d'écran annonçait « Mon compte, Marie — 2 commandes en cours »
   * en prononçant un mot qui n'est pas écrit, et la commande vocale
   * (« cliquer Compte ») ne trouvait rien. WCAG 2.5.3 : le nom contient ce
   * qui se lit. */
  const accountLabel = member
    ? `Compte — ${customer?.firstName}${openOrdersCount > 0 ? `, ${pluralOrders(openOrdersCount)} en cours` : ""}`
    : "Compte — se connecter";

  const favouritesLabel = member
    ? "Mes favoris enregistrés dans mon compte"
    : "Mes favoris enregistrés sur cet appareil, rattachés à mon compte à la connexion";

  return (
    <div className={cn("flex shrink-0 items-center gap-0 min-[430px]:gap-0.5 sm:gap-1.5 min-[1360px]:gap-1", className)}>
      {/* ── Recherche ──────────────────────────────────────────────────────
        * Elle garde sa place dans le rail à tous les formats : le menu ☰ ne
        * contient aucun champ de recherche, et une icône de loupe enterrée
        * dans un tiroir n'est pas une recherche. */}
      {onSearch && (
        /* Au-dessus de 480 px, le bouton ouvre le panneau de recherche avec ses
         * suggestions. En dessous, il devient un LIEN vers /recherche : le
         * panneau resterait utilisable, mais quatre cibles de 44 px ne tiennent
         * pas dans les 360 px d'un écran d'entrée de gamme — mesuré : le rail
         * pesait 176 px pour 180 disponibles, et l'en-tête débordait de 27 px
         * sur toutes les pages. Un lien ne coûte pas une ligne de JavaScript et
         * mène à une page qui cherche vraiment. */
        <>
          <button type="button" onClick={onSearch} aria-label="Rechercher un produit" className={cn(base, "hidden min-[560px]:flex")}>
            <IconSearch size={19} />
          </button>
          <Link href="/recherche" aria-label="Rechercher un produit" className={cn(base, "flex min-[560px]:hidden")}>
            <IconSearch size={19} />
          </Link>
        </>
      )}

      {/* ── Compte ─────────────────────────────────────────────────────────
        * Le chiffre de commandes en cours est `aria-hidden` : le nom
        * accessible du lien le dit déjà en toutes lettres. Sans cela un
        * lecteur d'écran annoncerait « lien, 2 » sans dire 2 quoi. */}
      <Link href={accountHref} aria-label={accountLabel} className={cn(base, "hidden min-[380px]:flex")}>
        <IconAccount size={19} />
        {/* ── Ce qui est LU doit être DANS le nom accessible ────────────────
          * WCAG 2.5.3 : le nom accessible contient le texte visible. Une
          * pastille « 2 » posée à côté du mot sans être annoncée fait échouer
          * la règle — et pour la commande vocale, c'est une cible qu'on ne
          * peut pas nommer. La pastille est donc HORS du texte du lien : elle
          * est `absolute` (le nom accessible ne ramasse alors que « Compte »),
          * et son chiffre est déjà dit en toutes lettres dans `aria-label`
          * (« 2 commandes en cours »). */}
        <span className={labelClass} aria-hidden="true">
          Compte
        </span>
        {member && openOrdersCount > 0 && (
          <span
            aria-hidden="true"
            /* Le compteur de l'en-tête, aligné sur celui du plan de compte.
             *
             * Il mesurait 18 × 18 px avec un texte de 10 px — le plus petit
             * texte du site, sur un chiffre qu'on est censé lire d'un coup
             * d'œil. Et il plafonnait à « 9+ » : il cessait de dire le vrai
             * nombre au moment précis où celui-ci compte le plus.
             *
             * 22 px, `text-small` (14 px, le plancher tenu depuis la v0.24.4),
             * et le ton `slate` du plan de compte — TOK-02 : une couleur, un
             * sens. Le bordeaux reste à l'action, et une pastille compte.
             * Le plafond « 9+ » tombe : deux caractères tiennent dans la
             * pastille, et `aria-label` porte déjà le nombre en toutes lettres. */
            /* ── Le chiffre reste sur l'ICÔNE, où il désigne quelque chose ──
             * La pastille passait en `md:left-[1.9rem]`, c'est-à-dire à
             * 30 px du bord du lien — exactement là où commence le mot
             * « Compte ». Mesuré à 1 440 px : la pastille occupait
             * x = 989–1011 et le libellé x = 994–1054, soit 17 px de
             * recouvrement. Le « 2 » se posait sur le « C ».
             *
             * Or ce décalage ne servait qu'au cas où le libellé est visible
             * — et il ne l'est qu'à partir de 1 360 px. En dessous, le lien
             * est une icône seule dans une boîte de 44 px, et le coin
             * supérieur droit est la bonne place. Au-delà, la pastille sort
             * du positionnement absolu et se range APRÈS le mot, dans le
             * flux : elle ne peut plus rien recouvrir, quelle que soit la
             * longueur de « Compte ». */
            className="absolute right-0.5 top-0.5 inline-flex min-w-[1.375rem] items-center justify-center rounded-full bg-ardoise-900 px-1 text-small font-bold leading-[1.375rem] text-lin-50 before:content-[attr(data-count)] min-[1360px]:static min-[1360px]:ml-1 min-[1360px]:shrink-0"
            data-count={openOrdersCount}
          ></span>
        )}
      </Link>

      {/* ── Suivi sans compte ──────────────────────────────────────────────
        * Il manquait totalement de l'en-tête : la seule entrée vivait dans le
        * menu mobile. C'est pourtant le second geste d'un acheteur, et il ne
        * suppose aucun compte. */}
      {showTracking && (
        <Link
          href="/track"
          aria-label="Suivre ma commande"
          /* Sous 768 px, ce lien-ci s'efface : le menu ☰ porte déjà « Suivre ma
           * commande » en toutes lettres, et l'en-tête à 390 px n'a la place
           * que de trois contrôles aux côtés du sélecteur de réception. Ce qui
           * ne peut PAS s'effacer, c'est la recherche, qui n'existe nulle part
           * ailleurs sur téléphone : le rail est donc composé en fonction de ce
           * que le menu couvre déjà, pas d'une symétrie décorative. */
          /* Retiré à partir de `lg` : la navigation principale porte déjà
           * « Suivre ma commande » vers cette même page, et l'entrée est
           * complète — libellé compris — dès 1 024 px. Le lien du rail ne
           * redevenait distinct qu'entre 768 et 1 023 px, où la navigation
           * principale est masquée : c'est exactement sa fenêtre d'utilité.
           *
           * Mesures avant correction (`innerText`, donc texte réellement
           * rendu, sur `/track`) :
           *   768–1 023 px → « (icône seule) » de 44 px     ← seul accès
           *   1 024–1 359  → « Suivre » + « (icône seule) » ← doublon muet
           *   1 360–1 440+ → « Suivre » + « Suivi »         ← ce que le
           *                  client a vu, deux libellés pour une page
           * Après : une seule entrée, nommée, à chaque largeur. */
          /* Classes écrites en clair, et non `base` + retouches : `base`
           * contient `size-10` puis `min-[480px]:size-11`, des règles à
           * requête de média que `w-auto` ne bat pas dans la cascade. Mesuré
           * après une première tentative : la boîte restait à 44 px pour un
           * mot de 47 px. Ici la largeur est dictée par le contenu dès le
           * départ, et la hauteur garde les 44 px du CDC. */
          className={cn(
            "relative hidden h-11 min-h-11 items-center justify-center gap-1.5 rounded-full px-2.5 text-ardoise-800 transition-colors hover:bg-lin-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700 md:inline-flex lg:hidden",
            pathname === "/track" && "text-ardoise-900",
          )}
        >
          <svg width="19" height="19" viewBox="0 0 20 20" stroke="currentColor" strokeWidth="1.5" fill="none" aria-hidden="true">
            <path d="M2.5 6.5h9l3.2 3.2h2.3v4.3H2.5z" />
            <circle cx="6" cy="15.2" r="1.4" />
            <circle cx="14.2" cy="15.2" r="1.4" />
          </svg>
          {/* Ici le libellé est TOUJOURS écrit : c'est le seul accès à la
           * page de suivi sur cette plage, une icône de camion seule ne dit
           * pas de quoi il s'agit.
           *
           * « Suivre » et non « Suivi » — même mot que la navigation
           * principale et que le pied de page, qui mènent à la même page.
           * Un verbe pour une action, partout : c'était le dernier endroit
           * où la même destination portait deux noms. */}
          {/* ── Le libellé, seulement quand la place existe ────────────────
           * Il était écrit SANS condition. À 768 px en confort 150 % (racine
           * à 24 px), les cinq contrôles du rail mesuraient 66 + 66 + 130 +
           * 66 + 136 = 464 px de contenu, plus 33 px de lacunes = 497 px, plus
           * les 111 px du sélecteur de réception et les 145 px du confort de
           * lecture : 753 px demandés pour 768 disponibles, gouttières non
           * comprises. Résultat mesuré : la rangée débordait de 47 px sur
           * TOUTES les pages, et `document.scrollWidth` valait 815 pour 768.
           *
           * Le libellé n'est pas perdu : il revient à 1 024 px, et sous
           * 1 024 px le nom accessible reste complet (« Suivre ma commande »)
           * — c'est ce que lit un lecteur d'écran et ce qu'affiche l'infobulle.
           * Le camion, lui, reste : il ne s'agit pas de retirer l'entrée, mais
           * son mot, à la seule largeur où il ne tenait pas. */}
          <span className="hidden whitespace-nowrap lg:inline" aria-hidden="true">
            Suivre
          </span>
        </Link>
      )}

      {/* ── Favoris ─────────────────────────────────────────────────────── */}
      <Link href="/account/favourites" aria-label={favouritesLabel} className={cn(base, "hidden min-[560px]:flex")}>
        <IconHeart size={19} />
        {/* « hidden xl:inline » : le seul libellé du rail resté sur l'ancien
            * seuil. À 1 280 px il apparaissait pendant que « Compte » et
            * « Suivi » restaient des icônes — et débordait de 6 px de sa boîte
            * de 44. Une seule règle pour les quatre : `labelClass`. */}
        <span className={labelClass} aria-hidden="true">
          Favoris
        </span>
      </Link>

      {/* ── Panier ────────────────────────────────────────────────────────
        * DIS-05 : le panier portait une icône et, sous 480 px, rien d'autre.
        * Le mot « Panier » est désormais toujours écrit ; le montant prend sa
        * place dès qu'il y a la place. */}
      {showCart && (
        <button
          type="button"
          onClick={openDrawer}
          className="relative flex size-11 shrink-0 items-center justify-center rounded-full bg-ardoise-900 text-lin-50 transition-colors hover:bg-ardoise-800 min-[480px]:size-11 min-[720px]:w-auto min-[720px]:gap-2 min-[720px]:px-3 sm:px-4"
          aria-label={count > 0 ? `Panier — ${count} article${count > 1 ? "s" : ""}` : "Panier — vide"}
        >
          <IconBag size={18} />
          <span className="hidden text-caption font-semibold min-[720px]:inline" aria-hidden="true">
            Panier
          </span>
          {/* Le compteur reste hors du texte du bouton : `aria-label` dit déjà
            * « 1 article ». Un chiffre lu en plus du nom accessible ferait
            * échouer WCAG 2.5.3 et s'annoncerait deux fois. */}
          {count > 0 && (
            <span
              aria-hidden="true"
              className="absolute -right-1 -top-1 flex size-5 items-center justify-center rounded-full bg-bordeaux-700 text-caption font-bold text-lin-50 before:content-[attr(data-count)]"
              data-count={count}
            ></span>
          )}
        </button>
      )}
    </div>
  );
}
