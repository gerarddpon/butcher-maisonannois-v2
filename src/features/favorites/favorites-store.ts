"use client";

import * as React from "react";

/* ──────────────────────────────────────────────────────────────────────────
 * FAVORIS — état client d'un carnet qui vit au serveur (Décision #5)
 *
 * Ce module ne stocke **rien**. Il ne lit ni n'écrit dans `localStorage`, et
 * c'est délibéré : c'est précisément ce que faisait la version précédente, et
 * c'est l'origine des « deux carnets » relevés par l'audit.
 *
 * Ce qu'il fait : garder en mémoire le dernier état connu du serveur, pour que
 * les quarante-sept cœurs d'une grille se mettent à jour ensemble sans
 * quarante-sept requêtes, et pour que le bouton réagisse au clic avant que la
 * réponse n'arrive.
 *
 * ────────────────────────────────────────────────────────────────────────────
 * LES TROIS RÈGLES QUI ÉVITENT LES DIVERGENCES
 *
 *   1. **Le serveur est l'arbitre.** `toggle` envoie l'intention ; la réponse
 *      porte l'état réel (`favourite: true|false`), et c'est elle qui est
 *      affichée. Un clic qui n'aboutit pas revient à son état d'avant au lieu
 *      de laisser un cœur allumé sur un favori inexistant.
 *   2. **Optimisme encadré.** L'affichage bascule tout de suite (sinon le bouton
 *      paraît mort sur un réseau lent), mais un échec le rétablit et prévient
 *      l'utilisateur par un message accessible (`aria-live` dans le bouton).
 *   3. **Pas de course.** Chaque bascule porte un compteur : une réponse
 *      tardive d'un clic précédent ne peut pas écraser l'état d'un clic
 *      suivant. Sans cela, un double clic rapide laissait le cœur dans un état
 *      qui ne correspondait à rien.
 * ──────────────────────────────────────────────────────────────────────── */

export type FavouritesState = {
  slugs: string[];
  /** `true` dès que le serveur a répondu une première fois. */
  hydrated: boolean;
  /** Une requête est en cours : les cœurs restent cliquables mais l'indicateur tourne. */
  pending: boolean;
  /** Dernier message d'erreur, en clair, pour les lecteurs d'écran. */
  error: string | null;
};

let state: FavouritesState = { slugs: [], hydrated: false, pending: false, error: null };
let loadPromise: Promise<void> | null = null;
/* Compteur global de bascules : sert à ignorer les réponses périmées. */
let revision = 0;

const listeners = new Set<(next: FavouritesState) => void>();

const setState = (patch: Partial<FavouritesState>) => {
  state = { ...state, ...patch };
  listeners.forEach((listener) => listener(state));
};

const messageOf = (payload: unknown, fallback: string): string => {
  if (payload && typeof payload === "object" && "error" in payload) {
    const { error } = payload as { error?: unknown };
    if (typeof error === "string" && error.trim()) return error;
  }
  return fallback;
};

/**
 * Chargement initial — **une seule fois pour toute la page**.
 *
 * Tous les cœurs d'une grille montent en même temps ; sans ce verrou, chacun
 * aurait déclenché sa requête et la grille aurait fait quarante-sept appels.
 */
export function loadFavourites(force = false): Promise<void> {
  if (loadPromise && !force) return loadPromise;
  loadPromise = (async () => {
    setState({ pending: true });
    try {
      const response = await fetch("/api/favourites", {
        headers: { Accept: "application/json" },
        cache: "no-store",
        credentials: "same-origin",
      });
      if (!response.ok) throw new Error(String(response.status));
      const payload = (await response.json()) as { slugs?: unknown };
      const slugs = Array.isArray(payload.slugs) ? payload.slugs.filter((slug): slug is string => typeof slug === "string") : [];
      setState({ slugs, hydrated: true, pending: false, error: null });
    } catch {
      /* Un carnet illisible n'est pas une panne de la boutique : on laisse
       * l'état vide et on n'affiche aucune erreur tant que l'utilisateur n'agit
       * pas. Le premier clic rétablira la vérité. */
      setState({ hydrated: true, pending: false });
    }
  })();
  return loadPromise;
}

