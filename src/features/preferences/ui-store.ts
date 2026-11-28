"use client";

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";

/* Préférences d'interface — accessibilité et confort.
 * Le mode « grand texte » et le contraste renforcé sont exigés par le cahier
 * des charges pour les clients âgés : ils s'appliquent à la racine du document,
 * donc à tous les composants, sans prop drilling.
 *
 * ── 2 novembre 2026 · trois crans au lieu d'un ────────────────────────────
 * Le cran unique (112,5 %) ne servait à personne : il ne faisait gagner qu'un
 * demi-pixel sur une légende de 12 px, et 4 px sur un corps de 16 px — soit
 * rien de perceptible pour un client de 68 ans. Un réglage qui ne change
 * presque rien est pire qu'aucun réglage : il fait croire que le site ne sait
 * pas s'adapter. On passe donc à trois crans réels, qui montent tous les
 * jetons de texte de la même proportion :
 *
 *   · 100 % — le site tel qu'il est dessiné ;
 *   · 125 % — corps à 20 px, légendes à 16 px ;
 *   · 150 % — corps à 24 px, légendes à 19 px (le confort « doigts épais »).
 *
 * Les paliers de mise en page (filtres, grilles, colonnes) ne sont pas mis à
 * l'échelle : seuls les textes, les hauteurs de ligne et les cibles le sont.
 * À 150 %, on ne cherche pas à faire tenir deux colonnes — on cherche à ce
 * qu'un client puisse lire un prix sans lunettes.
 */

export type TextScale = 100 | 125 | 150;

type UiState = {
  /** @deprecated conservé pour la compatibilité du stockage local existant. */
  largeText: boolean;
  /** Cran de taille de texte : 100, 125 ou 150. */
  textScale: TextScale;
  highContrast: boolean;
  reducedMotion: boolean;
  /** Annonces lecteur d'écran activées (région live). */
  announceChanges: boolean;
  setTextScale: (value: TextScale) => void;
  toggleLargeText: () => void;
  toggleHighContrast: () => void;
  setReducedMotion: (value: boolean) => void;
};

export const useUiStore = create<UiState>()(
  persist(
    (set, get) => ({
      largeText: false,
      textScale: 100,
      highContrast: false,
      reducedMotion: false,
      announceChanges: true,
      setTextScale: (value) => set({ textScale: value, largeText: value > 100 }),
      /* La bascule historique fait la navette entre 100 % et 125 % : c'est ce
       * que le bouton du bandeau promet (« un cran plus grand »), et cela
       * laisse l'échelle à trois crans au panneau, qui les nomme. */
      toggleLargeText: () => set({ textScale: get().textScale === 100 ? 125 : 100, largeText: get().textScale === 100 }),
      toggleHighContrast: () => set({ highContrast: !get().highContrast }),
      setReducedMotion: (value) => set({ reducedMotion: value }),
    }),
    {
      name: "ma-ui-v2",
      storage: createJSONStorage(() => localStorage),
      /* Reprise des préférences enregistrées sous l'ancienne clé : une cliente
       * qui avait déjà activé le grand texte ne doit pas le perdre. */
      onRehydrateStorage: () => (state) => {
        if (state?.largeText && state.textScale === 100) state.setTextScale(125);
      },
    },
  ),
);
