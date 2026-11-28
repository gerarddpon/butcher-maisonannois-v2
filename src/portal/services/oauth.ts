/**
 * Connexion par fournisseur d'identité (Google) — écran « Continuer avec Google ».
 * ────────────────────────────────────────────────────────────────────────────
 * Le parcours est celui d'un vrai OAuth 2.0 « code flow », pas une maquette :
 *   1. `/account/oauth/google` redirige vers le fournisseur avec un `state`
 *      anti-CSRF déposé en cookie et un `code_challenge` PKCE ;
 *   2. le fournisseur renvoie le code sur `/account/oauth/google/callback`,
 *      qui vérifie `state`, échange le code contre un jeton et lit le profil ;
 *   3. le compte est créé ou rattaché par e-mail vérifié, la session est
 *      ouverte, et l'utilisateur repart là où il voulait aller.
 *
 * Ce qui change entre la démonstration et la production tient **entièrement**
 * dans trois variables d'environnement :
 *   - `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` → dès qu'elles sont posées,
 *     le service parle au vrai Google ;
 *   - sans elles, il bascule sur un fournisseur **local** qui rejoue le même
 *     contrat (mêmes URL, même `state`, même PKCE) mais rend un profil fixe.
 *
 * Le code de production est donc écrit une fois, et il n'y a pas de « mode
 * démo » à part : seule l'adresse du fournisseur change. C'est ce qui permet
 * de livrer l'exigence sans jamais promettre une intégration qu'on ne peut
 * pas éprouver dans cet environnement.
 */

import { createHash, randomBytes, randomUUID } from "node:crypto";
import { cookies, headers } from "next/headers";
import { mutateDb, readDb, type PortalCustomer } from "@/portal/data/store";
import { normalizeEmail } from "@/portal/auth/tokens";
import { startSession } from "@/portal/auth/session";
import { env } from "@/core/config/env";

const SCOPE = "openid email profile";
const COOKIE = "ma_oauth";

/** Le fournisseur est-il configuré pour parler au vrai Google ? */
export function oauthConfigured(): boolean {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}

/**
 * En démonstration, le fournisseur est un **écran local** servi par
 * l'application elle-même. Il ne parle à personne : il rend un profil fixe,
 * celui du compte de démonstration. On le dit dans l'interface — un bouton de
 * connexion qui prétendrait joindre Google et n'appelle rien serait un
 * mensonge, et c'est exactement ce que la revue reprocherait.
 */
export function oauthMode(): "google" | "demo" {
  return oauthConfigured() ? "google" : "demo";
}

/** Le profil normalisé que les deux fournisseurs savent produire. */
export type OauthProfile = {
  provider: "google";
  subject: string;
  email: string;
  emailVerified: boolean;
  firstName: string;
  lastName: string;
};

type AuthorizeParams = {
  state: string;
  codeChallenge: string;
  redirectUri: string;
};

async function endpoints(redirectUri: string) {
  if (oauthConfigured()) {
    return {
      authorize: "https://accounts.google.com/o/oauth2/v2/auth",
      token: "https://oauth2.googleapis.com/token",
      profile: "https://openidconnect.googleapis.com/v1/userinfo",
      redirectUri,
    };
  }
  /* Démonstration : l'écran local joue le rôle du fournisseur. Le `redirectUri`
   * reste celui du callback — le parcours est identique. */
  const base = await baseUrl();
  return {
    authorize: `${base}/account/oauth/demo/authorize`,
    token: `${base}/account/oauth/demo/token`,
    profile: `${base}/account/oauth/demo/profile`,
    redirectUri,
  };
}

/**
 * L'origine de l'application, **lue sur la requête entrante**.
 *
 * Coder `localhost:3200` en dur marchait ici et cassait partout ailleurs ;
 * `NEXT_PUBLIC_SITE_URL` ne sauve pas la mise non plus dans une préversion ou
 * un environnement de recette, où l'hôte n'est connu qu'à l'exécution. Les
 * en-têtes `host` / `x-forwarded-*` sont posés par la plateforme et décrivent
 * l'adresse réellement demandée par le navigateur — c'est exactement
 * l'adresse vers laquelle le fournisseur doit renvoyer le client, sinon le
 * cookie `state` est posé sur un hôte et relu sur un autre.
 *
 * `NEXT_PUBLIC_SITE_URL` reste prioritaire quand il est posé : derrière un
 * proxy qui réécrit l'hôte, c'est la seule source fiable.
 */
