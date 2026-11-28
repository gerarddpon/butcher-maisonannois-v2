import { redirect } from "next/navigation";
import { authorizeUrl, stashOauthState } from "@/portal/services/oauth";

/**
 * Départ du parcours « Continuer avec Google ».
 *
 * On ne redirige jamais vers le fournisseur sans avoir déposé `state` et le
 * vérificateur PKCE en cookie : sans eux, le retour ne peut pas être authentifié.
 */
export async function GET(request: Request) {
  const requested = new URL(request.url).searchParams.get("next") ?? "/account";
  /* Chemin interne seulement : une redirection ouverte renverrait le client
   * vers un domaine tiers après connexion. */
  const next = requested.startsWith("/") && !requested.startsWith("//") ? requested : "/account";
  const { url, state, verifier } = await authorizeUrl(next);
  await stashOauthState(state, verifier);
  redirect(url);
}
