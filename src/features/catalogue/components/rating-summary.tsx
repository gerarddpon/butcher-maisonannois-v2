import Link from "next/link";
import type { ReviewSummary } from "@/services/review-service";

/* ─────────────────────────────────────────────────────────────────────────
 * SYNTHÈSE DES AVIS — PRD-05
 *
 * Le défaut que cette pièce corrige est une question de confiance : la fiche
 * annonçait « 4,9/5 · 312 avis » et n'en montrait que deux, sans dire ce
 * qu'elle montrait. Un chiffre flatteur qu'on ne peut pas vérifier n'est pas
 * une preuve, c'est une affirmation.
 *
 * D'où trois partis pris.
 *
 * 1. **La distribution est calculée par le service d'avis, sur les avis
 *    eux-mêmes** (`reviewService`), et non déduite de la note moyenne. Elle
 *    décrit donc toujours exactement ce qu'elle prétend décrire : cinq barres
 *    dont la somme fait le nombre d'avis, pas une jolie courbe plausible.
 *
 * 2. **Le décompte affiché est celui des avis reçus.** `summary.count` sort
 *    du même tableau que les barres. L'écart entre ce nombre et celui du
 *    produit — `ratings.count`, qui inclut les avis non publiés — est dit à
 *    haute voix quand il existe, au lieu d'être lissé. C'est P1 : l'incertitude
 *    est dite. Un auditeur avait compté 312 avis annoncés pour 2 publiés ; la
 *    réponse n'est pas de masquer les 312, c'est de nommer les deux.
 *
 * 3. **Chaque barre mène quelque part.** Une distribution qu'on ne peut pas
 *    explorer est une décoration : cliquer sur « 3 étoiles » filtre la liste
 *    des avis. Sur une place de marché, c'est ce que fait tout le monde, et
 *    pour une raison : le client qui vérifie cherche justement les mauvaises
 *    notes.
 * ───────────────────────────────────────────────────────────────────────── */

