"use client";

import * as React from "react";
import { cn } from "@/shared/lib/cn";

/* ──────────────────────────────────────────────────────────────────────────
 * CURSEUR DE POIDS — natif, donc accessible au clavier par construction
 * (flèches = pas, PageUp/Down = accroisse, Home/End = bornes).
 *
 * CE QUI A CHANGÉ (bug de glissement signalé en revue)
 * ① Le remplissage de la piste n'est plus un `background` en ligne. Il est
 *    piloté par une seule variable CSS (`--slider-fill`) posée sur l'élément :
 *    React ne recompose plus un raccourci `background`/`backgroundSize` à
 *    chaque re-rendu (il avertissait « conflicting property » des dizaines de
 *    fois par geste), et un navigateur ne peut plus peindre la piste à moitié.
 * ② La valeur affichée est **bornée et alignée sur le pas** à l'entrée : un
 *    glissement ne peut plus produire 3 617 g quand le pas est de 50, ni une
 *    valeur hors bornes. La valeur envoyée au parent est toujours valide —
 *    c'est ce qui garantissait la désynchronisation possible entre le curseur,
 *    le champ en grammes, le prix et les portions affichées.
 * ③ Le champ « grammes » et le curseur partagent la même source : plus de
 *    saut au retour du clavier.
 * ──────────────────────────────────────────────────────────────────────── */

/** Ramène une valeur brute dans les bornes **et** sur le pas du curseur.
 *
 *  Deux cas limites traités, tous deux rencontrés en recette :
 *  · `step` nul ou négatif (donnée de rayon incomplète) → division par zéro,
 *    valeur `NaN`, curseur figé et prix vide ;
 *  · lorsque l'intervalle n'est pas un multiple du pas, `min + n*step` dépasse
 *    `max` sur le dernier cran, et le bornage final renvoyait une valeur HORS
 *    pas (donc refusée par le champ frère). On arrondit vers le bas au dernier
 *    cran valide. */
export function snapToStep(raw: number, min: number, max: number, step: number): number {
  const safeStep = Number.isFinite(step) && step > 0 ? step : 1;
  const lo = Number.isFinite(min) ? min : 0;
  const hi = Number.isFinite(max) && max > lo ? max : lo;
  const value = Number.isFinite(raw) ? raw : lo;
  const clamped = Math.min(hi, Math.max(lo, value));
  /* Arrondi au cran le PLUS PROCHE (un arrondi vers le bas ferait coller la
   * valeur sous le doigt pendant le glissement), puis recul d'un cran si le
   * dernier cran dépasse la borne haute. */
  let snapped = lo + Math.round((clamped - lo) / safeStep) * safeStep;
  if (snapped > hi) snapped -= safeStep;
  return Math.max(lo, snapped);
}

export function WeightSlider({
  id,
  min,
  max,
  step,
  value,
  onChange,
  snapPoints = [],
  valueText,
  label,
  invalid,
}: {
  id: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (value: number) => void;
  snapPoints?: number[];
  valueText: string;
  label: string;
  invalid?: boolean;
}) {
  /* On normalise à l'affichage : si le parent envoie une valeur hors bornes
   * (ou hors pas, parce qu'elle vient du champ libre), la piste et la position
   * du bouton restent cohérentes. */
  const safeValue = snapToStep(value, min, max, step);
  const percent = max > min ? ((safeValue - min) / (max - min)) * 100 : 0;

  return (
    <div className="w-full">
      <input
        id={id}
        type="range"
        aria-label={label}
        aria-valuetext={valueText}
        aria-invalid={invalid || undefined}
        min={min}
        max={max}
        step={step}
        value={safeValue}
        onChange={(event) => onChange(snapToStep(Number(event.target.value), min, max, step))}
        /* Une seule propriété personnalisée : React la met à jour sans
         * jamais entrer en conflit avec un raccourci CSS. */
        style={{ ["--slider-fill" as string]: `${percent}%` }}
        className="weight-slider h-12 w-full cursor-pointer appearance-none bg-transparent"
      />
      {snapPoints.length > 0 && (
        <div className="-mt-1 flex justify-between px-0.5" aria-hidden="true">
          {snapPoints.map((point) => (
            <button
              key={point}
              type="button"
              tabIndex={-1}
              onClick={() => onChange(snapToStep(point, min, max, step))}
              className={cn(
                "h-6 min-w-6 cursor-pointer text-2xs font-medium tabular-nums transition-colors",
                safeValue === point ? "text-bordeaux-700" : "text-ardoise-400 hover:text-ardoise-900",
              )}
              style={{ fontSize: "0.75rem" }}
            >
              {point >= 1000 ? `${point / 1000}kg` : `${point}g`}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
