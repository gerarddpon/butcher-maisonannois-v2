import { oauthConfigured } from "@/portal/services/oauth";

/**
 * Profil, version locale. Le compte rendu est CELUI DU COMPTE DE DÉMONSTRATION :
 * la connexion Google en démonstration ne crée pas de compte au hasard, elle
 * reconnecte le client de démonstration — ce qui rend le parcours éprouvable
 * de bout en bout sans jamais inventer une identité.
 */
export async function GET(request: Request) {
  if (oauthConfigured()) return Response.json({ error: "demo_disabled" }, { status: 404 });
  const authorization = request.headers.get("authorization") ?? "";
  if (!authorization.startsWith("Bearer demo-token.")) {
    return Response.json({ error: "invalid_token" }, { status: 401 });
  }
  return Response.json({
    sub: "demo-google-subject",
    email: "marie.lefevre@mail.fr",
    email_verified: true,
    given_name: "Marie",
    family_name: "Lefèvre",
    name: "Marie Lefèvre",
  });
}
