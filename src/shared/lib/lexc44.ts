/**
 * `LEXC_44` — registre des exceptions à la cible tactile de 44 px.
 *
 * ── POURQUOI UN REGISTRE, ET PAS UN RÉGLAGE GLOBAL ────────────────────────
 * La règle des 44 px (WCAG 2.2, 2.5.8 « Target Size ») est une
 * RECOMMANDATION de confort, pas une obligation de conformité. Appliquée
 * mécaniquement partout, elle a produit l'inverse de ce qu'elle cherchait :
 * chaque lien de pied de page est descendu à 44 px de haut, et le pied de
 * page — qui doit se lire d'un coup d'œil, en colonnes serrées — est devenu
 * une liste aérée qu'on ne balaie plus.
 *
 * On ne désactive donc pas la règle : on nomme les exceptions, une par une,
 * avec leur raison et leur compensation. Une exception sans compensation
 * n'est pas une exception, c'est un défaut.
 *
 * ── CE QUE CE REGISTRE N'EST PAS ──────────────────────────────────────────
 * Ce n'est pas une liste d'excuses pour les contrôles importants. Tout ce
 * qui PEUT faire 44 px doit faire 44 px, même s'il n'en a pas l'air : la
 * zone active est alors agrandie par pseudo-élément sans changer la hauteur
 * visuelle (`.tap-zone` dans `globals.css`). C'est le cas par défaut, et il
 * ne demande aucune inscription ici.
 *
 * ── COMPENSATION EXIGÉE POUR CHAQUE ENTRÉE ────────────────────────────────
 *   1. `focus-visible` visible et non rogné (y compris dans une bande de
 *      36 px en `overflow: hidden` — le contour est alors tiré vers
 *      l'intérieur) ;
 *   2. `cursor: pointer` et un état de survol distinct ;
 *   3. accès clavier complet (Tab, Entrée) et libellé accessible ;
 *   4. soit un pseudo-élément qui étend la zone SANS toucher la mise en
 *      page, soit une distance inter-cibles suffisante pour qu'une erreur de
 *      visée reste sans conséquence.
 *
 * ── AUDIT ─────────────────────────────────────────────────────────────────
 * `scripts/audit-lexc44.cjs` lit ce registre et vérifie, page par page, que
 * chaque identifiant listé est réellement rendu plus petit que 44 px (sinon
 * l'entrée est périmée) et qu'aucun AUTRE contrôle interactif ne l'est
 * (sinon une exception manque au registre). Les deux erreurs sont aussi
 * graves l'une que l'autre.
 */

export type Lexc44Entry = {
  /** Identifiant stable, cherché tel quel dans le `data-lexc44` de l'élément. */
  id: string;
  /** Où l'élément apparaît, pour que l'audit et un relecteur le retrouvent. */
  surface: string;
  /** Hauteur réellement rendue, en px — 44 px n'est pas atteignable sans
   *  casser la composition, c'est le sens même de l'exception. */
  height: number;
  /** Pourquoi 44 px n'est pas possible ici. Factuel, pas défensif. */
  rationale: string;
  /** Ce qui rend l'exception acceptable pour un doigt et pour un clavier. */
  mitigation: string;
};

export const LEXC_44: readonly Lexc44Entry[] = [
  {
    id: "footer-link",
    surface: "Pied de page — toutes les colonnes de liens (site-footer.tsx)",
    /* 21,7 px n'est pas une coquille : c'est 14 px de corps avec une
     * interligne de 1,55, la valeur qui fait tenir les colonnes. Le registre
     * annonçait 28 px — la valeur visée, pas la valeur rendue. Un registre
     * qui annonce une cible qu'il n'atteint pas ne sert à rien : c'est la
     * mesure qui fait foi. */
    height: 22,
    rationale:
      "Le pied de page est une carte de visite, pas un formulaire : ses liens se lisent en colonnes serrées. " +
      "À 44 px chacun, les quatre colonnes doublent de hauteur et le pied de page occupe plus d'un écran de " +
      "téléphone, repoussant hors de vue l'adresse et les horaires, les deux informations qu'on y vient chercher.",
    mitigation:
      "Entreligne de 10 px (distance entre cibles adjacentes au-dessus du seuil de la 2.5.8), pseudo-élément " +
      "de 44 px de haut minimum qui porte la zone active sans peser sur la mise en page, cursor pointer, " +
      "état de survol, focus-visible non rogné, ordre de tabulation naturel.",
  },
  /* `topbar-link` a été retiré du registre : l'audit a montré qu'aucun
   * élément ne le porte. La barre de 36 px n'a qu'UN lien — le numéro de
   * téléphone — et c'est `topbar-phone` qui l'identifie. Garder une entrée
   * qu'aucune page ne rend, c'est exactement ce qu'un registre ne doit pas
   * faire : il se lirait comme une couverture qu'il n'offre pas. */
  {
    id: "topbar-phone",
    surface: "Barre de réassurance noire — numéro de téléphone",
    height: 36,
    rationale: "Même bande de 36 px. Le numéro est le premier élément de la barre et n'a aucun voisin immédiat.",
    mitigation:
      "Pseudo-élément de zone active à 44 px, contraste élevé sur le noir ardoise, lien tel: explicite.",
  },
  {
    id: "carousel-arrow",
    surface: "Rail « Les pièces qu'on nous demande » — flèches (featured-rail.tsx)",
    height: 40,
    rationale:
      "Les flèches sont posées sur le bord même des cartes produit. À 44 px, elles recouvriraient le " +
      "bouton « Ajouter » de la carte qu'elles chevauchent, et deux cibles adjacentes de sens opposé " +
      "finiraient collées l'une à l'autre.",
    mitigation:
      "40 px reste au-dessus du minimum de 24 px de la 2.5.8, les deux flèches sont séparées par la largeur " +
      "du rail, et le défilement natif (molette, trackpad, glissement, Tab) reste disponible : les flèches " +
      "sont un raccourci, jamais le seul moyen.",
  },
] as const;

/** Ensemble des identifiants, pour l'audit et les tests. */
export const LEXC_44_IDS: ReadonlySet<string> = new Set(LEXC_44.map((entry) => entry.id));

/** Cherche une entrée ; `undefined` si l'identifiant n'est pas au registre. */
export const lexc44 = (id: string): Lexc44Entry | undefined => LEXC_44.find((entry) => entry.id === id);
