/**
 * Attestation de consentements (capture 10 : « Télécharger mon attestation de
 * consentements (PDF) »).
 *
 * Le document n'invente rien : il reprend les lignes de `consentsFor`, donc
 * exactement ce que le client voit à l'écran, avec la même vérité sur les
 * trois états — accordé, retiré, en attente. Une attestation qui dirait
 * « accordé » pour une demande non confirmée serait un faux.
 */
import { requireCustomer } from "@/portal/auth/guard";
import { PORTAL_LEGAL_VERSION, consentHistory, consentsFor } from "@/portal/services/account";
import { renderPdf, type PdfBlock } from "@/portal/services/pdf";

export const dynamic = "force-dynamic";

const longDate = (iso: string | null): string =>
  iso
    ? new Date(iso).toLocaleDateString("fr-FR", { day: "2-digit", month: "long", year: "numeric" })
    : "—";

export async function GET() {
  const customer = await requireCustomer("/account/privacy");
  const consents = await consentsFor(customer.id);
  const history = await consentHistory(customer.id);
  const now = new Date();

  const blocks: PdfBlock[] = [
    { kind: "title", text: "Maison Annois — Attestation de consentements" },
    { kind: "text", text: `Titulaire : ${customer.firstName} ${customer.lastName}` },
    { kind: "text", text: `Compte : ${customer.email}` },
    { kind: "text", text: `Éditée le : ${longDate(now.toISOString())}` },
    { kind: "text", text: `Version du document : ${PORTAL_LEGAL_VERSION}` },
    { kind: "rule" },
    { kind: "heading", text: "Ce que vous avez décidé" },
    {
      kind: "small",
      text:
        "Chaque ligne reprend l'état réel au moment de l'édition. « En attente » signifie qu'une demande " +
        "a été enregistrée mais que le lien de confirmation n'a pas été cliqué : ce n'est pas un accord, " +
        "et aucun message commercial ne part dans cet état.",
    },
    { kind: "space", height: 4 },
  ];

  for (const consent of consents) {
    const state = consent.required ? "Nécessaire au service (hors consentement)" : consent.granted ? "Accordé" : consent.pending ? "En attente de confirmation" : "Retiré";
    blocks.push({ kind: "heading", text: `${consent.label} — ${state}` });
    blocks.push({ kind: "text", text: consent.description });
    if (consent.grantedAt) blocks.push({ kind: "small", text: `Accordé le ${longDate(consent.grantedAt)}` });
    if (consent.withdrawnAt) blocks.push({ kind: "small", text: `Retiré le ${longDate(consent.withdrawnAt)}` });
    blocks.push({ kind: "space", height: 2 });
  }

  blocks.push({ kind: "rule" });
  blocks.push({ kind: "heading", text: "Registre des décisions" });
  if (history.length === 0) {
    blocks.push({ kind: "text", text: "Aucune décision enregistrée : rien n'a encore été accordé ni retiré." });
  } else {
    for (const record of history) {
      const when = record.withdrawnAt ?? record.grantedAt;
      const what = record.withdrawnAt ? "Retrait" : record.grantedAt ? "Octroi" : "Demande (non confirmée)";
      blocks.push({
        kind: "small",
        text: `${when ? longDate(when) : "date inconnue"} · ${record.purpose} · ${record.channel} · ${what} · notice ${record.noticeVersion}`,
      });
    }
  }

  blocks.push({ kind: "rule" });
  blocks.push({
    kind: "small",
    text:
      "Le retrait est aussi simple que l'octroi (art. 7 RGPD) : un bouton dans votre espace client, sans " +
      "justification et avec effet immédiat. Les traitements nécessaires au service reposent sur l'exécution " +
      "du contrat, non sur le consentement : ils ne peuvent pas être retirés. Ce document est produit à votre " +
      "demande et n'est pas conservé par la maison.",
  });

  const bytes = renderPdf(blocks, `Maison Annois · ${customer.email} · attestation non conservée`);
  const stamp = now.toISOString().slice(0, 10);

  /* Un PDF doit sortir en binaire exact — pas en chaîne : les octets
   * au-dessus de 127 ne survivraient pas à un encodage de texte. */
  return new Response(new Blob([bytes], { type: "application/pdf" }), {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `attachment; filename="maison-annois-consentements-${stamp}.pdf"`,
      "cache-control": "private, no-store",
      "x-robots-tag": "noindex, nofollow",
    },
  });
}
