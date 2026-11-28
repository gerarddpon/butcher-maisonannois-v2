import type { Category } from "@/core/domain/catalog";
import { CategoryGrid } from "@/shared/components/category-grid";

/* Grille de rayons du comptoir — **identique à celle de l'accueil**
 * (Partie 3.3, révisée).
 *
 * ────────────────────────────────────────────────────────────────────────
 * CE QUI A CHANGÉ, ET POURQUOI LA PREMIÈRE RÉPONSE ÉTAIT LA MAUVAISE
 *
 * J'avais relevé un écart entre l'accueil (8 colonnes au-delà de 1 280 px) et
 * la boutique (4 colonnes), en mesurant qu'à 8 colonnes les tuiles tombent à
 * 129 px et que six descriptions sur huit se tronquent au bout de quinze
 * caractères (« Races à viande,… »). J'avais donc gardé 4 colonnes en
 * documentant l'écart.
 *
 * La Maison tranche autrement, et elle a raison : **c'est le sous-texte qui
 * était de trop, pas les 8 colonnes**. Une phrase de description ne peut pas
 * vivre dans 129 px — mais elle n'a pas à y vivre. L'accueil n'a jamais eu ce
 * problème parce qu'il affiche un compteur (« 9 pièces »), pas une phrase.
 *
 * Donc : la boutique adopte **exactement** l'accueil — 8 colonnes, texte
 * centré, nom sur une ligne avec ellipse, et le **nombre de pièces** en
 * sous-texte. La description du rayon reste disponible là où elle a la place
 * de se lire : le titre de la page rayon, le méga-menu, la page Boutique
 * elle-même. Elle n'a pas disparu, elle a cessé d'être écrasée.
 *
 * Bénéfice mesuré : la bande de rayons passe de deux lignes de texte à une,
 * donc ~19 px de hauteur verticale rendus par rangée.
 *
 * ────────────────────────────────────────────────────────────────────────
 * UNE SEULE SOURCE POUR LES DEUX ÉCRANS
 *
 * La liste était écrite deux fois — ici et dans `CategoryRail` — avec deux
 * jeux de classes qui ont divergé. Elle est maintenant dans
 * `CategoryGrid` (`shared/components/category-grid.tsx`), que les deux pages
 * consomment. Un palier de grille est une décision de mise en page, pas une
 * décision de route : le dupliquer, c'est garantir qu'il divergera de nouveau.
 */
export function AllCategoriesGrid({ categories }: { categories: Category[] }) {
  return <CategoryGrid categories={categories} />;
}
