import { oauthConfigured } from "@/portal/services/oauth";

/**
 * Échange code → jeton, version locale. Le jeton n'a aucune valeur : il ne
 * sert qu'à ce que `profile` réponde. En production, c'est Google qui répond
 * à cette adresse, et cette route n'est jamais appelée.
 */
export async function POST(request: Request) {
  if (oauthConfigured()) return Response.json({ error: "demo_disabled" }, { status: 404 });
  const form = await request.formData();
  const code = String(form.get("code") ?? "");
  const verifier = String(form.get("code_verifier") ?? "");
  if (!code || !verifier) return Response.json({ error: "invalid_request" }, { status: 400 });
  return Response.json({ access_token: `demo-token.${verifier.slice(0, 8)}`, token_type: "Bearer", expires_in: 3600 });
}
