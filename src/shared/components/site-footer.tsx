import Link from "next/link";
import { env } from "@/core/config/env";
import { LEGAL_NAV, SECONDARY_NAV, MAIN_NAV } from "@/core/config/navigation";
import { fulfilmentService } from "@/services/fulfilment-service";
import type { Store } from "@/core/domain/fulfilment";
import { IconPhone } from "@/shared/ui/icons";
import { AccountEntryLink } from "@/shared/components/account-entry-link";
import { TrustLink } from "@/shared/components/trust-link";

/* Pied de page — bandeau ardoise pleine largeur.
 *  · la colonne identité porte la promesse + le contact direct (le geste
 *    le plus utile d'une boucherie artisanale)
 *  · les boutiques sont traitées comme des fiches, pas comme une liste
 *  · le bloc légal reste lisible mais discret, séparé par un filet bas
 */

export async function SiteFooter() {
  let stores: Store[] = [];
  try {
    stores = await fulfilmentService.getStores();
  } catch {
    stores = [];
  }

  return (
    <footer className="mt-20 bg-ardoise-900 pb-[var(--bar-clearance)] text-lin-200 lg:pb-0">
      <div className="mx-auto w-full max-w-[1280px] px-[var(--gutter)] py-14 sm:py-16">
        {/* ── Deux colonnes ne rentrent pas à 768 px, et c'est l'ÉCART ──────
          * La grille passait à deux colonnes dès 640 px avec un écart de
          * 72 px. Mesuré à 768 px en confort 150 % (racine à 24 px) :
          * (768 − 41 − 41 − 72) / 2 = 307 px de colonne pour 687 px de
          * contenu dans la première — le bloc « Maison Annois » débordait de
          * 3240 − 3205 = 35 px, et poussait la page de 46 px.
          *
          * L'écart descend donc à 40 px sur cette plage : deux colonnes
          * redeviennent possibles (343 px chacune), et la première n'a plus
          * qu'à accepter un texte qui se replie. L'écart de 72 px revient à
          * partir de 1 024 px, où quatre colonnes tiennent et où l'air entre
          * elles fait la composition. */}
        <div className="grid gap-x-10 gap-y-12 sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_1fr] lg:gap-x-10">
          {/* Identité + contact */}
          <div className="sm:col-span-2 lg:col-span-1">
            <p className="font-serif text-[1.5rem] leading-none text-lin-50">{env.brand.name}</p>
            <p className="mt-2 text-caption font-semibold uppercase tracking-[0.2em] text-laiton-300">
              {env.brand.signature} · depuis {env.brand.since}
            </p>
            <p className="measure mt-5 text-small leading-relaxed text-lin-200">
              Quatre générations de bouchers dans le {env.brand.department}. Viandes maturées sur os, volailles abattues
              sur place, charcuterie faite le matin. Découpé pour vous, à la commande.
            </p>

            <a
              href={`tel:${env.brand.phone.replace(/\s/g, "")}`}
              className="mt-6 inline-flex min-h-11 items-center gap-2.5 rounded-pill border border-lin-50/15 px-4 text-small font-medium text-lin-50 transition-colors hover:border-laiton-500 hover:text-laiton-300"
            >
              <IconPhone size={15} />
              <span className="tabular-nums">{env.brand.phone}</span>
            </a>
            {/* Le statut vient du service, pas d'une phrase écrite à la main :
              * il dit « Ouvert · ferme à 19h30 » ou « Fermé · ouvre demain à
              * 8h », et il est le même que sur /boutiques et dans le panier. */}
            <p className="mt-2.5 text-caption text-lin-200">
              {stores[0]?.statusLabel ?? "Retrait du mardi au samedi, 8h à 19h30"}
            </p>
          </div>

          {/* Boutiques */}
          <nav aria-label="Nos boutiques">
            <p className="text-small font-semibold tracking-[0.02em] text-laiton-300">Nos boutiques</p>
            <ul className="mt-4 space-y-2.5">
              {stores.map((store) => (
                <li key={store.id} className="text-small">
                  <Link href={`/boutiques#${store.slug}`} className="tap font-medium text-lin-50 transition-colors hover:text-laiton-300">
                    {store.shortName}
                  </Link>
                  <p className="mt-1 text-caption leading-relaxed text-lin-200">
                    {store.address.line1}
                    <br />
                    {store.address.postalCode} {store.address.city}
                  </p>
                </li>
              ))}
            </ul>
          </nav>

          {/* La Maison */}
          <nav aria-label="La Maison">
            <p className="text-small font-semibold tracking-[0.02em] text-laiton-300">La Maison</p>
            <ul className="mt-4 space-y-2.5">
              {/* Deux entrées de service avant les pages de marque : suivre une
                * commande et ouvrir son compte sont les deux raisons les plus
                * fréquentes de descendre jusqu'au pied de page, et aucune des
                * deux n'y était. La destination s'adapte à l'état de session
                * côté client (`SessionAwareLink`), la version servie reste un
                * lien valable pour tout le monde. */}
              <li>
                <Link href="/track" data-lexc44="footer-link"
                    className="footer-link text-small text-lin-200 transition-colors hover:text-lin-50 hover:underline hover:underline-offset-4">
                  Suivre ma commande
                </Link>
              </li>
              <li>
                <AccountEntryLink data-lexc44="footer-link"
                    className="footer-link text-small text-lin-200 transition-colors hover:text-lin-50 hover:underline hover:underline-offset-4" />
              </li>
              {/* `MAIN_NAV` a gagné « Suivre ma commande » en tête de sa
                * seconde moitié (Partie 3.1) : le décalage suit, sinon
                * « Livraison & Retrait » disparaîtrait du pied de page et
                * « Suivre ma commande » y apparaîtrait deux fois. */}
              {[...MAIN_NAV.slice(4), ...SECONDARY_NAV].map((item) => (
                <li key={item.href}>
                  <Link href={item.href} data-lexc44="footer-link"
                    className="footer-link text-small text-lin-200 transition-colors hover:text-lin-50 hover:underline hover:underline-offset-4">
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          {/* Informations */}
          <nav aria-label="Informations légales">
            <p className="text-small font-semibold tracking-[0.02em] text-laiton-300">Informations</p>
            <ul className="mt-4 space-y-2.5">
              {LEGAL_NAV.map((item) => (
                <li key={item.href}>
                  <Link href={item.href} data-lexc44="footer-link"
                    className="footer-link text-small text-lin-200 transition-colors hover:text-lin-50 hover:underline hover:underline-offset-4">
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
            {/* `inline-flex` laissait les deux liens se ranger côte à côte : à 390 px,
              * « bonjour@… » et « Espace professionnel → » se lisaient sur une
              * seule ligne et le filet de séparation démarrait au milieu de la
              * phrase. Un `flex w-fit` les remet l'un sous l'autre, et le filet
              * épouse la largeur du texte. */}
            {/* ── Un CONTENEUR les empile, pas une astuce de `display` ─────
              * `.footer-link` pose `display: inline-block` (nécessaire au
              * pseudo-élément qui porte la cible à 44 px). Ces deux liens, qui
              * se suivaient dans un `nav` en flux, se sont donc remis côte à
              * côte : mesuré, « Espace professionnel » remontait à 3205 px
              * quand l'e-mail finissait à 3240 — trente-cinq pixels de
              * chevauchement, sur toutes les pages.
              *
              * Plutôt que d'opposer `block` à `inline-block` dans la cascade
              * (deux utilitaires de même spécificité : l'ordre du fichier
              * généré décide, et il change), on donne aux deux liens un
              * conteneur qui les empile par construction. `items-start` rend
              * au passage aux filets leur largeur de texte. */}
            <div className="mt-5 flex flex-col items-start gap-3">
              <a
                href={`mailto:${env.brand.email}`}
                data-lexc44="footer-link"
                className="footer-link text-small text-lin-200 hover:text-laiton-300 hover:underline hover:underline-offset-4"
              >
                {env.brand.email}
              </a>
              <Link
                href="/professionnels"
                data-lexc44="footer-link"
                className="link-quiet footer-link border-t border-lin-50/10 pt-3 text-small font-medium text-laiton-300"
              >
                Espace professionnel <span aria-hidden="true">→</span>
              </Link>
            </div>
          </nav>
        </div>

        {/* Bas de page : mentions groupées, discrètes */}
        <div className="mt-14 border-t border-lin-50/10 pt-6">
          <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3 text-caption text-lin-200">
            <p>
              © {new Date().getFullYear()} {env.brand.name} — SAS au capital de 150 000 € · RCS Pontoise 302 418 775 ·
              TVA FR 32 302418775
            </p>
            {/* ── CNT-02 · une preuve mène à sa démonstration ──────────────
              * Ces deux mentions étaient des puces mortes : elles affirmaient
              * sans rien montrer. Un lecteur sceptique — et un client de
              * boucherie en ligne l'est — ne peut pas distinguer une vraie
              * pratique d'un argument commercial. Les deux mènent désormais à
              * la page qui explique la pratique, pas à une promesse. */}
            <ul className="flex flex-wrap items-center gap-x-5 gap-y-1">
              <li>
                <TrustLink trust="paiement" variant="block" className="text-lin-200 decoration-lin-50/40">
                  Paiement 3-D Secure
                </TrustLink>
              </li>
              <li>
                <TrustLink trust="froid" variant="block" className="text-lin-200 decoration-lin-50/40">
                  Chaîne du froid contrôlée
                </TrustLink>
              </li>
              <li>
                <TrustLink trust="avis" variant="block" className="text-lin-200 decoration-lin-50/40">
                  Comment nos avis sont vérifiés
                </TrustLink>
              </li>
            </ul>
          </div>

          {/* Médiation de la consommation — art. R. 616-1 du Code de la
            * consommation : le professionnel doit rendre accessibles le nom,
            * l'adresse postale **et** l'adresse électronique du médiateur, ainsi
            * que l'adresse de son site. « Médiateur : CM2C » ne remplissait
            * aucune des trois. */}
          <div className="mt-5 rounded-md border border-lin-50/10 px-4 py-3">
            <p className="text-small font-semibold text-laiton-300">Médiation de la consommation</p>
            <p className="mt-1 max-w-[78ch] text-small leading-relaxed text-lin-200">
              En cas de litige que nous n'aurions pas résolu, vous pouvez saisir gratuitement le médiateur de la consommation
              <abbr title="Centre de Médiation de la Consommation de Conciliateurs de Justice" className="no-underline"> CM2C</abbr> :
              14 rue Saint-Jean, 75017 Paris —{" "}
              <a
                href="https://www.cm2c.net"
                data-lexc44="footer-link"
                className="footer-link text-lin-200 underline decoration-lin-50/30 underline-offset-2 hover:text-laiton-300"
                rel="noreferrer noopener"
                target="_blank"
              >
                cm2c.net
              </a>{" "}
              —{" "}
              <a
                href="mailto:cm2c@cm2c.net"
                data-lexc44="footer-link"
                className="footer-link text-lin-200 underline decoration-lin-50/30 underline-offset-2 hover:text-laiton-300"
              >
                cm2c@cm2c.net
              </a>
              . Ses litiges de compétence : la vente de produits frais au détail, en boutique comme à distance, en France.
            </p>
            <p className="mt-1.5 max-w-[78ch] text-small leading-relaxed text-lin-200">
              La plateforme européenne de règlement en ligne des litiges reste disponible :{" "}
              <a
                href="https://ec.europa.eu/consumers/odr"
                /* L'adresse ne se coupe pas d'elle-même : « ec.europa.eu/consumers/odr »
                 * est un seul « mot » de 25 caractères sans espace. Mesuré à
                 * 320 px en confort 150 % : 287 px de large, soit 28 px de
                 * débordement de page à lui seul.
                 *
                 * `[overflow-wrap:anywhere]` plutôt que `break-all` : le
                 * navigateur ne coupe que s'il n'a pas le choix, et coupe au
                 * meilleur endroit. Au-delà de 320 px, l'adresse tient sur une
                 * ligne et rien ne change. */
                data-lexc44="footer-link"
                className="footer-link text-lin-200 underline decoration-lin-50/30 underline-offset-2 [overflow-wrap:anywhere] hover:text-laiton-300"
                rel="noreferrer noopener"
                target="_blank"
              >
                ec.europa.eu/consumers/odr
              </a>
              .
            </p>
          </div>
          <p className="measure mt-3 text-caption leading-relaxed text-lin-200">
            Les produits frais sont exclus du droit de rétractation de 14 jours (article L221-28 du Code de la
            consommation). Les conditions d'annulation et d'arrhes sont détaillées dans nos{" "}
            <Link href="/cgv" className="tap underline underline-offset-2 hover:text-lin-50">
              conditions générales de vente
            </Link>
            . L'abus d'alcool est dangereux pour la santé.
          </p>
        </div>
      </div>
    </footer>
  );
}
