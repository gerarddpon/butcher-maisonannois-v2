import type { Metadata } from "next";
import Link from "next/link";
import { PortalLink, PortalPage } from "@/portal/ui/kit";
import { env } from "@/core/config/env";

/* NAV-13 · La 404 **du portail**, et non celle de la vitrine.
 *
 * Ce fichier vit dans le groupe `(app)`, donc derrière `requireCustomer()` et
 * sous la coque : un client égaré garde son plan de compte, son bouton de menu
 * et sa déconnexion. C'est le point de la consigne — une page 404 ne doit pas
 * faire sortir du produit celui qui y est déjà entré.
 *
 * ── Ce que la 404 actuelle ne faisait pas ──
 * Elle fonctionnait (code 404, page utile), mais ses quatre propositions étaient
 * **commerciales** : Le comptoir, Méchoui, Nos boutiques, Questions fréquentes.
 * Justes pour un visiteur qui tombe sur un vieux lien ; inutiles pour un client
 * connecté qui a suivi une URL de son compte. Ce qu'il cherche n'est pas de la
 * viande — c'est sa commande, sa facture, ou son mot de passe.
 *
 * Les trois portes sont donc celles de la récupération, et dans cet ordre :
 *
 *   ① **Ses commandes** — l'entrée la plus fréquentée du compte, et celle dont
 *      une URL mal recopiée s'écarte le plus vite (`/account/orders/CMD-…`) ;
 *   ② **Ses factures** — le document qu'on venait télécharger ;
 *   ③ **Ses accès** — le cas où le lien menait à une page de sécurité.
 *
 * Et le téléphone, en dernier recours, avec sa cible tactile : sur une page
 * d'erreur, un numéro qu'on rate au pouce est pire que pas de numéro.
 *
 * Ce qui n'est **pas** proposé : pas de recherche produit (elle renverrait dans
 * la boutique, c'est-à-dire hors du compte), pas de bouton « retour » qui
 * échoue en boucle sur la même URL, pas d'excuse. Un fait, trois portes. */

export const metadata: Metadata = {
  title: "Page introuvable",
  robots: { index: false, follow: false },
};

const PORTES = [
  {
    href: "/account/orders",
    label: "Mes commandes",
    description: "L'avancement, le retrait prévu, le code et le solde de chaque commande.",
  },
  {
    href: "/account/documents",
    label: "Mes factures",
    description: "L'archive des documents, avec le détail et le XML structuré.",
  },
  {
    href: "/account/settings",
    label: "Compte et sécurité",
    description: "Mot de passe, double facteur, adresses de contact et déconnexion des appareils.",
  },
] as const;

export default function PortalNotFound() {
  const phoneHref = `tel:${env.brand.phone.replace(/\s/g, "")}`;

  return (
    <PortalPage
      eyebrow="Page introuvable"
      title="Cette adresse ne mène à rien dans votre compte"
      lead="Le lien est peut-être ancien, ou l'adresse a été recopiée par morceaux. Rien n'est perdu : vos commandes, vos documents et vos accès sont toujours là."
    >
      <div className="space-y-6">
        <section aria-labelledby="portes">
          <h2 id="portes" className="text-h3 text-ardoise-900">
            Reprendre là où vous en étiez
          </h2>
          <ul className="mt-3 divide-y divide-lin-200 rounded-lg border border-lin-200 bg-white">
            {PORTES.map((porte) => (
              <li key={porte.href}>
                <Link
                  href={porte.href}
                  /* 44 px de haut : ces trois lignes sont les seules issues de la
                   * page. Une cible d'urgence sous la taille tactile, sur une
                   * page d'erreur, ajoute un échec à un échec. */
                  className="flex min-h-11 flex-wrap items-baseline gap-x-2 gap-y-1 px-4 py-3 transition-colors hover:bg-lin-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-bordeaux-700"
                >
                  <span className="font-semibold text-ardoise-900">{porte.label}</span>
                  <span className="text-small text-ardoise-600">{porte.description}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="aide" className="space-y-2">
          <h2 id="aide" className="text-h3 text-ardoise-900">
            Si vous cherchiez autre chose
          </h2>
          <p className="measure text-small leading-relaxed text-ardoise-600">
            Le comptoir répond directement, sans formulaire. Dites le numéro de la commande si vous l'avez sous les
            yeux : nous retrouvons le reste.
          </p>
          <p>
            <a
              href={phoneHref}
              className="inline-flex min-h-11 items-center gap-2 font-semibold text-ardoise-900 underline decoration-laiton-500 decoration-1 underline-offset-4 transition-colors hover:text-bordeaux-700 hover:decoration-bordeaux-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700"
            >
              Appeler la boutique au {env.brand.phone}
            </a>
          </p>
        </section>

        <p className="text-small text-ardoise-600">
          Vous cherchiez la boutique plutôt que votre compte ?{" "}
          <PortalLink href="/boutique">Ouvrir le comptoir</PortalLink>
        </p>
      </div>
    </PortalPage>
  );
}
