"use client";

import * as React from "react";
import type { FilterFacet } from "@/core/domain/catalog";
import { cn } from "@/shared/lib/cn";
import { formatEuros } from "@/core/utils/format";

/**
 * PANNEAU DE FACETTES — générique.
 *
 * Ce composant ne sait rien des rayons. Il reçoit des `FilterFacet` (calculées
 * par le service à partir des déclarations du rayon) et les rend :
 *   · `chips`   → puces à choix multiple, ou exclusif (format, abattage) ;
 *   · `range`   → bornes chiffrées (prix au kilo) ;
 *   · `slider`  → mesure ordinale (nombre de convives) ;
 *   · `toggle`  → un seul interrupteur (« préparé dans notre atelier »).
 *
 * Règles d'affichage :
 *   · une liste longue se replie après `collapsedValues`, avec un dépliant
 *     annoncé (« 4 valeurs de plus ») — jamais de liste tronquée muette ;
 *   · une valeur à 0 résultat reste affichée mais désactivée : on ne cache pas
 *     un choix qui existe dans le rayon, on dit qu'il ne donne rien ici ;
 *   · quand des filtres sont posés, le compteur devient « ce qui reste / ce
 *     que le rayon compte » (« 0 / 1 »). Il ne promet plus un nombre que le
 *     clic ne tiendra pas ;
 *   · les compteurs sont annoncés aux lecteurs d'écran (« 4 produits »).
 */
export type FacetState = {
  selected: Record<string, string[]>;
  ranges: Record<string, { min?: number; max?: number }>;
};

