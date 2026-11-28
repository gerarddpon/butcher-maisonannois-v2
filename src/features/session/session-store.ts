/**
 * État de session pour la vitrine — **projection** de la session serveur.
 * ────────────────────────────────────────────────────────────────────────────
 * Il y avait deux identités dans ce projet :
 *
 *   · la boutique : `useSessionStore` (zustand + `localStorage`), alimenté par
 *     `rulesService.getCustomerByEmail(email)` — c'est-à-dire **sans mot de
 *     passe**. N'importe qui saisissant une adresse connue devenait « client »
 *     pour l'affichage ;
 *   · l'espace client : une vraie session serveur (cookie `HttpOnly`, mot de
 *     passe scrypt, sessions révocables).
 *
 * Deux sources, deux vérités : on pouvait apparaître connecté dans la boutique
 * et anonyme dans l'espace, ou l'inverse, et le prénom affiché en en-tête ne
 * provenait pas de la session qui protège les données.
 *
 * Ce module renverse le sens de la dépendance : la **seule** source est la
 * session serveur (`currentCustomer()`), exposée par `GET /api/session` et
 * projetée ici. Le navigateur ne décide plus qui il est ; il met en cache ce
 * que le serveur vient de lui dire, sans le persister (rien dans
 * `localStorage`, donc rien à falsifier entre deux visites).
 *
 * Pourquoi une route et pas une lecture directe dans le layout racine :
 * `cookies()` rend dynamique **toute** page qui l'appelle. Lue depuis le
 * layout racine, elle rendrait dynamiques les 25 routes de la vitrine — y
 * compris celles qui sont aujourd'hui pré-rendues. Un appel réseau après
 * hydratation coûte une requête légère et ne change rien au rendu statique des
 * pages publiques.
 */

"use client";

import { create } from "zustand";
import type { Customer, CustomerTier } from "@/core/domain/orders";

export type SessionStatus = "unknown" | "guest" | "member";

/** Ce que le serveur accepte de dire au navigateur : jamais de secret. */
export type SessionIdentity = {
  authenticated: boolean;
  id?: string;
  firstName?: string;
  lastName?: string;
  email?: string;
  phone?: string;
  tier?: CustomerTier;
  points?: number;
  ordersCount?: number;
  /** Identifiant de la fiche client **boutique**, distinct de l'UUID du compte. */
  storefrontId?: string | null;
  /** Bénéfice de confiance tel que la fiche boutique le formule. */
  benefit?: string | null;
  /** Commandes en cours (ni retirées, ni closes, ni annulées). */
  openOrdersCount?: number;
  /** Messages reçus depuis la dernière consultation des notifications. */
  unreadNotifications?: number;
  /**
   * La cagnotte du compte, telle que le serveur la calcule (GAP-12).
   * Le panier est un composant client : il ne peut pas lire le magasin, et
   * recalculer un solde depuis un historique partiel donnerait un chiffre
   * différent de celui de l'écran « Cagnotte ». Une seule autorité.
   */
  wallet?: { balanceCents: number; points: number; rule: string } | null;
};

type SessionState = {
  status: SessionStatus;
  /** Identité projetée, au format attendu par le tunnel de commande. */
  customer: Customer | null;
  /**
   * Fiche client de la boutique, pour les écrans qui lisent ses commandes
   * (anciennement `/compte`, retiré depuis au profit de `/account`). `null` pour
   * un compte tout neuf, qui n'a pas encore de commande côté boutique.
   */
  storefrontId: string | null;
  /* ── Compteurs de l'en-tête (Décision #4) ────────────────────────────────
   * Ils viennent du serveur (`/api/session`) et ne sont **jamais** recalculés
   * ici : un badge qui se déduit d'un état local finit par mentir dès qu'une
   * commande change de statut dans un autre onglet. À `null`/absent, le badge
   * ne s'affiche pas — un zéro affiché est du bruit. */
  openOrdersCount: number;
  unreadNotifications: number;
  /** Solde de cagnotte en centimes, `null` hors connexion. */
  wallet: { balanceCents: number; points: number; rule: string } | null;
  /** Favoris : membres côté compte, visiteurs côté navigateur. */
  isAuthenticated: () => boolean;
  refreshIdentity: () => Promise<void>;
};

const toCustomer = (identity: SessionIdentity): Customer | null => {
  if (!identity.authenticated || !identity.id) return null;
  return {
    id: identity.id,
    firstName: identity.firstName ?? "",
    lastName: identity.lastName ?? "",
    email: identity.email ?? "",
    phone: identity.phone ?? "",
    /* Le score de fiabilité n'est pas une donnée client : il reste à 0 ici et
     * n'est jamais affiché par la vitrine. Seul le palier compte pour les
     * règles d'arrhes. */
    reliabilityScore: 0,
    tier: identity.tier ?? "new",
    ordersCount: identity.ordersCount ?? 0,
    totalSpentCents: 0,
    noShowCount: 0,
    lateCancelCount: 0,
    customerSince: new Date().toISOString(),
    marketingOptIn: false,
    smsOptIn: false,
    accountVerified: true,
    tags: [],
    ...(identity.benefit ? { customerFacingBenefit: identity.benefit } : {}),
  };
};

export const useSessionStore = create<SessionState>()((set, get) => ({
  status: "unknown",
  customer: null,
  storefrontId: null,
  openOrdersCount: 0,
  unreadNotifications: 0,
  wallet: null,
  isAuthenticated: () => get().status === "member",
  refreshIdentity: async () => {
    try {
      const response = await fetch("/api/session", { cache: "no-store", credentials: "same-origin" });
      if (!response.ok) {
        set({ status: "guest", customer: null, storefrontId: null, openOrdersCount: 0, unreadNotifications: 0, wallet: null });
        return;
      }
      const identity = (await response.json()) as SessionIdentity;
      set({
        status: identity.authenticated ? "member" : "guest",
        customer: toCustomer(identity),
        storefrontId: identity.authenticated ? (identity.storefrontId ?? null) : null,
        openOrdersCount: identity.authenticated ? (identity.openOrdersCount ?? 0) : 0,
        unreadNotifications: identity.authenticated ? (identity.unreadNotifications ?? 0) : 0,
        wallet: identity.authenticated ? (identity.wallet ?? null) : null,
      });
    } catch {
      /* Réseau coupé : on ne fabrique pas une identité. L'état reste celui
       * qu'on connaissait, et les pages protégées restent protégées par le
       * serveur. */
    }
  },
}));

/**
 * Palier effectif pour les règles d'arrhes de la boutique.
 * Le serveur l'a déjà traduit depuis le statut de confiance de l'espace client
 * (`nouveau / fiable / confiance` → `new / reliable / trusted`) : une seule
 * échelle, deux vocabulaires, aucune conversion côté navigateur.
 */
export const effectiveTier = (customer: Customer | null): CustomerTier => customer?.tier ?? "new";
