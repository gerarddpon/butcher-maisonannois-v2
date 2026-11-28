/**
 * Le mouvement est-il à supprimer ?
 * ────────────────────────────────────────────────────────────────────────────
 * Deux sources disent « pas d'animation », et il suffit que l'une des deux le
 * dise :
 *
 *   · la préférence du système d'exploitation (`prefers-reduced-motion`) ;
 *   · le réglage du site, posé en classe `reduced-motion` sur `<html>` par
 *     `PreferencesProvider`.
 *
 * Les animations décrites en CSS sont déjà neutralisées par les deux
 * (`globals.css`). Restaient les défilements **programmés** — `scrollTo` et
 * `scrollBy` avec `behavior: "smooth"` — qui ne passent pas par le CSS. Quatre
 * d'entre eux ne consultaient que `matchMedia` : une personne qui activait
 * « Réduire les animations » dans le panneau gardait donc des défilements
 * animés, exactement ce qu'elle venait de demander d'arrêter. Trois autres
 * n'étaient protégés par rien du tout.
 *
 * Une personne peut légitimement vouloir réduire le mouvement sans toucher aux
 * réglages de son appareil (le site offre le choix), ou l'inverse : on honore
 * la plus restrictive des deux, jamais la plus permissive.
 *
 * La fonction ne lit pas d'état React : elle est appelée au moment du geste,
 * depuis des gestionnaires d'événements et des `useCallback`, où l'état du
 * magasin ne serait pas à jour sans dépendance supplémentaire.
 */
export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined") return false;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return true;
  return document.documentElement.classList.contains("reduced-motion");
}

/** `behavior` de défilement qui respecte les deux préférences. */
export const scrollBehavior = (): ScrollBehavior => (prefersReducedMotion() ? "auto" : "smooth");
