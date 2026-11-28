"use client";

import * as React from "react";
import type { CartLine } from "@/core/domain/orders";
import { useCartStore } from "./cart-store";
import { estimateWeight, gramsForGuests, guestRange, type AppetiteKey } from "@/core/rules/portioning";
import { catalogueService } from "@/services/catalogue-service";
import type { Product } from "@/core/domain/catalog";
import { formatEuros, formatWeight } from "@/core/utils/format";
import { WeightSlider } from "@/shared/ui/slider";
import { Button, Segmented, Stepper } from "@/shared/ui";
import { cn } from "@/shared/lib/cn";

/* Édition du poids directement dans le panier, avec la même logique que la
 * fiche produit (portion par convives ou poids exact). */

export function CartLineEditor({ line, onClose }: { line: CartLine; onClose: () => void }) {
  const { updateLineWeight } = useCartStore();
  const [product, setProduct] = React.useState<Product | null>(null);
  const [mode, setMode] = React.useState<"guests" | "weight">(line.inputMode === "weight" ? "weight" : "guests");
  const [guests, setGuests] = React.useState(line.guests ?? 4);
  const [appetite, setAppetite] = React.useState<AppetiteKey>(line.appetite ?? "normal");
  const [grams, setGrams] = React.useState(line.estimatedGrams);

  React.useEffect(() => {
    catalogueService.getProduct(line.slug).then(setProduct).catch(() => setProduct(null));
  }, [line.slug]);

  if (line.saleMode !== "weight") {
    return (
      <p className="mt-3 rounded-md bg-lin-100 p-3 text-caption leading-relaxed text-ardoise-600">
        Produit vendu au format : la quantité se règle avec les boutons +/− ci-dessus.
      </p>
    );
  }

  const rule = product?.portion;
  const computedGrams = rule
    ? mode === "guests"
      ? gramsForGuests(rule, guests, appetite)
      : grams
    : grams;
  const range = rule ? guestRange(rule, Math.max(computedGrams, rule.minGrams), appetite) : { min: 1, max: 1 };
  const price = Math.round((line.pricePerKgCents * computedGrams) / 1000) * line.quantity;

  const apply = () => {
    updateLineWeight(line.id, computedGrams);
    onClose();
  };

  return (
    <div className="zone-block mt-3 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-small font-semibold tracking-[0.02em] text-ardoise-500">Ajuster la quantité</p>
        <Segmented
          label="Mode d'ajustement"
          size="sm"
          options={[
            { value: "guests", label: "Par convives" },
            { value: "weight", label: "Au poids" },
          ]}
          value={mode}
          onChange={(value) => setMode(value as "guests" | "weight")}
          className="w-auto"
        />
      </div>

      {mode === "guests" ? (
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <Stepper value={guests} onChange={setGuests} min={1} max={40} label="Nombre de convives" size="sm" />
          {/* Même contrôle que la fiche produit, y compris en 11 px de
            * texte : 11 px était sous le plancher typographique de la maison. */}
          <Segmented
            label="Appétit"
            className="w-auto"
            options={[
              { value: "small", label: "Petit" },
              { value: "normal", label: "Normal" },
              { value: "large", label: "Gros" },
            ]}
            value={appetite}
            onChange={(next) => setAppetite(next as AppetiteKey)}
          />
        </div>
      ) : (
        rule && (
          <div className="mt-3">
            <WeightSlider
              id={`edit-${line.id}`}
              label="Poids souhaité"
              min={rule.minGrams}
              max={rule.maxGrams}
              step={rule.step}
              value={grams}
              snapPoints={rule.snapPoints}
              valueText={`${formatWeight(grams)}`}
              onChange={setGrams}
            />
          </div>
        )
      )}

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-lin-200 pt-3">
        <p className="text-small text-ardoise-700">
          <strong className="text-h4 text-ardoise-900">{formatWeight(computedGrams)}</strong>
          <span className="text-caption text-ardoise-500">
            {" "}· environ {range.min === range.max ? range.min : `${range.min}–${range.max}`} pers. · environ {formatEuros(price)}
          </span>
        </p>
        <div className="flex gap-2">
          <Button variant="ghost" size="sm" onClick={onClose}>Annuler</Button>
          <Button size="sm" onClick={apply}>Appliquer</Button>
        </div>
      </div>
    </div>
  );
}
