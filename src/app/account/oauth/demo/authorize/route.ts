import { oauthConfigured } from "@/portal/services/oauth";

/**
 * Fournisseur d'identité LOCAL — utilisé **uniquement** quand
 * `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` ne sont pas posées.
 *
 * Il rejoue le contrat de Google au strict nécessaire : il reçoit `state`,
 * `code_challenge` et `redirect_uri`, puis renvoie un code à usage unique.
 * Aucune donnée n'est demandée, aucune n'est stockée : le profil rendu est
 * celui du compte de démonstration. C'est un **bouchon de fournisseur**, pas
 * une imitation d'écran de connexion Google — imiter la page d'un tiers pour
 * récupérer des identifiants serait précisément le schéma d'une attaque.
 *
 * Dès que les deux variables sont posées, cette route n'est plus jamais
 * atteinte : `authorizeUrl()` pointe alors sur `accounts.google.com`.
 */

/**
 * L'origine se lit dans les EN-TÊTES de la requête, pas dans `request.url`.
 *
 * Derrière le serveur Next, `request.url` porte l'hôte interne (`localhost`)
 * et non celui que le navigateur a demandé : renvoyer vers lui ferait changer
 * de domaine en cours de parcours, et le cookie `state` — posé sur l'hôte de
 * départ — ne reviendrait jamais. On reconstruit donc l'origine comme le fait
 * `baseUrl()` de l'autre côté du parcours, avec la même règle.
 */
function originOf(request: Request): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "");
  if (configured) return configured;
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!host) return new URL(request.url).origin;
  const proto =
    request.headers.get("x-forwarded-proto") ??
    (host.startsWith("localhost") || host.startsWith("127.0.0.1") ? "http" : "https");
  return `${proto}://${host}`;
}

export async function GET(request: Request) {
  if (oauthConfigured()) return Response.json({ error: "demo_disabled" }, { status: 404 });

  /* Le fragment de requête est lu sur l'URL REÇUE, sans la reconstruire : on
   * ne veut que des paramètres, jamais une origine. */
  const query = request.url.slice(request.url.indexOf("?") + 1);
  const params = new URLSearchParams(query);
  const state = params.get("state");
  const redirectUri = params.get("redirect_uri");
  if (!state || !redirectUri) return Response.json({ error: "invalid_request" }, { status: 400 });

  /* Le `redirect_uri` vient du client : on ne lui fait JAMAIS confiance, on ne
   * s'en sert que comme contrôle. Renvoyer vers une adresse fournie par
   * l'appelant est la définition d'une redirection ouverte — on reconstruit
   * donc le retour à partir de l'origine du serveur et du chemin canonique.
   *
   * Le contrôle porte sur le CHEMIN, jamais sur l'hôte : derrière un proxy, ou
   * derrière un serveur qui écoute sur `0.0.0.0`, l'hôte reçu n'est pas
   * toujours celui que le navigateur a demandé — comparer les hôtes ferait
   * échouer un parcours parfaitement légitime. Le chemin, lui, ne peut pas
   * être un autre site. */
  const submitted = new URL(redirectUri, originOf(request));
  if (submitted.pathname !== "/account/oauth/google/callback") {
    return Response.json({ error: "invalid_redirect_uri" }, { status: 400 });
  }

  /* Le code est dérivé du state : unique par tentative, et inexploitable sans
   * le vérificateur PKCE que seul le client détient. */
  const back = new URL("/account/oauth/google/callback", originOf(request));
  back.searchParams.set("code", Buffer.from(`demo:${state}`).toString("base64url"));
  back.searchParams.set("state", state);
  return new Response(null, { status: 302, headers: { location: back.toString() } });
}