export function RatingSummary({
  summary,
  productCount,
  href,
}: {
  summary: ReviewSummary;
  /** Nombre d'avis annoncé sur la fiche produit (`ratings.count`), s'il diffère. */
  productCount?: number;
  /** Lien vers la page complète, avec ancre sur la liste. */
  href: string;
}) {
  const { average, count, distribution, verifiedPercent } = summary;
  const ecart = typeof productCount === "number" && productCount > count;

  return (
    <div className="grid gap-6 sm:grid-cols-[minmax(0,11rem)_minmax(0,1fr)] sm:gap-8">
      {/* ── Le chiffre, en grand ────────────────────────────────────────── */}
      <div className="flex flex-col items-start gap-1 border-lin-200 sm:border-r sm:pr-6">
        <p className="flex items-baseline gap-1">
          <span className="font-serif text-[2.75rem] leading-none tabular-nums text-ardoise-900">
            {average.toLocaleString("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}
          </span>
          <span className="text-small text-ardoise-500">/ 5</span>
        </p>
        <Stars average={average} />
        <p className="mt-1 text-caption tabular-nums text-ardoise-600">
          {count} avis publié{count > 1 ? "s" : ""}
        </p>
        {verifiedPercent > 0 && (
          <p className="text-caption text-ardoise-500">{verifiedPercent} % vérifiés après commande</p>
        )}
        {ecart && (
          /* ── L'écart, nommé sans ambiguïté ──────────────────────────────
           * Une première version disait « 312 notes au total, dont 11
           * commentaires publiés sur cette page ». Lu sous « 4,3 / 5 », on
           * comprend que la moyenne porte sur 312 notes — elle porte sur 11.
           * C'est précisément le genre de phrase qui a l'air honnête et qui
           * laisse croire autre chose.
           *
           * On nomme donc chaque nombre par ce qu'il EST, et la moyenne est
           * rattachée explicitement à sa population. L'écart n'est pas passé
           * sous silence, il est qualifié : des notes sans commentaire. */
          <p className="mt-1 text-caption leading-snug text-ardoise-500">
            Cette moyenne porte sur les {count} commentaires publiés. La Maison compte{" "}
            {productCount} notes en tout : les {productCount - count} autres n&apos;ont pas de
            commentaire, et elles sont dans la moyenne affichée sur la fiche.
          </p>
        )}
      </div>

      {/* ── Les barres, de 5 à 1 ────────────────────────────────────────── */}
      <div className="min-w-0">
        <ul className="space-y-1.5">
          {[5, 4, 3, 2, 1].map((etoile) => {
            const index = etoile - 1;
            const nombre = distribution.stars[index];
            const part = distribution.percents[index];
            return (
              <li key={etoile}>
                <Link
                  href={`${href}?etoiles=${etoile}#avis-liste`}
                  /* ── Le nom accessible, dit autrement ───────────────────
                   * Un `aria-label` bavard (« 5 étoiles : 0 avis, 0 % ») ne
                   * peut pas convenir ici : le critère 2.5.3 exige que le nom
                   * CONTIENNE le texte visible mot pour mot, et l'étoile est
                   * décorative donc absente du texte visible. Toute
                   * reformulation échoue — vérifié trois fois avec axe.
                   *
                   * On laisse donc le nom se construire à partir du contenu,
                   * en préfixant une glose lue seulement : « 5 étoiles :
                   * 0 avis, 0 % » puis le texte visible « 5 ★ 0 0 % ».
                   * Le nom contient le visible, la valeur reste explicite,
                   * et rien n'est caché à qui regarde. */
                  className="group flex min-h-11 items-center gap-2.5 rounded-xs px-1 -mx-1 transition-colors hover:bg-lin-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700"
                >
                  <span className="sr-only">
                    {etoile} étoile{etoile > 1 ? "s" : ""} : {nombre} avis, {part} % —{" "}
                  </span>
                  <span className="flex w-11 shrink-0 items-center gap-0.5 tabular-nums text-caption text-ardoise-600">
                    {etoile}
                    <span aria-hidden="true" className="text-laiton-500">★</span>
                  </span>
                  <span
                    aria-hidden="true"
                    className="relative h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-lin-200"
                  >
                    <span
                      className="absolute inset-y-0 left-0 rounded-full bg-laiton-500 transition-[width] duration-300 ease-[var(--ease-artisan)] group-hover:bg-laiton-600"
                      style={{ width: `${part}%` }}
                    />
                  </span>
                  {/* Largeurs fixes seulement à partir de `sm` : `w-14` et
                   * `w-10` valent 84 et 60 px en confort 150 %, pour un
                   * contenu de 15 et 45 px. C'est ce surdimensionnement qui
                   * poussait la ligne de 25 px hors de l'écran. En dessous, les
                   * chiffres prennent leur largeur naturelle et restent alignés
                   * à droite, en chiffres tabulaires. */}
                  <span className="shrink-0 whitespace-nowrap text-right tabular-nums text-caption text-ardoise-600 sm:w-14">
                    {nombre}
                  </span>
                  <span className="shrink-0 whitespace-nowrap text-right tabular-nums text-caption text-ardoise-400 sm:w-10">
                    {part} %
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>

        <p className="mt-2 text-caption leading-snug text-ardoise-500">
          Chaque ligne ouvre les avis de cette note — les plus sévères sont aussi lisibles que les
          meilleures.
        </p>
      </div>
    </div>
  );
}

/** Étoiles pleines, vides, et **demi-étoiles**. Jamais seules : le chiffre les
 *  accompagne toujours — une note en étoiles n'est pas une donnée lisible pour
 *  qui ne voit pas les étoiles.
 *
 *  La demi-étoile n'est pas un ornement. Mesure : 4,3 arrondi donnait quatre
 *  étoiles PLEINES, donc l'image disait « 4 » sous un chiffre disant « 4,3 ».
 *  À l'inverse 4,9 arrondi à 5 fait disparaître la critique moyenne. On
 *  découpe donc au quart de point : `>= n - 0.25` = pleine, `>= n - 0.75` =
 *  demie, sinon vide. 4,3 → 4 pleines + 1 demie. 4,0 → 4 pleines. 4,9 → 5. */
export function Stars({ average, size = 14 }: { average: number; size?: number }) {
  return (
    <span className="flex items-center gap-0.5" aria-hidden="true">
      {[1, 2, 3, 4, 5].map((n) => {
        const pleine = average >= n - 0.25;
        const demie = !pleine && average >= n - 0.75;
        return (
          <svg key={n} width={size} height={size} viewBox="0 0 12 12" className="shrink-0">
            {/* La moitié se dessine par un dégradé sur le tracé, pas par une
             *  seconde forme : une seule étoile, deux remplissages. */}
            {demie && (
              /* Couleurs littérales, pas `currentColor` : un arrêt de dégradé
               *  ne reçoit pas la couleur du texte, et `className` sur un
               *  `<stop>` n'a aucun effet. Les deux valeurs sont celles des
               *  jetons `--color-laiton-500` et `--color-lin-300`, citées ici
               *  parce qu'un SVG inline ne lit pas les variables CSS de
               *  Tailwind à travers un attribut de remplissage. */
              <defs>
                <linearGradient id={`demi-${size}-${n}`} x1="0" x2="1" y1="0" y2="0">
                  <stop offset="50%" stopColor="#b08d57" />
                  <stop offset="50%" stopColor="#d5cab6" />
                </linearGradient>
              </defs>
            )}
            <path
              d="M6 1l1.4 2.9 3.1.4-2.3 2.2.6 3.1L6 8.2 3.2 9.6l.6-3.1L1.5 4.3l3.1-.4L6 1z"
              fill={demie ? `url(#demi-${size}-${n})` : "currentColor"}
              className={pleine ? "text-laiton-500" : demie ? "" : "text-lin-300"}
            />
          </svg>
        );
      })}
    </span>
  );
}
