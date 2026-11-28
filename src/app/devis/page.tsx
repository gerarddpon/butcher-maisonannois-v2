import type { Metadata } from "next";
import Link from "next/link";
import { env } from "@/core/config/env";
import { fulfilmentService } from "@/services/fulfilment-service";
import { DevisForm } from "@/features/content/devis-form";

export const metadata: Metadata = {
  title: "Demande de devis — grandes tables et méchouis",
  description:
    "Un méchoui, un buffet, une grande table : dites-nous la date, le nombre de convives et la pièce, nous rappelons sous deux heures ouvrées avec un devis.",
};

/**
 * `/devis` — la page de demande de devis.
 *
 * ── POURQUOI CETTE PAGE EXISTE ────────────────────────────────────────────
 * « Méchoui & Réceptions » pointait vers `/boutique/mechoui`, c'est-à-dire
 * vers un RAYON : un rayon se parcourt, il ne se demande pas. Or cette entrée
 * de menu ne vend pas une pièce, elle ouvre une conversation — une date, un
 * nombre de convives, un budget. Le formulaire existait déjà dans la bande
 * « Les grandes tables » de l'accueil, mais rien ne permettait de le
 * retrouver depuis le menu.
 *
 * Le rayon `/boutique/mechoui` N'EST PAS SUPPRIMÉ : il garde ses pièces, son
 * référencement et ses liens entrants. Seule l'entrée de navigation change de
 * destination. Une redirection `/boutique/mechoui` → `/devis` aurait cassé
 * les liens profonds vers les produits ; on préfère deux adresses justes à
 * une redirection commode.
 */
export default async function Page() {
  const stores = await fulfilmentService.getStores();

  return (
    <div className="shell py-[var(--section-y)]">
            {/* ── `grid-cols-1` EXPLICITE, et c'est tout le correctif ─────────────
       * La grille n'avait pas de colonne déclarée sous 1 024 px : elle héritait
       * donc de la piste implicite `auto`, dont le minimum est le CONTENU
       * MINIMAL. Or un `<select>` ne peut pas rétrécir sous la largeur de son
       * option la plus longue — « 15 à 20 personnes » — soit 312 px de champ
       * plus 12 px de rembourrage de chaque côté : 336 px de piste pour 260 px
       * disponibles. Mesuré à 320 px en confort 150 % : 50 px de débordement
       * de page, et les paragraphes SUIVAIENT la piste (336 px de large dans
       * un conteneur de 260) parce que leur largeur se mesurait sur elle.
       *
       * `grid-cols-1` vaut `minmax(0, 1fr)` : la piste prend la place
       * disponible et ignore le contenu. Le `<select>` reçoit alors 260 px,
       * ses options longues se tronquent à l'affichage (le libellé complet
       * reste dans la liste ouverte), et la page ne déborde plus. */}
      <div className="grid grid-cols-1 gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.85fr)] lg:gap-20">
        <div>
          <p className="overline">Sur devis</p>
          <h1 className="mt-3 max-w-[22ch] font-serif text-h1 leading-tight text-ardoise-900">
            Un méchoui pour trente, sans y penser.
          </h1>
          <p className="measure mt-5 text-body leading-relaxed text-ardoise-700">
            Agneau entier préparé et mariné vingt-quatre heures dans notre atelier, mis en broche le jour même. Nous
            calculons la quantité avec vous et nous vous rappelons pour le timing.
          </p>

          <dl className="mt-8 flex flex-wrap gap-x-12 gap-y-6 border-t border-lin-200 pt-8">
            {[
              { t: "À partir de", d: "149 €" },
              { t: "Convives", d: "8 à 30" },
              { t: "Délai", d: "72 h" },
              { t: "Réponse", d: "2 h ouvrées" },
            ].map((item) => (
              <div key={item.t}>
                <dt className="text-small font-semibold text-ardoise-500">{item.t}</dt>
                <dd className="mt-1 font-serif text-h3 text-ardoise-900">{item.d}</dd>
              </div>
            ))}
          </dl>

          <div className="mt-10 rounded-lg border border-lin-200 bg-lin-50 p-5">
            <p className="text-small font-semibold text-ardoise-900">Préférez le téléphone ?</p>
            <p className="mt-1 text-small leading-relaxed text-ardoise-600">
              Le comptoir répond du mardi au samedi. Pour une date proche, l'appel reste le plus rapide.
            </p>
            <a
              href={`tel:${env.brand.phone.replace(/\s/g, "")}`}
              className="mt-3 inline-flex min-h-11 items-center gap-2 text-small font-semibold text-ardoise-900 underline decoration-laiton-500 underline-offset-4 hover:text-bordeaux-700"
            >
              {env.brand.phone}
            </a>
          </div>
        </div>

        <div>
          <DevisForm stores={stores} />
          <p className="mt-4 text-caption leading-relaxed text-ardoise-500">
            Vos données servent uniquement à traiter cette demande. Aucun compte n'est nécessaire.
          </p>
        </div>
      </div>

      <p className="mt-14 border-t border-lin-200 pt-6 text-small text-ardoise-600">
        Vous cherchez plutôt une pièce à retirer cette semaine ?{" "}
        <Link href="/boutique" className="font-semibold text-ardoise-900 underline decoration-lin-400 underline-offset-4 hover:decoration-bordeaux-700">
          Le comptoir
        </Link>
        .
      </p>
    </div>
  );
}
