"use client";

import * as React from "react";
import type { Product } from "@/core/domain/catalog";
import {
  DEFAULT_APPETITES,
  estimateWeight,
  guestRange,
  gramsForGuests,
  type AppetiteConfig,
  type AppetiteKey,
  type WeightInput,
} from "@/core/rules/portioning";
import { formatEuros, formatWeight, formatWeightSpoken } from "@/core/utils/format";
import { cn } from "@/shared/lib/cn";
import { Segmented, Stepper } from "@/shared/ui";
import { WeightSlider, snapToStep } from "@/shared/ui/slider";
import { InfoTip } from "@/shared/ui/tooltip";
import { IconGuests, IconScale } from "@/shared/ui/icons";

/* ═══════════════════════════════════════════════════════════════════════════
   SÉLECTEUR DE POIDS INTELLIGENT
   Trois modes : par convives · au poids exact · à la pièce.
   - Le mode par défaut dépend du type de vente du produit.
   - Toutes les valeurs viennent de PortionRule (éditable en back-office).
   - Retour visuel vivant, annonce lecteur d'écran à chaque changement.
   ═══════════════════════════════════════════════════════════════════════════ */

export type SmartWeightValue = WeightInput;

export function SmartWeightSelector({
  product,
  value,
  onChange,
  tolerancePercent,
  appetites = DEFAULT_APPETITES,
  compact = false,
}: {
  product: Product;
  value: SmartWeightValue;
  onChange: (value: SmartWeightValue) => void;
  tolerancePercent: number;
  appetites?: AppetiteConfig[];
  compact?: boolean;
}) {
  const rule = product.portion;
  const isWeightProduct = product.saleMode === "weight";
  const modes = isWeightProduct
    ? ([
        { value: "guests", label: "Par convives", icon: <IconGuests size={16} /> },
        { value: "weight", label: "Au poids exact", icon: <IconScale size={16} /> },
      ] as const)
    : ([
        { value: "piece", label: "Choisir un format", icon: <IconScale size={16} /> },
      ] as const);

  const grams =
    value.inputMode === "guests"
      ? gramsForGuests(rule, value.guests ?? rule.defaultGuests, value.appetite ?? "normal", value.children ?? 0, appetites)
      : value.grams ?? rule.defaultGrams;

  const estimate = estimateWeight({ ...value, grams }, { product, tolerancePercent, appetites });
  const range = guestRange(rule, Math.max(grams, rule.minGrams), value.appetite ?? "normal", appetites);
  const sliderId = `weight-${product.slug}`;
  const liveText = `${formatWeightSpoken(grams)}, environ ${range.min} à ${range.max} personnes, environ ${Math.round(estimate.priceCents / 100)} euros ${String(estimate.priceCents % 100).padStart(2, "0")}`;

  const setMode = (mode: WeightInput["inputMode"]) => {
    if (mode === value.inputMode) return;
    if (mode === "guests") {
      onChange({ ...value, inputMode: "guests", guests: value.guests ?? rule.defaultGuests });
    } else if (mode === "weight") {
      onChange({ ...value, inputMode: "weight", grams });
    } else {
      onChange({ ...value, inputMode: "piece", pieces: value.pieces ?? 1 });
    }
  };

  /* ── Produits à la pièce / en colis ─────────────────────────────────── */
  if (!isWeightProduct) {
    return (
      <fieldset className="rounded-lg border border-lin-200 bg-white p-4">
        <legend className="sr-only">Choisir un format</legend>
        <div className="space-y-2">
          {product.variants.map((variant) => {
            const selected = (value.pieces ?? 0) === (variant.grams ?? 0) / 1000 || value.variantId === variant.id;
            return (
              <button
                key={variant.id}
                type="button"
                disabled={!variant.available}
                onClick={() => onChange({ ...value, inputMode: "piece", variantId: variant.id, pieces: (variant.grams ?? 1000) / 1000 })}
                aria-pressed={selected}
                className={cn(
                  "flex min-h-12 w-full cursor-pointer items-center justify-between gap-3 rounded-control border px-3.5 py-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700",
                  selected ? "border-ardoise-900 bg-lin-100" : "border-lin-400 hover:border-ardoise-500 hover:bg-lin-50",
                  !variant.available && "cursor-not-allowed opacity-45",
                )}
              >
                <span>
                  <span className="block text-small font-semibold text-ardoise-900">{variant.label}</span>
                  {!variant.available && <span className="block text-caption text-danger-700">Épuisé cette semaine</span>}
                </span>
                <span className="text-small font-semibold tabular-nums text-bordeaux-700">
                  {variant.priceCents ? formatEuros(variant.priceCents) : "—"}
                </span>
              </button>
            );
          })}
        </div>
      </fieldset>
    );
  }

  /* ── Produits au poids ──────────────────────────────────────────────── */
  return (
    <div className="zone-block p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4">
        <h3 className="text-small font-semibold tracking-[0.02em] text-ardoise-600">
          Choix de la quantité
        </h3>
        {/* Deux modes, deux libellés de huit et quinze caractères : côte à
         * côte ils tombaient sur deux lignes chacun dans une colonne de
         * 358 px. Empilés sur téléphone, côte à côte dès 640 px. */}
        <Segmented
          stack
          label="Choisir le mode de quantité"
          options={modes.map((m) => ({ ...m }))}
          value={value.inputMode === "weight" ? "weight" : "guests"}
          onChange={(mode) => setMode(mode as WeightInput["inputMode"])}
          className="w-full sm:inline-flex sm:w-auto sm:flex-row"
        />
      </div>

      <div>
        {value.inputMode === "guests" ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-4">
              {/* `min-w-0` : « Pour combien de personnes ? » ne se coupait pas
                * et le bloc refusait de rétrécir sous 340 px. Mesuré à 320 px
                * en confort 150 % sur les deux fiches produit : 74 px hors de
                * la page. Le libellé se replie désormais sur deux lignes. */}
              <div className="min-w-0">
                <p className="text-caption font-medium text-ardoise-500">Pour combien de personnes ?</p>
                {/* `flex-wrap` : à 320 px en confort 150 %, le stepper (91 px)
                  * et le mot « personnes » (104 px, insécable) ne tenaient pas
                  * côte à côte dans les 212 px de la colonne — le mot sortait
                  * de 74 px. Il passe à la ligne plutôt que de sortir. */}
                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                  <Stepper
                    size="md"
                    value={value.guests ?? rule.defaultGuests}
                    min={1}
                    max={40}
                    onChange={(guests) => onChange({ ...value, guests, inputMode: "guests" })}
                    label="Nombre de convives"
                    decrementLabel="Un convive de moins"
                    incrementLabel="Un convive de plus"
                    inputWidth="w-14"
                  />
                  <span className="text-small text-ardoise-500">personnes</span>
                </div>
              </div>

              {/* Retour visuel : une assiette par personne, plafonné à 12 icônes */}
              <div className="flex flex-wrap gap-1" aria-hidden="true">
                {Array.from({ length: Math.min(value.guests ?? 4, 12) }).map((_, index) => (
                  <svg key={index} width="16" height="16" viewBox="0 0 16 16" className="text-bordeaux-700" aria-hidden="true">
                    <circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.2" />
                    <circle cx="8" cy="8" r="2.5" fill="currentColor" opacity="0.85" />
                  </svg>
                ))}
                {(value.guests ?? 4) > 12 && (
                  <span className="text-caption font-semibold text-bordeaux-700">+{(value.guests ?? 4) - 12}</span>
                )}
              </div>
            </div>

            {/* Trois valeurs au choix : c'est un choix exclusif, donc des
              * segments, pas des pilules. Une pilule pleine dit « appuyez,
              * il va se passer quelque chose » — ici il ne se passe rien
              * d'autre que la sélection. */}
            <div>
              <p id={`${sliderId}-appetit`} className="text-caption font-medium text-ardoise-500">
                Appétit
              </p>
              <Segmented
                label="Appétit"
                className="mt-2 w-full sm:w-auto"
                /* ── Libellé et écart, sur deux grains différents ─────────────
                 * La pile `label + « −20 % »` formait une chaîne réglée à la
                 * main : le chiffre était écrit en dur (« −20 % », « +25 % »)
                 * alors que `multiplier` porte la valeur réelle. Un réglage du
                 * back-office à 0,75 affichait donc encore « −20 % ».
                 *
                 * Le pourcentage est maintenant CALCULÉ, et il est rendu comme
                 * un élément distinct : sur les trois options, la première
                 * ligne est toujours le nom, la seconde toujours l'écart. Les
                 * trois boîtes ont ainsi la même tenue, alors que « Normal »
                 * n'a pas d'écart à afficher — il reçoit un point médian
                 * discret pour que la grille des trois ne se casse pas. */
                options={appetites.map((appetite) => ({
                  value: appetite.key,
                  label: appetite.label,
                  detail:
                    appetite.multiplier === 1
                      ? "·"
                      : `${appetite.multiplier < 1 ? "−" : "+"}${Math.round(
                          Math.abs(appetite.multiplier - 1) * 100,
                        )} %`,
                }))}
                value={(value.appetite ?? "normal") as string}
                onChange={(next) => onChange({ ...value, appetite: next as AppetiteKey })}
              />
            </div>

            <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-small text-ardoise-700">
              <input
                type="checkbox"
                checked={(value.children ?? 0) > 0}
                onChange={(event) => onChange({ ...value, children: event.target.checked ? Math.min(2, value.guests ?? 4) : 0 })}
                className="size-5 shrink-0 accent-bordeaux-700"
              />
              <span>
                Inclure des enfants <span className="text-ardoise-500">(comptés pour ½ portion)</span>
              </span>
            </label>
          </div>
        ) : (
          <div className="space-y-1">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <label htmlFor={sliderId} className="text-caption font-medium text-ardoise-500">
                Poids souhaité
              </label>
              <div className="flex items-center gap-2">
                <input
                  inputMode="numeric"
                  aria-label="Poids en grammes"
                  value={Math.round(grams)}
                  onChange={(event) => {
                    /* On borne ET on aligne sur le pas : une saisie « 3617 »
                     * ne doit pas laisser le curseur entre deux crans, ce qui
                     * désynchronisait la piste, le champ et le prix. */
                    const parsed = Number(event.target.value.replace(/\D/g, ""));
                    if (!Number.isFinite(parsed)) return;
                    onChange({
                      ...value,
                      inputMode: "weight",
                      grams: snapToStep(parsed, rule.minGrams, rule.maxGrams, rule.step),
                    });
                  }}
                  className="h-11 w-24 rounded-control border border-lin-400 bg-white px-2 text-right text-body font-semibold tabular-nums transition-colors focus-visible:border-ardoise-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700"
                />
                <span className="text-small text-ardoise-500">g</span>
              </div>
            </div>
            <WeightSlider
              id={sliderId}
              label="Poids en grammes"
              min={rule.minGrams}
              max={rule.maxGrams}
              step={rule.step}
              value={Math.round(grams)}
              snapPoints={rule.snapPoints}
              valueText={`${formatWeightSpoken(grams)}, environ ${range.min} à ${range.max} personnes`}
              onChange={(next) => onChange({ ...value, inputMode: "weight", grams: next })}
            />
            <p className="text-caption text-ardoise-500">
              Minimum {formatWeight(rule.minGrams)} · maximum {formatWeight(rule.maxGrams)} · pas de {rule.step} g
            </p>
          </div>
        )}

        {/* Ligne de synthèse : poids · convives · prix estimé */}
        <div className="mt-4 rounded-md bg-white p-4 shadow-[var(--shadow-card)]">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <p className="text-body text-ardoise-700">
              <strong className="text-h4 text-ardoise-900">{formatWeight(grams)}</strong>
              <span aria-hidden="true"> · </span>
              <span className="text-small">
                environ {range.min === range.max ? range.min : `${range.min}–${range.max}`} pers.
              </span>
            </p>
            <p className="text-h3 text-bordeaux-700 tabular-nums">{formatEuros(estimate.priceCents)}</p>
          </div>

          {/* ── LA FOURCHETTE, EN TEXTE PLEIN ──────────────────────────────
            * L'audit est formel : la règle qui décide du montant payé ne peut
            * pas vivre dans une bulle d'aide de 20 px. Elle s'écrit ici, en
            * clair, sans interaction : deux bornes et la règle d'absorption. */}
          <p className="mt-1 text-small leading-snug text-ardoise-700">
            vous paierez entre{" "}
            <strong className="font-semibold tabular-nums text-ardoise-900">
              {formatEuros(estimate.tolerance.minCents)}
            </strong>{" "}
            et{" "}
            <strong className="font-semibold tabular-nums text-ardoise-900">
              {formatEuros(estimate.tolerance.maxCents)}
            </strong>
          </p>
          <p className="mt-0.5 text-caption tabular-nums text-ardoise-500">
            {formatEuros(estimate.pricePerKgCents)}/kg
            <span aria-hidden="true"> · </span>
            {formatWeight(rule.gramsPerPerson)} conseillés par personne
          </p>
          <p className="mt-2 border-t border-lin-200 pt-2 text-caption leading-relaxed text-ardoise-600">
            Au-delà de ces bornes, la Maison absorbe l&apos;écart : vous ne payez jamais plus de {tolerancePercent} %
            au-dessus de l&apos;estimation, et un poids plus léger vous est remboursé.
          </p>
        </div>

        {estimate.notices.length > 0 && !compact && (
          <ul className="mt-3 space-y-1.5">
            {estimate.notices.map((notice) => (
              <li
                key={notice.text}
                className={cn(
                  "flex items-start gap-2 rounded-xs px-2.5 py-2 text-caption",
                  notice.tone === "warning" ? "bg-ocre-100 text-ocre-700" : "bg-info-100 text-info-700",
                )}
              >
                <span aria-hidden="true" className="mt-px font-bold">{notice.tone === "warning" ? "!" : "i"}</span>
                {notice.text}
              </li>
            ))}
          </ul>
        )}

        {rule.portionHint && (
          <p className="mt-3 text-caption text-ardoise-500">
            <span className="font-semibold text-ardoise-700">Repère du boucher :</span> {rule.portionHint}
          </p>
        )}
      </div>

      {/* Annonce lecteur d'écran : chaque changement de poids est verbalisé. */}
      <p className="sr-only" aria-live="polite" aria-atomic="true">
        {liveText}
      </p>
    </div>
  );
}