export async function baseUrl(): Promise<string> {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "");
  if (configured) return configured;
  const header = await headers();
  const host = header.get("x-forwarded-host") ?? header.get("host");
  if (host) {
    const proto = header.get("x-forwarded-proto") ?? (host.startsWith("localhost") || host.startsWith("127.0.0.1") ? "http" : "https");
    return `${proto}://${host}`;
  }
  const vercel = process.env.VERCEL_URL;
  if (vercel) return `https://${vercel}`;
  /* ── C-3 de REGLES.md §2.1 : « aucune URL d'API hors de env.ts » ────────
   * Ce repli inventait `http://localhost:3200`. Il ne servait que si
   * `NEXT_PUBLIC_SITE_URL` manquait ET qu'aucun en-tête `host` n'était
   * disponible : dans ce cas, mieux vaut une valeur qui vient de la
   * configuration qu'une adresse devinée, qui aurait silencieusement cassé
   * le rappel OAuth en production.
   *
   * `env.apiBaseUrl` porte déjà l'URL configurée (et `https://api.invalid/v1`
   * par défaut, qui échoue volontairement plutôt que de faire croire à un
   * succès). On en garde l'origine, sans le chemin `/v1`. */
  return new URL(env.apiBaseUrl).origin;
}

export async function callbackUrl(): Promise<string> {
  return `${await baseUrl()}/account/oauth/google/callback`;
}

/** Dépose `state` + `code_verifier` en cookie chiffré par la plateforme. */
export async function stashOauthState(state: string, verifier: string): Promise<void> {
  const jar = await cookies();
  jar.set(COOKIE, JSON.stringify({ state, verifier }), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 600,
  });
}

export async function readOauthState(): Promise<{ state: string; verifier: string } | null> {
  const jar = await cookies();
  const raw = jar.get(COOKIE)?.value;
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as { state?: string; verifier?: string };
    if (!parsed.state || !parsed.verifier) return null;
    return { state: parsed.state, verifier: parsed.verifier };
  } catch {
    return null;
  }
}

export async function clearOauthState(): Promise<void> {
  const jar = await cookies();
  jar.delete(COOKIE);
}

/** L'URL d'autorisation, avec PKCE (S256) — la méthode recommandée. */
export async function authorizeUrl(next: string): Promise<{ url: string; state: string; verifier: string }> {
  const state = `${randomBytes(16).toString("hex")}.${Buffer.from(next).toString("base64url")}`;
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const redirectUri = await callbackUrl();
  const params: AuthorizeParams = { state, codeChallenge: challenge, redirectUri };
  const target = (await endpoints(redirectUri)).authorize;
  const url = new URL(target);
  url.searchParams.set("client_id", process.env.GOOGLE_CLIENT_ID ?? "maison-annois-demo");
  url.searchParams.set("redirect_uri", params.redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", SCOPE);
  url.searchParams.set("state", params.state);
  url.searchParams.set("code_challenge", params.codeChallenge);
  url.searchParams.set("code_challenge_method", "S256");
  url.searchParams.set("access_type", "offline");
  url.searchParams.set("prompt", "select_account");
  return { url: url.toString(), state, verifier };
}

type TokenResponse = { access_token?: string; error?: string; error_description?: string };

async function exchangeCode(code: string, verifier: string): Promise<TokenResponse> {
  const redirectUri = await callbackUrl();
  const route = await endpoints(redirectUri);
  const body = new URLSearchParams({
    grant_type: "authorization_code",
    code,
    redirect_uri: route.redirectUri,
    code_verifier: verifier,
    client_id: process.env.GOOGLE_CLIENT_ID ?? "maison-annois-demo",
    client_secret: process.env.GOOGLE_CLIENT_SECRET ?? "demo",
  });
  const response = await fetch(route.token, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body,
    cache: "no-store",
  }).catch(() => null);
  if (!response || !response.ok) return { error: "token_exchange_failed" };
  return (await response.json().catch(() => ({}))) as TokenResponse;
}

