"use client";

import * as React from "react";
import { cn } from "@/shared/lib/cn";
import { useModalBehaviour } from "@/shared/ui/use-modal-behaviour";

/* Dialogue maîtrisé : focus piégé, Échap, restauration du focus, aria-modal.
 * Utilisé pour la confirmation du mode de réception et les explications. */

export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  side = "center",
  labelledBy,
  panelClassName,
  scrollableContentLabel,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children?: React.ReactNode;
  footer?: React.ReactNode;
  /** center = modale, right = tiroir latéral (panier) */
  side?: "center" | "right" | "bottom";
  labelledBy?: string;
  /** Ajustement de panneau limité à l'appelant, sans altérer les autres dialogues. */
  panelClassName?: string;
  /** Rend la zone de contenu nommée et atteignable au clavier pour le défilement. */
  scrollableContentLabel?: string;
}) {
  /* Le comportement est mutualisé dans `useModalBehaviour` : il était écrit
   * ici, complet, mais inatteignable par le tiroir de filtres et le panneau
   * de réception qui dessinent leur propre gabarit — d'où deux `aria-modal`
   * sans contrat au clavier (mesuré). Une seule implémentation désormais. */
  const panelRef = useModalBehaviour<HTMLDivElement>({ open, onClose });
  const titleId = labelledBy ?? React.useId();
  const descId = React.useId();
  /* `useId` doit rester appelé sans condition : on le lit avant le retour
   * anticipé, comme les autres crochets de ce composant. */

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[70] flex overscroll-contain" role="presentation">
      <div
        className="absolute inset-0 bg-ardoise-900/40 backdrop-blur-[3px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
        tabIndex={-1}
        className={cn(
          "relative z-10 flex min-h-0 flex-col bg-lin-50 shadow-[var(--shadow-lifted)] outline-none",
          side === "center" && "m-auto w-[min(92vw,34rem)] rounded-xl rise-in",
          side === "right" && "ml-auto h-full w-[min(94vw,29rem)] rounded-l-[var(--radius-xl)] rise-in",
          side === "bottom" && "mt-auto w-full rounded-t-[var(--radius-lg)] rise-in",
          panelClassName,
        )}
      >
        <div className="flex shrink-0 items-start justify-between gap-4 px-5 pb-3 pt-5">
          <div>
            <h2 id={titleId} className="text-h3 leading-tight text-ardoise-900">
              {title}
            </h2>
            {description && (
              <p id={descId} className="measure-tight mt-1.5 text-caption leading-relaxed text-ardoise-500">
                {description}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="-mr-1 flex size-11 shrink-0 items-center justify-center rounded-full text-ardoise-500 hover:bg-lin-200 hover:text-ardoise-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700"
          >
            <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
              <path d="M4 4l10 10M14 4L4 14" />
            </svg>
          </button>
        </div>
        <div
          role={scrollableContentLabel ? "region" : undefined}
          aria-label={scrollableContentLabel}
          tabIndex={scrollableContentLabel ? 0 : undefined}
          onKeyDown={
            scrollableContentLabel
              ? (event) => {
                  /* Certains navigateurs ne défilent pas le conteneur flex
                   * lorsqu'un PageDown arrive sur une région nommée. Traiter
                   * ces touches uniquement quand la région elle-même a le
                   * focus; les champs et boutons gardent leurs commandes. */
                  if (event.target !== event.currentTarget) return;
                  const element = event.currentTarget;
                  const step = Math.max(48, Math.round(element.clientHeight * 0.8));
                  let nextTop: number | null = null;
                  switch (event.key) {
                    case "PageDown":
                      nextTop = element.scrollTop + step;
                      break;
                    case " ":
                      nextTop = element.scrollTop + (event.shiftKey ? -step : step);
                      break;
                    case "PageUp":
                      nextTop = element.scrollTop - step;
                      break;
                    case "ArrowDown":
                      nextTop = element.scrollTop + 48;
                      break;
                    case "ArrowUp":
                      nextTop = element.scrollTop - 48;
                      break;
                    case "Home":
                      nextTop = 0;
                      break;
                    case "End":
                      nextTop = element.scrollHeight;
                      break;
                  }
                  if (nextTop !== null) {
                    event.preventDefault();
                    element.scrollTop = nextTop;
                  }
                }
              : undefined
          }
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-5 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-bordeaux-700"
        >
          {children}
        </div>
        {footer && <div className="shrink-0 border-t border-lin-200 bg-white/60 px-5 py-4">{footer}</div>}
      </div>
    </div>
  );
}
