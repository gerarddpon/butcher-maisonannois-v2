"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { env } from "@/core/config/env";
import { cn } from "@/shared/lib/cn";
import { useCartStore, cartItemCount } from "@/features/cart/cart-store";
import type { FulfilmentSelection } from "@/core/domain/fulfilment";
import { useHydrated } from "@/shared/lib/use-hydrated";
import { IconBag, IconInfo, IconPhone } from "@/shared/ui/icons";
import { AccountEntryLink } from "@/shared/components/account-entry-link";

/* ─────────────────────────────────────────────────────────────────────────
 * BARRE D'ACTION MOBILE — deux gestes, toujours à portée de pouce
 *
 * L'audit relève deux manques qui coûtent des ventes, pas des points :
 *
 *   · le téléphone n'existait qu'en bas de page (F-09). Pour la cliente de
 *     72 ans qui vérifie un horaire ou demande « vous avez de l'épaule ? »,
 *     l'appel est LE canal de confiance. Quatre écrans de défilement, c'est
 *     quatre écrans de trop ;
 *   · le panier n'avait pas de nom sur téléphone (F-07) : sous 480 px, il se
 *     réduisait à une pastille avec une icône. Un public peu familier des
 *     icônes ne reconnaît ni le sac, ni son état vide.
 *
 * Ce que cette barre n'est pas : un menu d'application. Elle ne contient ni
 * navigation, ni onglets — c'est le refus argumenté de la passe 6 (elle
 * recouvrirait la barre d'ajout de la fiche produit et le bouton de
 * validation des filtres). Deux boutons, 56 px de haut, un filet.
 *
 * Elle s'efface sur la fiche produit, où la barre d'ajout collante occupe
 * déjà la place, et dans le tunnel, où le bouton de validation est collé lui
 * aussi. Dans ces deux cas, le contact et le panier restent dans l'en-tête.
 * ───────────────────────────────────────────────────────────────────────── */

/* ── CRT-05 · où la barre n'a rien à faire ────────────────────────────────
 * Constat mesuré, rapport A : sur la connexion, le bouton principal se
 * fermait à 862 px pour une fenêtre de 844, et la barre commençait à 787 — le
 * bouton était à la fois sous le pli ET recouvert. Sur le suivi, la même barre
 * masquait le bloc explicatif, avec un « Panier 0 » hors sujet sur une page où
 * l'on vient lire un statut.
 *
 * La règle retenue n'est pas « cacher la barre sur les formulaires » — ce
 * serait une liste à maintenir, et l'oubli coûte cher. C'est : **la barre
 * s'efface là où un formulaire occupe l'écran**, c'est-à-dire sur les écrans
 * d'authentification, de suivi, de paiement et de panier — plus la fiche
 * produit, qui a déjà sa barre d'ajout collante (règle antérieure).
 *
 * Le contact et le panier restent dans l'en-tête sur ces pages : on ne retire
 * pas un service, on retire un recouvrement. */
/* ── Le portail se passe de barre (mesure du 31/10/2026) ──────────────────
 * Sur `/account`, la barre flottait au-dessus du contenu : sur le premier
 * écran de la vue d'ensemble, elle coupait la phrase « Arrhes de 23,00 € déjà
 * versées » en deux. C'est le défaut S-02 de l'audit, que la neutralisation de
 * 57 px n'avait réduit qu'en apparence : une barre `fixed` recouvre par
 * construction, et le dégagement en bas de page ne protège pas ce qui se
 * trouve au milieu de l'écran au chargement.
 *
 * Dans l'espace client, les deux gestes de la barre ont un logement meilleur :
 *   · **Appeler** — un bouton de 44 px à côté du bouton de menu du compte, en
 *     haut de chaque page du portail (donc sans recouvrement), et un lien
 *     `tel:` dans la carte de retrait, là où l'on appelle vraiment ;
 *   · **Une question ?** — une destination du plan du compte
 *     (« Réclamations et aide »), deux gestes plus loin, et la barre n'était
 *     qu'un doublon du menu.
 *
 * Hors portail, la barre reste ce qu'elle est : le seul accès permanent au
 * téléphone pour la cliente qui vérifie un horaire. On ne retire pas un
 * service — on retire un recouvrement. */
/** État du store tel que le serveur le rend : aucune préférence enregistrée. */
const DEFAULT_FULFILMENT: FulfilmentSelection = { mode: "pickup", storeId: "store-sannois", confirmed: false };

const HIDDEN_ON = ["/boutique/", "/commande", "/panier", "/track", "/account"];

