/**
 * F-03 · Étranglement progressif des tentatives.
 * ────────────────────────────────────────────────────────────────────────────
 * Persisté dans le magasin (`throttle`) et non en mémoire : un redémarrage du
 * serveur ne remet pas les compteurs à zéro. C'est une exigence explicite de la
 * spec, et c'est aussi la différence entre un rate-limit décoratif et un
 * rate-limit utile.
 *
 * Progression : 5 tentatives dans la fenêtre → 1 min ; puis doublement à chaque
 * tentative supplémentaire, plafonné à 30 min. Les messages renvoyés au client
 * sont **génériques** : jamais « ce compte existe » / « mot de passe faux ».
 */

import { mutateDb } from "@/portal/data/store";

const WINDOW_MS = 15 * 60_000;
const FREE_ATTEMPTS = 5;
const MAX_LOCK_MS = 30 * 60_000;

export type ThrottleState = { blocked: boolean; retryAfterSeconds: number };

export function peekThrottle(key: string): ThrottleState {
  const now = Date.now();
  const entry = mutateDb((db) => {
    const found = db.throttle.find((candidate) => candidate.key === key);
    if (!found) return null;
    if (now - new Date(found.windowStart).getTime() > WINDOW_MS && !found.lockedUntil) {
      found.attempts = 0;
      found.windowStart = new Date(now).toISOString();
    }
    if (found.lockedUntil && new Date(found.lockedUntil).getTime() < now) found.lockedUntil = null;
    return { ...found };
  });
  if (!entry) return { blocked: false, retryAfterSeconds: 0 };
  if (entry.lockedUntil) {
    return { blocked: true, retryAfterSeconds: Math.max(1, Math.ceil((new Date(entry.lockedUntil).getTime() - now) / 1000)) };
  }
  return { blocked: false, retryAfterSeconds: 0 };
}

/** Enregistre une tentative échouée et renvoie l'état qui en découle. */
export function recordFailure(key: string): ThrottleState {
  const now = Date.now();
  return mutateDb((db) => {
    let entry = db.throttle.find((candidate) => candidate.key === key);
    if (!entry) {
      entry = { key, windowStart: new Date(now).toISOString(), attempts: 0, lockedUntil: null };
      db.throttle.push(entry);
    }
    if (now - new Date(entry.windowStart).getTime() > WINDOW_MS) {
      entry.windowStart = new Date(now).toISOString();
      entry.attempts = 0;
      entry.lockedUntil = null;
    }
    entry.attempts += 1;
    /* Cinq essais, puis fermeture : la règle affichée à l'écran de saisie
     * (« Valable dix minutes, cinq essais ») et le contrat du jeton
     * (`order_otp` — 5 essais) disent la même chose. La comparaison était
     * `>`, donc le cinquième essai faux laissait la porte ouverte et il en
     * fallait un sixième pour verrouiller : le texte promettait une limite que
     * le code ne tenait pas. Le verrou tombe désormais sur le cinquième échec,
     * et la progression ensuite repart de 1 min puis double. */
    if (entry.attempts >= FREE_ATTEMPTS) {
      const lock = Math.min(MAX_LOCK_MS, 60_000 * 2 ** (entry.attempts - FREE_ATTEMPTS));
      entry.lockedUntil = new Date(now + lock).toISOString();
      return { blocked: true, retryAfterSeconds: Math.ceil(lock / 1000) };
    }
    return { blocked: false, retryAfterSeconds: 0 };
  });
}

/** Succès : le compteur retombe, sinon un utilisateur légitime resterait bloqué. */
export function clearFailures(key: string): void {
  mutateDb((db) => {
    db.throttle = db.throttle.filter((candidate) => candidate.key !== key);
  });
}