export function FacetPanel({
  facets,
  constants = [],
  state,
  onToggleValue,
  onRange,
  onReset,
  activeCount,
  className,
  only,
}: {
  facets: FilterFacet[];
  /** Clé de la seule facette à rendre — utilisé par la barre horizontale, qui
   *  ouvre un panneau par critère. Absent : tout le panneau. */
  only?: string;
  /** Facettes qui n'offrent aucun choix dans le périmètre courant : rendues
   *  comme constat, en bas du panneau, jamais comme filtre inopérant. */
  constants?: FilterFacet[];
  state: FacetState;
  onToggleValue: (facet: FilterFacet, value: string) => void;
  onRange: (facet: FilterFacet, range: { min?: number; max?: number }) => void;
  onReset: () => void;
  activeCount: number;
  className?: string;
}) {
  /* `renderFacet` : le même bloc, réutilisé par la barre horizontale des
   * largeurs moyennes. Une seule définition de « comment on filtre », deux
   * dispositions — on ne duplique pas les cases à cocher pour changer de sens
   * de lecture. */
  const renderFacet = (facet: FilterFacet) => (
    <FacetBlock key={facet.key} facet={facet} state={state} onToggleValue={onToggleValue} onRange={onRange} />
  );

  if (only) {
    const single = facets.find((facet) => facet.key === only);
    return single ? renderFacet(single) : null;
  }

  return (
    /* Rythme entre groupes : jeton `--facet-group-gap` (20 px) plutôt qu'un
     * `space-y-7` (28 px). Avec des rangées d'options plus hautes (36/44 px),
     * l'ancien écart séparait trop et le panneau se lisait comme une liste de
     * blocs indépendants plutôt que comme un filtre. */
    <div className={cn("[&>*+*]:mt-[var(--facet-group-gap)]", className)}>
      {activeCount > 0 && (
        <p className="text-caption leading-snug text-ardoise-500">
          Les compteurs affichent <strong className="font-semibold text-ardoise-800">ce qui reste</strong> avec vos
          filtres, puis le total du rayon.
        </p>
      )}
      {facets.map(renderFacet)}

      {constants.length > 0 && (
        <div className="border-t border-lin-200 pt-5">
          <h3 className="text-small font-semibold tracking-[0.02em] text-ardoise-600">
            Identique pour toutes les pièces
          </h3>
          <ul className="mt-2 space-y-1 text-caption text-ardoise-600">
            {constants.map((facet) => {
              const value = facet.values?.[0];
              if (facet.type === "range" || facet.type === "slider" || !value) return null;
              return (
                <li key={facet.key}>
                  <span className="text-ardoise-500">{facet.label} —</span>{" "}
                  <span className="font-medium text-ardoise-800">{value.label}</span>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {activeCount > 0 && (
        <button
          type="button"
          onClick={onReset}
          className="inline-flex min-h-11 items-center rounded-pill border border-lin-400 bg-white px-4 text-small font-medium text-ardoise-900 transition-colors hover:border-ardoise-900"
        >
          Tout effacer
        </button>
      )}
    </div>
  );
}

function FacetBlock({
  facet,
  state,
  onToggleValue,
  onRange,
}: {
  facet: FilterFacet;
  state: FacetState;
  onToggleValue: (facet: FilterFacet, value: string) => void;
  onRange: (facet: FilterFacet, range: { min?: number; max?: number }) => void;
}) {
  const [expanded, setExpanded] = React.useState(false);
  const values = facet.values ?? [];
  if (!values.length) return null;

  if (facet.type === "range" || facet.type === "slider") {
    return <RangeBlock facet={facet} state={state} onRange={onRange} />;
  }

  if (facet.type === "toggle") {
    const pressed = (state.selected[facet.key] ?? []).includes("oui");
    const count = values[0]?.count ?? 0;
    return (
      <fieldset>
        <legend className="text-small font-semibold tracking-[0.02em] text-ardoise-600">
          {facet.label}
        </legend>
        <button
          type="button"
          role="checkbox"
          aria-checked={pressed}
          onClick={() => onToggleValue(facet, "oui")}
          className="mt-2 flex min-h-[var(--facet-row-min-height)] w-full items-center justify-between gap-3 rounded-xs px-1.5 py-1.5 text-left text-[length:var(--facet-font-size)] leading-[var(--facet-line-height)] font-medium text-ardoise-800 transition-colors hover:bg-lin-100/70"
        >
          <span>
            {values[0]?.label ?? facet.label}
            <span className="ml-1.5 font-normal tabular-nums text-ardoise-400">{count}</span>
            <span className="sr-only"> produit{count > 1 ? "s" : ""}</span>
          </span>
          <span
            aria-hidden="true"
            className={cn(
              "flex h-5 w-9 shrink-0 items-center rounded-full border p-0.5 transition-colors",
              pressed ? "border-laiton-300 bg-laiton-500" : "border-ardoise-400 bg-white",
            )}
          >
            <span
              className={cn(
                "block size-3.5 rounded-full transition-transform",
                pressed ? "translate-x-4 bg-ardoise-900" : "translate-x-0 bg-ardoise-400",
              )}
            />
          </span>
        </button>
        {facet.helpText && <p className="mt-1.5 text-caption text-ardoise-500">{facet.helpText}</p>}
      </fieldset>
    );
  }

  const limit = facet.collapsedValues ?? (values.length > 10 ? 10 : values.length);
  const visible = expanded ? values : values.slice(0, limit);
  const hidden = values.length - visible.length;
  const selected = state.selected[facet.key] ?? [];

  return (
    <fieldset>
      <legend className="text-small font-semibold tracking-[0.02em] text-ardoise-600">
        {facet.label}
      </legend>
      {facet.helpText && <p className="mt-1 text-caption leading-snug text-ardoise-500">{facet.helpText}</p>}
      {/* ── VALEURS DE FILTRE : une case à cocher, pas une pastille ─────────
        * Les valeurs étaient dessinées comme des pastilles bordées — la même
        * forme que les boutons d'action du site. Un client ne pouvait pas
        * savoir s'il déclenchait quelque chose ou s'il cochait une option, et
        * une fois cochée la pastille devenait un aplat sombre identique à un
        * bouton « Ajouter ». Ici : case carrée de 16 px à gauche, libellé,
        * compteur à droite. La forme dit « choix multiple », l'aplat sombre
        * reste réservé aux actions. */}
      <ul className="mt-2 [&>*+*]:mt-[var(--facet-row-gap)]">
        {visible.map((value) => {
          const active = selected.includes(value.value);
          /* Le compte affiché est celui du périmètre ; `liveCount` dit ce que
           * la valeur donnerait avec les filtres déjà posés. Une valeur qui ne
           * mène à rien est désactivée — mais une valeur déjà cochée reste
           * toujours cliquable, sinon on ne pourrait plus la retirer. */
          /* `liveCount` ne doit JAMAIS dépasser le compteur du rayon : il
           * annonce « ce qui resterait si je cochais ceci en plus ». Mesuré
           * en recette : sur le rayon agneau, « Agneau jeune » affichait
           * « 5 / 3 » après avoir coché « Agneau de lait » — une promesse
           * inversée, qui donne à lire qu'on va trouver plus de pièces en
           * ajoutant un critère. La cause est un comptage « à venir »
           * calculé sur un périmètre plus large que celui de la facette,
           * dans le moteur de démonstration. On borne ici : jamais plus que
           * le rayon, jamais moins que zéro. */
          const live = Math.max(0, Math.min(value.liveCount ?? value.count, value.count));
          const empty = live === 0 && !active;
          return (
            <li key={value.value}>
              <button
                type="button"
                role="checkbox"
                aria-checked={active}
                disabled={empty}
                onClick={() => onToggleValue(facet, value.value)}
                className={cn(
                  /* Task 1 : 14 px retrouvés, interligne unitaire 1,4, et
                   * cible tactile portée par la RANGÉE
                   * (`--facet-row-min-height` : 36 px au pointeur fin, 44 px
                   * au doigt). Tout est dans le bouton — case, libellé et
                   * compteur compris — donc rien à agrandir séparément.
                   * `py-1.5` donne l'air vertical sans gonfler l'interligne ;
                   * une étiquette qui passe sur deux lignes reste lisible
                   * parce que la rangée grandit (`min-h`, jamais `h`). */
                  "group/facet flex min-h-[var(--facet-row-min-height)] w-full items-center gap-2.5 rounded-xs px-1.5 py-1.5 text-left text-[length:var(--facet-font-size)] leading-[var(--facet-line-height)] transition-colors",
                  active ? "text-ardoise-900" : "text-ardoise-700 hover:bg-lin-100/70",
                  empty && "cursor-not-allowed text-ardoise-400 hover:bg-transparent",
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "flex size-4 shrink-0 items-center justify-center rounded-[3px] border transition-colors",
                    active
                      ? "border-ardoise-900 bg-ardoise-900 text-lin-50"
                      : empty
                        ? "border-lin-400 bg-lin-100"
                        : "border-ardoise-300 bg-white group-hover/facet:border-ardoise-900",
                  )}
                >
                  {active && (
                    <svg width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                      <path d="M2 6.2 4.7 9 10 3.4" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  )}
                </span>
                <span className={cn("min-w-0 flex-1 truncate", active && "font-semibold")}>{value.label}</span>
                <span className="shrink-0 text-[length:var(--text-caption)] tabular-nums text-ardoise-400">
                  {/* La fraction « ce qui reste / ce que vaut la valeur »
                   * n'a de sens que si elle DIMINUE. Quand la valeur déjà
                   * cochée s'ajoute (OU à l'intérieur d'une même clé), le
                   * total peut remonter : on écrit alors le seul nombre de
                   * résultats, sans le « / » qui se lirait comme une
                   * promesse inversée. */}
                  {live !== value.count && live <= value.count ? (
                    <>
                      <span className="text-ardoise-900">{live}</span>
                      <span className="text-ardoise-400"> / {value.count}</span>
                    </>
                  ) : (
                    live
                  )}
                </span>
                <span className="sr-only">
                  {" "}
                  produit{live > 1 ? "s" : ""}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {hidden > 0 && !expanded && (
        <button
          type="button"
          onClick={() => setExpanded(true)}
          className="link-action mt-2 inline-flex min-h-11 items-center text-caption font-medium text-ardoise-700 underline decoration-lin-400 underline-offset-4"
        >
          {hidden} valeur{hidden > 1 ? "s" : ""} de plus
        </button>
      )}
      {expanded && values.length > limit && (
        <button
          type="button"
          onClick={() => setExpanded(false)}
          className="link-action mt-2 inline-flex min-h-11 items-center text-caption font-medium text-ardoise-700 underline decoration-lin-400 underline-offset-4"
        >
          Réduire
        </button>
      )}
    </fieldset>
  );
}

/** Bornes chiffrées : deux champs courts + un curseur, sans dépendance. */
function RangeBlock({
  facet,
  state,
  onRange,
}: {
  facet: FilterFacet;
  state: FacetState;
  onRange: (facet: FilterFacet, range: { min?: number; max?: number }) => void;
}) {
  const bounds = React.useMemo(() => {
    const min = Number(facet.values?.[0]?.value ?? 0);
    const max = Number(facet.values?.[1]?.value ?? 100);
    return { min, max };
  }, [facet.values]);

  const current = state.ranges[facet.key] ?? {};
  const isPrice = facet.key === "pricePerKg";
  const step = facet.key === "guests" ? 1 : 5;
  // Un curseur « min » n'a de sens que si l'amplitude offre des crans.
  const multi = (bounds.max - bounds.min) / step >= 4;

  const display = (value?: number) => {
    if (value === undefined) return "—";
    return isPrice ? formatEuros(value * 100) : `${value}`;
  };

  return (
    <fieldset>
      <legend className="text-small font-semibold tracking-[0.02em] text-ardoise-600">
        {facet.label}
      </legend>
      {facet.helpText && <p className="mt-1 text-caption leading-snug text-ardoise-500">{facet.helpText}</p>}

      <div className="mt-2 flex items-center gap-2">
        <label className="flex-1">
          <span className="sr-only">{facet.label} — minimum</span>
          <input
            type="number"
            inputMode="numeric"
            min={bounds.min}
            max={bounds.max}
            step={step}
            value={current.min ?? ""}
            placeholder={String(bounds.min)}
            onChange={(event) =>
              onRange(facet, {
                ...current,
                min: event.target.value === "" ? undefined : Number(event.target.value),
              })
            }
            className="h-11 w-full rounded-md border border-lin-400 bg-white px-2.5 text-small tabular-nums focus-visible:border-ardoise-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700"
          />
        </label>
        <span aria-hidden="true" className="text-ardoise-400">
          –
        </span>
        <label className="flex-1">
          <span className="sr-only">{facet.label} — maximum</span>
          <input
            type="number"
            inputMode="numeric"
            min={bounds.min}
            max={bounds.max}
            step={step}
            value={current.max ?? ""}
            placeholder={String(bounds.max)}
            onChange={(event) =>
              onRange(facet, {
                ...current,
                max: event.target.value === "" ? undefined : Number(event.target.value),
              })
            }
            className="h-11 w-full rounded-md border border-lin-400 bg-white px-2.5 text-small tabular-nums focus-visible:border-ardoise-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700"
          />
        </label>
      </div>

      {/* Deux curseurs quand le pas le permet : un seul curseur ne sait dire
          qu'un plafond, or « entre 25 et 40 € le kilo » est la question la
          plus fréquente au comptoir. */}
      {multi && (
        <input
          type="range"
          aria-label={`${facet.label} — curseur minimum`}
          min={bounds.min}
          max={bounds.max}
          step={step}
          value={current.min ?? bounds.min}
          onChange={(event) => {
            const next = Number(event.target.value);
            onRange(facet, { ...current, min: next, max: Math.max(next, current.max ?? bounds.max) });
          }}
          className="facet-slider mt-3 w-full"
        />
      )}
      <input
        type="range"
        aria-label={`${facet.label} — curseur maximum`}
        min={bounds.min}
        max={bounds.max}
        step={step}
        value={current.max ?? bounds.max}
        onChange={(event) => {
          const next = Number(event.target.value);
          onRange(facet, { ...current, max: next, min: Math.min(next, current.min ?? bounds.min) });
        }}
        className={cn(
          "facet-slider w-full",
          multi ? "mt-2" : "mt-3",
        )}
      />

      <p className="mt-1.5 text-caption tabular-nums text-ardoise-500" aria-live="polite">
        {current.min === undefined && current.max === undefined
          ? `Tout le rayon : ${display(bounds.min)} à ${display(bounds.max)}${facet.unit === "pers." ? " pers." : ""}`
          : `De ${display(current.min ?? bounds.min)} à ${display(current.max ?? bounds.max)}`}
        {isPrice ? " le kilo" : ""}
      </p>
    </fieldset>
  );
}
