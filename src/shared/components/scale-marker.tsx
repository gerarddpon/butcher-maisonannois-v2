"use client";

import * as React from "react";
import { cn } from "@/shared/lib/cn";
import { formatWeight } from "@/core/utils/format";

/**
 * REPÈRE D'ÉCHELLE — la réponse au « ça fait quelle taille ? ».
 *
 * Sur un produit vendu au poids, la photo ne dit rien de la taille réelle :
 * une côte de 1,2 kg et une côte de 1,8 kg se ressemblent sur un packshot.
 * Plutôt qu'un calque abstrait (jamais juste d'un écran à l'autre, et faux
 * dès que l'écran change de largeur), on affiche la mesure officielle de la
 * pièce de référence, superposée à la photo, avec une règle qui s'arrête
 * aux bords de l'image. La mesure vient du rayon (`Product.scale`), jamais
 * d'une valeur inventée dans le composant.
 */
export function ScaleMarker({
  lengthCm,
  thicknessCm,
  referenceGrams,
  className,
  tone = "light",
}: {
  lengthCm: number;
  thicknessCm?: number;
  referenceGrams?: number;
  className?: string;
  tone?: "light" | "dark";
}) {
  const dark = tone === "dark";
  return (
    <div
      className={cn(
        "pointer-events-none select-none",
        dark ? "text-lin-50" : "text-ardoise-800",
        className,
      )}
      aria-hidden="true"
    >
      {/* Cote de mesure : deux traits d'arrêt et un segment central. */}
      <div className={cn("flex items-center gap-1.5", dark ? "opacity-90" : "opacity-100")}>
        <span className={cn("h-2.5 w-px", dark ? "bg-lin-50/80" : "bg-ardoise-800/60")} />
        <span className={cn("h-px flex-1", dark ? "bg-lin-50/80" : "bg-ardoise-800/60")} />
        <span className={cn("h-2.5 w-px", dark ? "bg-lin-50/80" : "bg-ardoise-800/60")} />
      </div>

      <div className="mt-1.5 flex items-baseline gap-2">
        <span
          className={cn(
            "rounded-xs px-1.5 py-0.5 text-caption font-semibold tabular-nums backdrop-blur-sm",
            dark ? "bg-ardoise-900/55 text-lin-50" : "bg-white/85 text-ardoise-900",
          )}
        >
          {lengthCm} cm de long
        </span>
        {thicknessCm ? (
          <span
            className={cn(
              "rounded-xs px-1.5 py-0.5 text-caption font-medium tabular-nums backdrop-blur-sm",
              dark ? "bg-ardoise-900/55 text-lin-100" : "bg-white/85 text-ardoise-600",
            )}
          >
            {thicknessCm} cm d'épaisseur
          </span>
        ) : null}
      </div>

      {referenceGrams ? (
        <p
          className={cn(
            "mt-1 text-caption font-medium leading-snug",
            dark ? "text-lin-100/85" : "text-ardoise-500",
          )}
        >
          Repère : la pièce de référence pèse {formatWeight(referenceGrams)}.
        </p>
      ) : null}
    </div>
  );
}
