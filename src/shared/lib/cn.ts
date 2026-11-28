import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

/**
 * Fusion de classes.
 * ────────────────────────────────────────────────────────────────────────────
 * `tailwind-merge` ne connaît pas l'échelle typographique de la maison
 * (`text-small`, `text-caption`, `text-h3`…) : il les range dans le groupe des
 * **couleurs de texte**, si bien que `text-lin-50` (la couleur d'un bouton
 * primaire) était supprimé au profit de `text-small` (sa taille). Résultat
 * mesuré par axe : un bouton bordeaux avec un texte ardoise, 2,34:1 — très en
 * dessous du 4,5:1 exigé.
 *
 * On déclare donc l'échelle comme groupe `font-size` : les deux familles
 * d'utilitaires cessent de se disputer la même place, et une classe de couleur
 * ne peut plus être avalée par une classe de taille.
 */

const TEXT_SCALE = ["display", "h1", "h2", "h3", "h4", "lead", "body", "small", "caption", "overline", "primary", "secondary"];

const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      "font-size": [{ text: TEXT_SCALE }],
    },
  },
});

export const cn = (...inputs: ClassValue[]): string => twMerge(clsx(inputs));
