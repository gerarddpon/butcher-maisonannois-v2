"use client";

import * as React from "react";
import { useUiStore } from "./ui-store";
import { useHydrated } from "@/shared/lib/use-hydrated";

/** Applique les préférences d'accessibilité aux classes de <html>. */
export function PreferencesProvider() {
  const { textScale, highContrast, reducedMotion } = useUiStore();
  /* ── LES CLASSES DE <html> ATTENDENT L'HYDRATATION ──────────────────────
   * `ma-ui-v2` est lu au premier rendu : une cliente qui a réglé le grand
   * texte recevait `<html class="">` du serveur puis
   * `<html class="large-text text-150 high-contrast">` du client. `<html>` est
   * la racine de l'arbre que React s'apprête à adopter — l'écart y est le plus
   * coûteux de tous, et `suppressHydrationWarning` sur `<html>` ne couvre que
   * les attributs de cet élément, pas les effets qu'un rendu divergent y
   * produit.
   *
   * L'effet ci-dessous ne tourne de toute façon qu'APRÈS l'hydratation : le
   * garde-fou rend la règle explicite plutôt que de la laisser au hasard de
   * l'ordonnancement. */
  const hydrated = useHydrated();

  React.useEffect(() => {
    if (!hydrated) return;
    const root = document.documentElement;
    /* Trois crans : 125 % et 150 % redéfinissent les jetons de texte.
     * `large-text` est conservé pour les rares surfaces qui adaptent leur
     * mise en page (titre d'accueil) ; il suit le cran. */
    root.classList.toggle("large-text", textScale > 100);
    root.classList.toggle("text-125", textScale === 125);
    root.classList.toggle("text-150", textScale === 150);
    root.classList.toggle("high-contrast", highContrast);
    root.classList.toggle("reduced-motion", reducedMotion);
  }, [hydrated, textScale, highContrast, reducedMotion]);

  return null;
}
