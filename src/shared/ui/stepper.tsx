"use client";

import * as React from "react";
import { cn } from "@/shared/lib/cn";

/* ──────────────────────────────────────────────────────────────────────────
 * STEPPER — LE MÊME « − n + » PARTOUT, AVEC DES HAUTEURS PAR CONTEXTE.
 *
 * Constat de la recette : sur la fiche produit le compteur était à angles
 * droits, dans le panier il était en pilule, dans le mini-panier il avait des
 * pastilles de 36 px sans saisie directe. Trois formes pour un seul contrôle.
 *
 * Décision : une seule forme (rayon de contrôle, bordure `lin-300`, saisie
 * directe au centre), et **trois tailles** — la taille est un choix de
 * contexte, pas un composant de plus :
 *
 *   `lg`  48 px — fiche produit, le contrôle le plus engageant de la page.
 *   `md`  44 px — défaut, cible tactile pleine.
 *   `sm`  36 px — panier, mini-panier, listes : discret sans être illisible.
 *
 * La bordure n'est plus `lin-400` (3,2:1, franche) mais `lin-300` : assez
 * pour délimiter le contrôle (le fond blanc fait le reste), assez doux pour
 * ne pas dessiner une boîte noire dans une ligne de panier. Le focus reste à
 * 2 px bordeaux — c'est lui qui porte la visibilité, pas la bordure.
 * ──────────────────────────────────────────────────────────────────────── */

export type StepperSize = "xs" | "sm" | "md" | "lg";

/* Hauteurs (point 1.4 et 8 de la recette) : environ 44 px sur la fiche
 * produit, plus compact dans le panier et le tiroir. On exprime en `rem` pour
 * que les trois crans suivent le confort de lecture de l'utilisateur (le site
 * propose trois tailles de texte) au lieu de rester figés en pixels. */
const SIZES: Record<StepperSize, { button: string; field: string; text: string }> = {
  xs: { button: "size-8", field: "h-8", text: "text-caption" },
  sm: { button: "size-9", field: "h-9", text: "text-small" },
  md: { button: "size-11", field: "h-11", text: "text-body" },
  lg: { button: "size-11", field: "h-11", text: "text-body" },
};

export function Stepper({
  value,
  onChange,
  min = 1,
  max = 99,
  step = 1,
  label,
  unit = "",
  decrementLabel = "Diminuer",
  incrementLabel = "Augmenter",
  size = "md",
  inputWidth = "w-12",
}: {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  label: string;
  unit?: string;
  decrementLabel?: string;
  incrementLabel?: string;
  size?: StepperSize;
  inputWidth?: string;
}) {
  const [draft, setDraft] = React.useState(String(value));
  React.useEffect(() => setDraft(String(value)), [value]);

  const clamp = (n: number) => Math.min(max, Math.max(min, n));
  const commit = (raw: string) => {
    const parsed = Number(raw.replace(",", "."));
    if (Number.isFinite(parsed)) onChange(clamp(parsed));
    else setDraft(String(value));
  };

  const sizing = SIZES[size];

  return (
    <div className="inline-flex items-center rounded-control border border-lin-300 bg-white transition-colors focus-within:border-ardoise-500">
      <button
        type="button"
        aria-label={decrementLabel}
        disabled={value <= min}
        onClick={() => onChange(clamp(value - step))}
        className={cn(
          sizing.button,
          "flex cursor-pointer items-center justify-center rounded-l-[var(--radius-control)] text-ardoise-600 transition-colors hover:bg-lin-100 hover:text-ardoise-900 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-bordeaux-700 disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:bg-transparent",
        )}
      >
        <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
          <path d="M3 8h10" />
        </svg>
      </button>
      <input
        aria-label={label}
        /* `role="spinbutton"` — et non plus un champ texte nu. C'est le seul
         * rôle qui autorise `aria-valuemin`/`aria-valuemax`/`aria-valuenow` ;
         * sans lui, ces trois attributs sont interdits (`aria-allowed-attr`,
         * relevé sur les fiches produit). Le comportement clavier attendu d'un
         * spinbutton (flèches haut/bas pour incrémenter) est déjà implémenté
         * plus bas : le rôle décrit donc exactement ce que fait le champ. */
        role="spinbutton"
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        /* F-19 : l'audit demandait `type="number"`. C'est le seul point où je
         * ne le suis pas — les flèches natives mesurent 12 px (sous le seuil
         * de 24 px du critère 2.5.8) et la molette modifie la valeur pendant
         * le défilement, ce qui est exactement le bug à éviter sur un champ
         * de quantité. On déclare donc la plage et le pas, qui sont les
         * informations réellement utiles au lecteur d'écran. */
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={() => commit(draft)}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            commit(draft);
          }
          if (event.key === "ArrowUp") {
            event.preventDefault();
            onChange(clamp(value + step));
          }
          if (event.key === "ArrowDown") {
            event.preventDefault();
            onChange(clamp(value - step));
          }
        }}
        className={cn(
          "border-x border-lin-200 bg-transparent text-center font-semibold tabular-nums text-ardoise-900 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-bordeaux-700",
          sizing.field,
          sizing.text,
          inputWidth,
        )}
      />
      <button
        type="button"
        aria-label={incrementLabel}
        disabled={value >= max}
        onClick={() => onChange(clamp(value + step))}
        className={cn(
          sizing.button,
          "flex cursor-pointer items-center justify-center rounded-r-[var(--radius-control)] text-ardoise-600 transition-colors hover:bg-lin-100 hover:text-ardoise-900 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-bordeaux-700 disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:bg-transparent",
        )}
      >
        <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
          <path d="M8 3v10M3 8h10" />
        </svg>
      </button>
      {unit && <span className="pr-2 text-small text-ardoise-500">{unit}</span>}
    </div>
  );
}
