"use client";

import * as React from "react";
import { useFavorites } from "./favorites-store";
import { IconHeart } from "@/shared/ui/icons";
import { cn } from "@/shared/lib/cn";

/* Bouton « garder cette pièce ». Posé en haut du visuel produit, au-dessus de
 * la zone de clic de la carte. Le libellé accessible porte le nom du produit :
 * « Ajouter Côte de bœuf à mes favoris » — jamais un cœur muet. */
export function FavoriteButton({
  slug,
  name,
  className,
}: {
  slug: string;
  name: string;
  className?: string;
}) {
  const { has, toggle, pending, error } = useFavorites();
  const active = has(slug);

  return (
    <button
      type="button"
      aria-pressed={active}
      aria-label={active ? `Retirer ${name} de mes favoris` : `Garder ${name} dans mes favoris`}
      /* `aria-live` annonce le résultat : un cœur qui bascule sans un mot ne
       * dit rien à qui ne voit pas la couleur. */
      aria-live="polite"
      title={error ?? undefined}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        void toggle(slug);
      }}
      /* L'état se lit à trois signaux, pas à la seule couleur (WCAG 1.4.1) :
       * le remplissage du pictogramme, le fond teinté, et le libellé accessible
       * qui passe de « Garder » à « Retirer ». */
      className={cn(
        "relative z-10 flex size-11 items-center justify-center rounded-full border bg-white/90 text-ardoise-700 backdrop-blur-sm transition-[color,background-color,border-color,transform] duration-150 active:scale-95",
        "hover:border-ardoise-900 hover:text-ardoise-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700",
        active ? "border-bordeaux-700/30 bg-bordeaux-100/70 text-bordeaux-700" : "border-lin-200",
        pending && "opacity-80",
        className,
      )}
    >
      <IconHeart size={17} filled={active} />
    </button>
  );
}
