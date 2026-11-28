import type { Metadata } from "next";
import Link from "next/link";
import { env } from "@/core/config/env";
import { fulfilmentService } from "@/services/fulfilment-service";
import { openingSentence } from "@/core/rules/hours";

export const metadata: Metadata = {
  title: "Aide pour les quantités",
  description:
    "Combien de viande pour huit, douze ou trente personnes ? Les quantités conseillées de la Maison Annois, pièce par pièce, et le calcul qui va avec.",
};

/* « Aide pour les quantités » ne promet plus de configurateur ni de rappel
 * sous deux heures : la Maison n'a pas d'outil de suivi pour cela, et une
 * promesse qu'on ne tient pas coûte plus cher qu'une page modeste.
 *
 * Ce que la page fait vraiment, et qui est utile : elle répond à la question
 * qu'on pose au comptoir (« combien de kilos pour douze ? ») avec les repères
 * de la maison, elle renvoie vers le calcul automatique de chaque fiche, et
 * elle donne le téléphone — le seul canal où un boucher répond réellement.
 *
 * Elle s'appelait « Conseiller repas » et figurait au menu principal : c'était
 * promettre un service, pas une information. */

const steps = [
  {
    title: "Vous nous dites l'essentiel",
    detail:
      "Nombre de convives, plat visé, budget indicatif, et s'il reste des pièces au congélateur. Trois lignes suffisent.",
  },
  {
    title: "La fiche produit fait le calcul",
    detail:
      "Sur chaque pièce, le sélecteur de quantité demande le nombre de convives et l'appétit, puis affiche le poids estimé et le prix. Rien à retenir de tête.",
  },
  {
    title: "Si le cas est particulier, on décroche",
    detail:
      "Une pièce d'exception, un méchoui, un repas sans sel : appelez le comptoir. Un boucher décroche sur les horaires publiés — dimanche matin compris à Sannois.",
  },
];

/* Une seule source pour les deux présentations : le tableau et les cartes
 * lisent la même liste. Deux copies auraient divergé à la première correction
 * de grammage. */
const quantites = [
  { piece: "Rôti, côte, entrecôte", normal: "250 g", gros: "320 g", leger: "200 g" },
  { piece: "Épaule, gigot, jambon", normal: "200 g", gros: "260 g", leger: "160 g" },
  { piece: "Saucisses, merguez, brochettes", normal: "180 g", gros: "240 g", leger: "140 g" },
  { piece: "Volaille avec os", normal: "350 g", gros: "450 g", leger: "280 g" },
] as const;

