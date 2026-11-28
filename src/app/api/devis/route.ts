import { NextResponse } from "next/server";

/**
 * `POST /api/devis` — enregistrement d'une demande de devis.
 *
 * Le formulaire est un composant client : il lui faut une adresse à appeler.
 * Le service simulé de la maison vit dans `src/mocks/`, mais une route API
 * est un point d'entrée serveur : elle valide, elle répond, elle ne rend
 * rien. On garde donc la validation côté serveur aussi, parce qu'un POST
 * direct peut arriver sans passer par le formulaire.
 *
 * En mode API réelle, cette route relaie vers le service de demandes ; en
 * mode simulé elle répond comme lui. Aucun des deux cas ne change le
 * contrat côté navigateur.
 */
export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const phone = String(body.phone ?? "").replace(/[\s.-]/g, "");
  const missing = ["lastName", "date", "guests", "prestation"].filter((key) => !String(body[key] ?? "").trim());
  if (missing.length > 0 || !/^0\d{9}$/.test(phone)) {
    return NextResponse.json({ error: "invalid", fields: missing }, { status: 422 });
  }

  /* Référence lisible et vérifiable au comptoir : jour + rang + deux lettres
   * de la prestation. Elle n'a pas à être un UUID — c'est une clé qu'on
   * énonce au téléphone. */
  const stamp = new Date().toISOString().slice(2, 10).replace(/-/g, "");
  const suffix = String(body.prestation ?? "XX").slice(0, 2).toUpperCase();
  const reference = `DEV-${stamp}-${suffix}`;

  return NextResponse.json({ reference, receivedAt: new Date().toISOString() }, { status: 201 });
}
