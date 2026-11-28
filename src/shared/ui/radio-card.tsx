"use client";

import * as React from "react";
import { cn } from "@/shared/lib/cn";

/** Carte-radio : cible large, description lisible, état recommandé.
 *  Utilisée pour le mode de réception et le mode de règlement. */
export function RadioCard({
  name,
  value,
  checked,
  onChange,
  title,
  description,
  recommended,
  disabled,
}: {
  name: string;
  value: string;
  checked: boolean;
  onChange: () => void;
  title: string;
  description?: string;
  recommended?: boolean;
  disabled?: boolean;
}) {
  const id = React.useId();
  return (
    <div
      className={cn(
        "flex items-start gap-3 rounded-lg border p-3.5 transition-colors",
        checked ? "border-ardoise-900 bg-lin-100/70" : "border-lin-400 bg-white hover:border-ardoise-900/35",
        disabled && "cursor-not-allowed opacity-60",
      )}
    >
      <input
        id={id}
        type="radio"
        name={name}
        value={value}
        checked={checked}
        disabled={disabled}
        onChange={onChange}
        className="mt-1 size-5 shrink-0 accent-bordeaux-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700"
      />
      <label htmlFor={id} className="min-w-0 flex-1 cursor-pointer">
        <span className="flex flex-wrap items-center gap-2">
          <span className="text-small font-semibold text-ardoise-900">{title}</span>
          {recommended && (
            <span className="rounded-pill bg-laiton-100 px-2 py-1 text-small font-bold tracking-[0.1em] text-laiton-700">
              Recommandé
            </span>
          )}
        </span>
        {description && <span className="mt-0.5 block text-caption text-ardoise-500">{description}</span>}
      </label>
    </div>
  );
}
