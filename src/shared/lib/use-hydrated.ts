"use client";

import * as React from "react";

/**
 * « Le rendu client a-t-il repris la main ? »
 * ────────────────────────────────────────────────────────────────────────────
 * Un état persisté dans `localStorage` (le panier, les préférences) n'existe
 * pas au moment où le serveur écrit le HTML. Le **premier** rendu du
 * navigateur le lit pourtant déjà : il dessine donc un DOM différent de celui
 * qui vient d'être reçu, et React — qui s'apprêtait à adopter ce DOM —
 * constate l'écart. C'est la définition même d'un échec d'hydratation
 * (`#418`), et il ne se produit pas « parfois » : il se produit à chaque
 * chargement où le stockage local n'est pas vide, simplement avec une
 * visibilité variable selon que React a terminé ou non avant la perturbation.
 *
 * Mesuré sur ce projet (HTML servi sans JavaScript vs DOM hydraté) :
 *
 *   · `ma-cart-v1` non vide → `aria-label` du panier « Panier — vide » côté
 *     serveur, « Panier — 2 articles » côté client, **et un badge en plus**
 *     dans le rail ;
 *   · `ma-ui-v2` avec préférences → `<html class="">` côté serveur,
 *     `<html class="large-text text-150 high-contrast">` côté client.
 *
 * Deux divergences, les deux dans l'en-tête, les deux sur la page d'arrivée.
 *
 * ── Pourquoi `useSyncExternalStore` et pas `useState` + `useEffect` ────────
 * `useSyncExternalStore` est le seul moyen prévu par React pour dire
 * « cette valeur n'existe pas au rendu serveur ». Il renvoie
 * `getServerSnapshot()` — donc `false` — pendant l'hydratation, puis
 * `getSnapshot()` — donc `true` — dès que le client a la main. Aucun état
 * local, aucun re-rendu redondant, et aucune fenêtre où les deux valeurs
 * pourraient se croiser.
 *
 * ── Ce que ce hook ne fait PAS ────────────────────────────────────────────
 * Il ne masque rien : les composants qui l'utilisent doivent afficher, au
 * premier rendu, **exactement ce que le serveur a écrit** — ici l'état vide,
 * qui est aussi le bon état de repli (pas de badge inventé, pas de compteur
 * mensonger). Ce n'est donc pas un `suppressHydrationWarning` déguisé : c'est
 * la valeur par défaut qui est la bonne, et la valeur locale qui arrive
 * ensuite, comme un enrichissement.
 */
const subscribe = () => () => {};

export function useHydrated(): boolean {
  return React.useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
}