export function MobileActionBar() {
  const pathname = usePathname() ?? "/";
  const hydrated = useHydrated();
  const { lines, fulfilment: fulfilmentPersisted, openDrawer } = useCartStore();
  /* ── RIEN DU PANIER PERSISTÉ AVANT L'HYDRATATION ────────────────────────
   * La pastille (`count > 0`) et la ligne de contexte (`where`) dépendent
   * toutes deux de `ma-cart-v1`. Le HTML servi écrit toujours « Panier » sans
   * pastille et « Retrait à Sannois » — vérifié sur la page rendue. Une
   * cliente ayant choisi la livraison obtenait donc « Livraison réfrigérée »
   * et une pastille au premier rendu client : deux écarts sur le même nœud,
   * exactement ce que React refuse en reprenant le document (`#418`).
   * Voir `use-hydrated.ts`. */
  const fulfilment = hydrated ? fulfilmentPersisted : DEFAULT_FULFILMENT;
  const count = hydrated ? cartItemCount(lines) : 0;

  /* Sur la fiche produit, la barre d'ajout collante prend la place. */
  const isProductPage = /^\/boutique\/[^/]+\/[^/]+/.test(pathname);
  const hidden = isProductPage || HIDDEN_ON.some((path) => pathname === path || pathname.startsWith(`${path}/`));
  if (hidden) return null;

  /* Dans l'espace client, le panier n'est pas le sujet : on y est pour lire un
   * statut, une facture ou un laissez-passer. Le second geste devient donc
   * l'aide — et la barre perd la ligne de contexte de retrait, qui n'a de sens
   * que pendant un achat. Hauteur mesurée : 57 px au lieu de 87 px, soit 6,7 %
   * d'un écran de 844 px contre 10,3 %. */
  const inAccount = pathname === "/account" || pathname.startsWith("/account/");

  /* ── CRT-05 (suite) · le contenu respire au-dessus de la barre ──────────
   * La barre est `fixed` : elle ne pousse rien, elle recouvre. Sa hauteur est
   * donc publiée pour que le pied de chaque page se réserve la place — c'est
   * ce qui manquait, et qui faisait qu'un titre de section pouvait se couper
   * en deux au premier écran. */


  const where =
    fulfilment.mode === "pickup" ? (fulfilment.label ?? "Retrait à Sannois") : "Livraison réfrigérée";

  const barButton =
    "flex min-h-11 flex-1 items-center justify-center gap-2 rounded-pill px-3 text-small font-semibold transition-colors";

  return (
    <div
      /* `bottom-0` + fond opaque : sur un téléphone, une barre translucide
       * laisse passer le texte du dessous et devient illisible en extérieur. */
      className="fixed inset-x-0 bottom-0 z-40 border-t border-lin-300 bg-lin-50 pb-[env(safe-area-inset-bottom)] lg:hidden"
      role="region"
      aria-label="Actions rapides"
      data-mobile-action-bar=""
    >
      <div className="flex items-stretch gap-2 px-3 py-1.5">
        <a
          href={`tel:${env.brand.phone.replace(/\s/g, "")}`}
          aria-label={`Appeler ${env.brand.phone}`}
          className={cn(barButton, "border border-ardoise-900/25 bg-white text-ardoise-900 hover:border-ardoise-900")}
        >
          <IconPhone size={17} />
          {/* Le numéro s'écrit en clair dès qu'il y a la place (> 480 px) ;
           * l'espace est conservé dans le texte rendu pour faire coïncider
           * le libellé visible et le nom accessible. */}
          <span>Appeler<span className="hidden whitespace-nowrap tabular-nums sm:inline">{` ${env.brand.phone}`}</span></span>
        </a>

        {inAccount ? (
          <Link
            href="/account/support"
            className={cn(barButton, "border border-ardoise-900/25 bg-white text-ardoise-900 hover:border-ardoise-900")}
          >
            <IconInfo size={17} />
            <span>Une question ?</span>
          </Link>
        ) : (
          <button
            type="button"
            onClick={openDrawer}
            className={cn(
              barButton,
              count > 0
                ? "bg-ardoise-900 text-lin-50 hover:bg-ardoise-800"
                : "border border-ardoise-900/25 bg-white text-ardoise-900 hover:border-ardoise-900",
            )}
          >
            <IconBag size={17} />
            <span>Panier</span>
            {/* La pastille est décorative : son nombre est déjà dit dans le nom
              * accessible juste après, et le répéter ferait « Panier 0, vide ».
              * L'ancien `aria-label` (« Mon panier, vide ») réécrivait le nom et
              * perdait le mot visible « Panier » — échec 2.5.3. */}
            {/* La pastille ne s'affiche qu'avec un contenu réel.
              *
              * Elle affichait « 0 » quand le panier était vide — une pastille
              * pour annoncer une absence, ce que le plan du compte a cessé de
              * faire (CMP-01, règle ② : un indicateur à zéro n'est pas un
              * indicateur). Ici, cela coûtait plus qu'une décoration : mesuré à
              * 320 px en confort 150 %, le bouton « Panier + pastille » réclamait
              * 161 px pour 120 disponibles, et poussait la barre de 13 px hors de
              * l'écran.
              *
              * Ce qui reste quand il y a des articles est indispensable ; ce qui
              * part ne disait rien. Le nom accessible continue de dire « vide »
              * en toutes lettres (`sr-only`), donc aucun lecteur d'écran ne perd
              * l'information. */}
            {count > 0 ? (
              <span
                aria-hidden="true"
                className="flex min-w-5 items-center justify-center rounded-full bg-lin-50 px-1 text-caption font-bold tabular-nums text-ardoise-900"
              >
                {count}
              </span>
            ) : null}
            <span className="sr-only">{count > 0 ? `, ${count} article${count > 1 ? "s" : ""}` : ", vide"}</span>
          </button>
        )}
      </div>
      {/* Le contexte de retrait, lisible dès qu'il y a la place. Sous 480 px il
        * descendait à 8 px de haut pour rien ; il reste alors dans le nom
        * accessible des deux boutons via le panier et la fiche boutique. */}
      <p className="hidden pb-1 text-center text-caption leading-tight text-ardoise-600 min-[480px]:block">{where}</p>
    </div>
  );
}

/** Raccourci vers l'espace client, utile là où l'en-tête est plein.
 *  Même règle qu'ailleurs : l'espace client quand on est reconnu, la connexion
 *  avec retour sinon — `AccountEntryLink` porte déjà cette logique. */
export function AccountQuickLink({ className }: { className?: string }) {
  return (
    <AccountEntryLink
      className={cn(
        "inline-flex min-h-11 items-center gap-2 text-small font-medium",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700",
        className,
      )}
    />
  );
}
