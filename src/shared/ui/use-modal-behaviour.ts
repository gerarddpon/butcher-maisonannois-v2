"use client";

import * as React from "react";

/* ──────────────────────────────────────────────────────────────────────────
 * LE COMPORTEMENT D'UN PANNEAU MODAL, EN UN SEUL ENDROIT.
 *
 * Il existait déjà, complet, dans `dialog.tsx` : focus déplacé à l'ouverture,
 * Tab et Shift+Tab qui bouclent, Échap qui ferme, focus rendu au déclencheur
 * à la fermeture, défilement du fond verrouillé. Mais il était écrit DANS le
 * composant `Dialog`, donc inaccessible aux panneaux qui dessinent leur propre
 * gabarit — et le tiroir de filtres mobile (`category-listing.tsx`), qui est
 * un `role="dialog" aria-modal="true"`, n'en avait aucun des cinq.
 *
 * Mesuré avant correction sur /boutique/boeuf @ 390 px :
 *   · focus resté sur le déclencheur, derrière le voile
 *   · 41 éléments focalisables atteignables derrière ce voile
 *   · Échap sans effet
 *   · le focus sortait du tiroir à la 41ᵉ tabulation
 *
 * `aria-modal="true"` promet au lecteur d'écran que le reste est inerte. Une
 * promesse que le clavier ne tient pas est pire que pas de promesse : le
 * lecteur d'écran se tait, mais le clavier continue de traverser la page.
 *
 * Ce crochet ne change RIEN au rendu : il ne pose que des écouteurs et du
 * focus. Le balisage et les classes restent aux appelants.
 * ──────────────────────────────────────────────────────────────────────── */

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function useModalBehaviour<T extends HTMLElement = HTMLDivElement>({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const panelRef = React.useRef<T>(null);
  /* La fonction de fermeture change à chaque rendu du parent ; la garder dans
   * une référence évite de réinstaller les écouteurs à chaque frappe. */
  const onCloseRef = React.useRef(onClose);
  onCloseRef.current = onClose;

  const returnFocusRef = React.useRef<HTMLElement | null>(null);
  const wasOpenRef = React.useRef(false);

  /* Le déclencheur est capturé AVANT que React ne monte le contenu : un enfant
   * en `autoFocus` (le champ de recherche du tiroir) prendrait sinon le focus
   * avant nous, et on rendrait le focus à un nœud sur le point d'être démonté. */
  if (open && !wasOpenRef.current) {
    returnFocusRef.current =
      typeof document === "undefined" ? null : (document.activeElement as HTMLElement | null);
    wasOpenRef.current = true;
  } else if (!open) {
    wasOpenRef.current = false;
  }

  React.useEffect(() => {
    if (!open) return;
    const node = panelRef.current;
    /* Le panneau lui-même est focalisable (`tabIndex={-1}` côté appelant) :
     * sans élément `autofocus`, c'est lui qui reçoit le focus, et la première
     * tabulation entre dans son contenu — jamais derrière le voile. */
    const preferred = node?.querySelector<HTMLElement>("[autofocus]");
    (preferred ?? node)?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== "Tab" || !node) return;
      const focusables = node.querySelectorAll<HTMLElement>(FOCUSABLE);
      if (focusables.length === 0) return;
      const first = focusables[0]!;
      const last = focusables[focusables.length - 1]!;
      const active = document.activeElement;
      if (event.shiftKey && (active === first || active === node)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (active === last || active === node)) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);
    const bodyOverflow = document.body.style.overflow;
    const htmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";

    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = bodyOverflow;
      document.documentElement.style.overflow = htmlOverflow;
      const target = returnFocusRef.current;
      if (target?.isConnected) target.focus();
      returnFocusRef.current = null;
    };
  }, [open]);

  return panelRef;
}