/**
 * Bascule un favori.
 *
 * `open` est l'état d'avant le clic — fourni par l'appelant, qui l'a affiché.
 * Il sert à rétablir l'affichage si le serveur refuse (produit inconnu, quota).
 */
export async function toggleFavourite(slug: string): Promise<{ ok: boolean; favourite: boolean }> {
  const before = state.slugs.includes(slug);
  const ticket = ++revision;

  /* Optimisme : l'affichage suit le clic. */
  setState({
    slugs: before ? state.slugs.filter((item) => item !== slug) : [...state.slugs, slug],
    pending: true,
    error: null,
  });

  try {
    const response = await fetch("/api/favourites", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ slug }),
      cache: "no-store",
      credentials: "same-origin",
    });
    const payload: unknown = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(messageOf(payload, "Le favori n'a pas pu être enregistré."));

    const favourite = Boolean((payload as { favourite?: unknown }).favourite);
    /* Réponse périmée : un clic plus récent a déjà pris la main. */
    if (ticket !== revision) return { ok: true, favourite };

    setState({
      slugs: favourite
        ? [...new Set([...state.slugs.filter((item) => item !== slug), slug])]
        : state.slugs.filter((item) => item !== slug),
      pending: false,
      error: null,
    });
    return { ok: true, favourite };
  } catch (error) {
    if (ticket === revision) {
      setState({
        slugs: before ? [...new Set([...state.slugs, slug])] : state.slugs.filter((item) => item !== slug),
        pending: false,
        error: error instanceof Error ? error.message : "Le favori n'a pas pu être enregistré.",
      });
    }
    return { ok: false, favourite: before };
  }
}

export async function removeFavourite(slug: string): Promise<void> {
  if (!state.slugs.includes(slug)) return;
  await toggleFavourite(slug);
}

export async function clearFavourites(): Promise<void> {
  const previous = state.slugs;
  setState({ slugs: [], pending: true, error: null });
  try {
    const response = await fetch("/api/favourites", {
      method: "DELETE",
      headers: { Accept: "application/json" },
      cache: "no-store",
      credentials: "same-origin",
    });
    if (!response.ok) throw new Error("La liste n'a pas pu être vidée.");
    setState({ pending: false, error: null });
  } catch (error) {
    setState({
      slugs: previous,
      pending: false,
      error: error instanceof Error ? error.message : "La liste n'a pas pu être vidée.",
    });
  }
}

/** Remet le miroir client à zéro — utilisé quand la session change. */
export function resetFavouritesClientState(): void {
  loadPromise = null;
  state = { slugs: [], hydrated: false, pending: false, error: null };
  listeners.forEach((listener) => listener(state));
}

export function useFavourites() {
  const [snapshot, setSnapshot] = React.useState<FavouritesState>(state);

  React.useEffect(() => {
    listeners.add(setSnapshot);
    /* Le premier composant monté déclenche le chargement ; les suivants
     * attendent le même (voir `loadFavourites`). */
    void loadFavourites();
    setSnapshot(state);
    return () => {
      listeners.delete(setSnapshot);
    };
  }, []);

  const has = React.useCallback((slug: string) => snapshot.slugs.includes(slug), [snapshot.slugs]);

  const toggle = React.useCallback((slug: string) => toggleFavourite(slug), []);

  return {
    slugs: snapshot.slugs,
    count: snapshot.slugs.length,
    hydrated: snapshot.hydrated,
    pending: snapshot.pending,
    error: snapshot.error,
    has,
    toggle,
    remove: removeFavourite,
    clear: clearFavourites,
  };
}

/**
 * Alias historique.
 *
 * Le module s'appelait `useFavorites` (orthographe américaine) dans les écrans
 * qui l'utilisent déjà ; le service serveur, lui, s'appelle `favourite` depuis
 * l'origine. Renommer les appelants ferait du bruit dans une passe qui doit
 * rester lisible ; on garde donc les deux noms, avec **une seule**
 * implémentation.
 */
export const useFavorites = useFavourites;