export default async function Page() {
  const hoursLabel = openingSentence(await fulfilmentService.getStores());

  return (
    <div className="shell py-12 lg:py-16">
      <header className="max-w-[46rem] border-b border-lin-200 pb-7">
        <p className="overline text-bordeaux-700">Aide pour les quantités</p>
        <h1 className="mt-2.5 font-serif text-h1 leading-tight text-ardoise-900">
          Combien de viande pour votre table&nbsp;?
        </h1>
        <p className="measure mt-3 text-lead leading-relaxed text-ardoise-600">
          C'est la question qu'on nous pose le plus au comptoir, et la plus difficile à trancher seul : un méchoui pour
          trente, un rôti pour huit dont deux enfants, une côte de bœuf pour quatre avec des gros appétits. Voici les
          repères de la maison — puis, sur chaque fiche, un sélecteur qui calcule le poids et le prix pour votre table.
        </p>
      </header>

      {/* Même défaut que la fiche produit, même remède : sans gabarit en base,
           * la colonne implicite en `auto` ne descend pas sous son contenu, et
           * le tableau des repères poussait 135 px hors de l'écran. */}
      <div className="mt-10 grid grid-cols-[minmax(0,1fr)] gap-10 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)] lg:gap-16">
        <div>
          {/* Tableau des repères : quatre familles, trois régimes. Un tableau
            * plutôt qu'une prose, parce qu'on vient y chercher un chiffre. */}
          <h2 className="text-h4 leading-snug text-ardoise-900">Les repères de la maison</h2>
          <p className="measure-tight mt-1.5 text-small leading-relaxed text-ardoise-600">
            Poids cru, par personne, avant cuisson. Pour les enfants, comptez une demi-part ; pour un repas unique et
            généreux, prenez le haut de la fourchette.
          </p>
          {/*
            * Deux présentations, une seule source de données.
            *
            * Le tableau à quatre colonnes mesurait 387 px pour 330 disponibles
            * à 150 %, dans un conteneur `overflow-hidden` : la colonne « Repas
            * léger » n'était pas coupée au bord, elle était INATTEIGNABLE —
            * aucune barre de défilement, aucun moyen de la lire. Ce n'est pas
            * une gêne de confort, c'est une information retirée au lecteur.
            *
            * Au-dessus de 640 px, le tableau reste le bon outil : on compare
            * des colonnes. En dessous, chaque pièce devient une carte où les
            * trois appétits se lisent en lignes.
            */}
          <div className="mt-4 overflow-hidden rounded-md border border-lin-300 max-sm:hidden">
            <table className="w-full border-collapse text-small">
              <caption className="sr-only">
                Quantités conseillées par personne, en grammes, selon la pièce et l&apos;appétit
              </caption>
              <thead>
                <tr className="bg-lin-100 text-ardoise-800">
                  <th scope="col" className="px-3 py-2.5 text-left font-semibold">La pièce</th>
                  <th scope="col" className="px-2 py-2.5 text-right font-semibold">Normal</th>
                  <th scope="col" className="px-2 py-2.5 text-right font-semibold">Gros appétit</th>
                  <th scope="col" className="px-2 py-2.5 text-right font-semibold">Repas léger</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-lin-200">
                {quantites.map((row) => (
                  <tr key={row.piece}>
                    <th scope="row" className="px-3 py-2.5 text-left font-medium text-ardoise-900">{row.piece}</th>
                    <td className="px-2 py-2.5 text-right tabular-nums text-ardoise-700">{row.normal}</td>
                    <td className="px-2 py-2.5 text-right tabular-nums text-ardoise-700">{row.gros}</td>
                    <td className="px-2 py-2.5 text-right tabular-nums text-ardoise-700">{row.leger}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="mt-4 space-y-3 sm:hidden">
            {quantites.map((row) => (
              <li key={row.piece} className="rounded-md border border-lin-300 p-4">
                <p className="text-small font-semibold text-ardoise-900">{row.piece}</p>
                <dl className="mt-2 space-y-1">
                  {[
                    ["Normal", row.normal],
                    ["Gros appétit", row.gros],
                    ["Repas léger", row.leger],
                  ].map(([label, valeur]) => (
                    <div key={label} className="flex items-baseline justify-between gap-4">
                      <dt className="text-small text-ardoise-600">{label}</dt>
                      <dd className="text-small font-medium tabular-nums text-ardoise-900">{valeur}</dd>
                    </div>
                  ))}
                </dl>
              </li>
            ))}
          </ul>
          <p className="mt-2.5 text-caption leading-relaxed text-ardoise-500">
            Sur la volaille, le poids inclut l&apos;os : comptez un tiers de plus que pour une pièce désossée.
          </p>

          <h2 className="mt-8 text-h4 leading-snug text-ardoise-900">Comment on procède</h2>
          <ol className="mt-2 space-y-0">

          {steps.map((step, index) => (
            <li key={step.title} className="flex gap-5 border-t border-lin-200 py-6 first:border-t-0 first:pt-0">
              <span
                aria-hidden="true"
                className="ordinal shrink-0 pt-1 text-h3 leading-none text-laiton-600"
              >
                {String(index + 1).padStart(2, "0")}
              </span>
              <div>
                <h2 className="text-h4 leading-snug text-ardoise-900">{step.title}</h2>
                <p className="measure-tight mt-1 text-small leading-relaxed text-ardoise-600">{step.detail}</p>
              </div>
            </li>
          ))}
          </ol>
        </div>

        <aside className="zone-block p-6">
          <p className="text-small font-semibold tracking-[0.02em] text-ardoise-400">
            Joindre un boucher
          </p>
          <a
            href={`tel:${env.brand.phone.replace(/\s/g, "")}`}
            /* XDS-04 — le numéro était noir, sans filet, et ne se soulignait
             * qu'au survol. Sur un téléphone il n'y a pas de survol : rien
             * ne disait que ce nombre s'appelle. L'affordance est désormais
             * au repos (filet permanent, plus épais au survol), et le survol
             * n'est plus qu'un enrichissement. */
            className="mt-2.5 inline-flex min-h-11 items-center text-h3 tabular-nums text-ardoise-900 underline decoration-lin-400 decoration-1 underline-offset-4 transition-[text-decoration-color,text-decoration-thickness] hover:decoration-ardoise-900 hover:decoration-2"
          >
            {env.brand.phone}
          </a>
          <p className="mt-1 text-small text-ardoise-600">{hoursLabel}.</p>
          <p className="mt-5 border-t border-lin-300/60 pt-4 text-caption leading-relaxed text-ardoise-600">
            Le comptoir de Sannois prend l'appel, et passe la question au boucher de l'atelier si besoin. En pleine
            saison (fin décembre, mai-juin pour les méchouis), comptez plutôt le matin.
          </p>
          <Link
            href="/boutique"
            className="press mt-5 inline-flex h-12 items-center rounded-pill border border-lin-400 bg-white px-5 text-small font-medium text-ardoise-900 transition-colors hover:border-ardoise-900"
          >
            Voir les rayons en attendant
          </Link>
        </aside>
      </div>

      <p className="mt-12 border-t border-lin-200 pt-5 text-caption text-ardoise-500">
        Pas le temps d'appeler ? Les quantités conseillées sont indiquées sur chaque fiche, et le sélecteur de portion
        calcule le poids et le prix pour votre nombre de convives.{" "}
        <Link href="/boutique" className="link-action font-medium text-ardoise-900 underline underline-offset-4">
          Parcourir la boutique
        </Link>
      </p>
    </div>
  );
}