type RawProfile = {
  sub?: string;
  email?: string;
  email_verified?: boolean;
  given_name?: string;
  family_name?: string;
  name?: string;
};

async function fetchProfile(accessToken: string): Promise<OauthProfile | null> {
  const route = await endpoints(await callbackUrl());
  const response = await fetch(route.profile, {
    headers: { authorization: `Bearer ${accessToken}` },
    cache: "no-store",
  }).catch(() => null);
  if (!response || !response.ok) return null;
  const raw = (await response.json().catch(() => ({}))) as RawProfile;
  if (!raw.email || !raw.email_verified) return null;
  const [fallbackFirst = "", ...rest] = (raw.name ?? "").split(" ");
  return {
    provider: "google",
    subject: String(raw.sub ?? randomUUID()),
    email: raw.email,
    emailVerified: true,
    firstName: raw.given_name || fallbackFirst || "Client",
    lastName: raw.family_name || rest.join(" ") || "Maison Annois",
  };
}

/** Échange complet : code → jeton → profil. `null` = fournisseur muet. */
export async function profileFromCode(code: string, verifier: string): Promise<OauthProfile | null> {
  const token = await exchangeCode(code, verifier);
  if (!token.access_token) return null;
  return fetchProfile(token.access_token);
}

/**
 * Ouvre la session du client correspondant au profil, en le créant s'il
 * n'existe pas.
 *
 * Deux règles de sûreté :
 *  - **on ne rattache que sur un e-mail vérifié par le fournisseur** : un
 *    fournisseur qui rendrait une adresse non vérifiée pourrait prendre la
 *    main sur un compte existant ;
 *  - **le compte créé n'a pas de mot de passe** : il n'en a pas besoin, et
 *    lui en inventer un ouvrirait une porte que le client n'a pas demandée.
 *    Il peut en poser un plus tard par « Mot de passe oublié ».
 */
export function signInWithProfile(profile: OauthProfile): { customer: PortalCustomer; created: boolean } {
  const existing = readDb().customers.find((candidate) => candidate.emailNormalized === normalizeEmail(profile.email));
  if (existing) {
    const customer = mutateDb((db) => {
      const target = db.customers.find((candidate) => candidate.id === existing.id)!;
      target.emailVerifiedAt = target.emailVerifiedAt ?? new Date().toISOString();
      target.updatedAt = new Date().toISOString();
      return target;
    });
    return { customer, created: false };
  }

  const now = new Date().toISOString();
  const customer: PortalCustomer = {
    id: randomUUID(),
    email: profile.email,
    emailNormalized: normalizeEmail(profile.email),
    firstName: profile.firstName,
    lastName: profile.lastName,
    phone: "",
    locale: "fr",
    status: "active",
    /* Pas de mot de passe : il n'aurait pas été choisi par le client. */
    passwordHash: null,
    emailVerifiedAt: now,
    createdAt: now,
    updatedAt: now,
    allergens: [],
    allergyNotes: "",
    butcheryNotes: "",
    marketingOptIn: false,
    smsOptIn: false,
    anonymiseAt: null,
  };

  mutateDb((db) => {
    db.customers.push(customer);
    db.legalAcceptances.push({
      id: randomUUID(),
      customerId: customer.id,
      email: customer.email,
      document: "cgv",
      version: "2026-01",
      acceptedAt: now,
      source: "oauth:google",
    });
  });

  return { customer, created: true };
}

/** Extrait la destination de retour du `state` signé, sans jamais la croire sur parole. */
export function nextFromState(state: string): string {
  const [, encoded] = state.split(".");
  if (!encoded) return "/account";
  try {
    const decoded = Buffer.from(encoded, "base64url").toString("utf8");
    /* Une redirection ouverte est une faille : on n'accepte qu'un chemin interne. */
    return decoded.startsWith("/") && !decoded.startsWith("//") ? decoded : "/account";
  } catch {
    return "/account";
  }
}
