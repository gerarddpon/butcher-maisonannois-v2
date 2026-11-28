import { redirect } from "next/navigation";
import { clearOauthState, nextFromState, profileFromCode, readOauthState, signInWithProfile } from "@/portal/services/oauth";
import { startSession } from "@/portal/auth/session";

/**
 * Retour du fournisseur.
 *
 * Trois vérifications avant d'ouvrir quoi que ce soit :
 *  - `state` identique à celui déposé au départ (sinon : requête forgée) ;
 *  - code présent (l'utilisateur n'a pas refusé le consentement) ;
 *  - profil à e-mail vérifié (le service le garantit).
 *
 * Cloisonnement : l'erreur ne dit jamais *pourquoi* précisément — un message
 * trop bavard aide surtout à fabriquer une attaque.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const error = url.searchParams.get("error");
  if (error) redirect("/account/login?e=oauth-refusee");

  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const stashed = await readOauthState();
  await clearOauthState();

  if (!code || !state || !stashed || stashed.state !== state) {
    redirect("/account/login?e=oauth-invalide");
  }

  const profile = await profileFromCode(code, stashed.verifier);
  if (!profile) redirect("/account/login?e=oauth-indisponible");

  const { customer } = signInWithProfile(profile);
  await startSession(customer.id);
  redirect(nextFromState(state));
}
