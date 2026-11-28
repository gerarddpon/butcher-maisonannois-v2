"use client";

import * as React from "react";
import { create } from "zustand";
import { cn } from "@/shared/lib/cn";

/* Notifications éphémères (aria-live polit), action possible, fermeture manuelle. */

export type ToastTone = "success" | "info" | "warning" | "danger";
export type Toast = { id: string; title: string; description?: string; tone: ToastTone; action?: { label: string; onClick: () => void } };

type ToastState = {
  toasts: Toast[];
  push: (toast: Omit<Toast, "id">) => void;
  dismiss: (id: string) => void;
};

export const useToastStore = create<ToastState>((set, get) => ({
  toasts: [],
  /* Une pile de messages empilés finit par masquer le produit qu'on vient
   * d'ajouter : mesuré sur 390 px, trois ajouts successifs couvraient 313 px,
   * soit 37 % de l'écran, et le troisième recouvrait le bouton « Ajouter » de
   * la rangée suivante. Une notification remplace donc la précédente au lieu
   * de s'y ajouter : c'est un accusé de réception, pas un journal. */
  push: (toast) => {
    const id = Math.random().toString(36).slice(2, 9);
    set({ toasts: [{ ...toast, id }] });
    setTimeout(() => set({ toasts: get().toasts.filter((t) => t.id !== id) }), 6000);
  },
  dismiss: (id) => set({ toasts: get().toasts.filter((t) => t.id !== id) }),
}));

export const toast = (payload: Omit<Toast, "id">) => useToastStore.getState().push(payload);

const toneStyles: Record<ToastTone, { wrap: string; icon: string; glyph: string }> = {
  success: { wrap: "border-sauge-600/40 bg-sauge-100", icon: "text-sauge-700", glyph: "✓" },
  info: { wrap: "border-info-600/40 bg-info-100", icon: "text-info-700", glyph: "i" },
  warning: { wrap: "border-ocre-600/40 bg-ocre-100", icon: "text-ocre-700", glyph: "!" },
  danger: { wrap: "border-danger-600/40 bg-danger-100", icon: "text-danger-700", glyph: "×" },
};

export function ToastViewport() {
  const { toasts, dismiss } = useToastStore();

  return (
    <div
      aria-live="polite"
      aria-atomic="false"
      className="pointer-events-none fixed inset-x-3 bottom-3 z-[80] flex flex-col items-center gap-2 sm:inset-x-auto sm:right-6 sm:bottom-6 sm:items-end"
    >
      {toasts.map((t) => {
        const style = toneStyles[t.tone];
        return (
          <div
            key={t.id}
            role="status"
            className={cn(
              "pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-md border bg-white p-3.5 shadow-[var(--shadow-lifted)] rise-in",
              style.wrap,
            )}
          >
            <span
              aria-hidden="true"
              className={cn("mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-white/70 text-caption font-bold", style.icon)}
            >
              {style.glyph}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-small font-semibold text-ardoise-900">{t.title}</p>
              {t.description && <p className="mt-0.5 text-caption text-ardoise-700">{t.description}</p>}
              {t.action && (
                <button
                  type="button"
                  onClick={() => {
                    t.action!.onClick();
                    dismiss(t.id);
                  }}
                  className="mt-2 text-caption font-bold text-bordeaux-700 underline underline-offset-2"
                >
                  {t.action.label}
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismiss(t.id)}
              aria-label="Fermer la notification"
              className="-mr-1 -mt-1 flex size-8 shrink-0 items-center justify-center rounded-full text-ardoise-500 hover:bg-white/60"
            >
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                <path d="M3 3l8 8M11 3l-8 8" />
              </svg>
            </button>
          </div>
        );
      })}
    </div>
  );
}
