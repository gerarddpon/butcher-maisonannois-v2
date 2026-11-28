"use client";

import * as React from "react";
import { cn } from "@/shared/lib/cn";

/* Info-bulle accessible : bouton déclencheur explicite (« En savoir plus sur
 * la tolérance »), ouverture au clic ET au survol, fermeture Échap, focus géré.
 * Sur mobile, elle s'affiche en dessous et reste dans le viewport. */

export function InfoTip({
  label,
  children,
  className,
  align = "start",
}: {
  /** Texte du bouton pour les lecteurs d'écran — jamais « ? ». */
  label: string;
  children: React.ReactNode;
  className?: string;
  align?: "start" | "center" | "end";
}) {
  const [open, setOpen] = React.useState(false);
  const id = React.useId();
  const wrapper = React.useRef<HTMLSpanElement>(null);

  React.useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    const onClick = (event: MouseEvent) => {
      if (wrapper.current && !wrapper.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onClick);
    };
  }, [open]);

  return (
    <span ref={wrapper} className={cn("relative inline-flex", className)}>
      <button
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((v) => !v)}
        onMouseEnter={() => setOpen(true)}
        onFocus={() => setOpen(true)}
        className="inline-flex size-5 items-center justify-center rounded-full border border-lin-400 text-caption font-bold text-ardoise-500 transition-colors hover:border-ardoise-900 hover:text-ardoise-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700"
      >
        i
      </button>
      {open && (
        <span
          id={id}
          role="tooltip"
          className={cn(
            "absolute bottom-full z-50 mb-2 w-64 rounded-xs border border-lin-400 bg-white p-3 text-caption leading-relaxed text-ardoise-700 shadow-[var(--shadow-lifted)] rise-in",
            align === "start" && "left-0",
            align === "center" && "left-1/2 -translate-x-1/2",
            align === "end" && "right-0",
          )}
        >
          {children}
        </span>
      )}
    </span>
  );
}
