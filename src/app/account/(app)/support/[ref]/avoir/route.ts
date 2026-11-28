/**
 * Avoir émis pour un dossier de réclamation (capture 7.3, « Télécharger mon
 * avoir PDF »).
 *
 * Le bouton de la carte de résolution était **désactivé** tant que ce document
 * n'existait pas — un bouton actif qui ne produit rien est pire qu'un bouton
 * grisé. Il produit maintenant un vrai PDF, avec la même règle que
 * l'attestation de consentements : il ne dit rien que le client ne voie déjà
 * à l'écran.
 *
 * ── Trois refus, et pourquoi ils sont nécessaires ────────────────────────
 *   1. **404** si le dossier n'existe pas ou n'appartient pas au client — un
 *      avoir d'autrui n'est pas une page introuvable, c'est une page qui ne
 *      vous concerne pas ; elle ne doit pas exister pour vous.
 *   2. **409** si le dossier n'est pas résolu : aucun avoir n'a été émis, et
 *      un PDF « en attente » serait un faux document comptable.
 *   3. **409** si la solution retenue n'est pas pécuniaire (remplacement,
 *      par exemple) : il n'y a pas d'avoir à émettre, et le document ne
 *      doit pas inventer un montant.
 *
 * Le montant est celui de la ligne, jamais un chiffre saisi dans le PDF.
 */
import { requireCustomer } from "@/portal/auth/guard";
import { claimByReference, creditAmountFor } from "@/portal/services/claims";
import { findOrder, lineTotalCents, storeInfo } from "@/portal/services/orders";
import { renderPdf, type PdfBlock } from "@/portal/services/pdf";

export const dynamic = "force-dynamic";

const longDate = (iso: string): string =>
  new Date(iso).toLocaleDateString("fr-FR", { day: "2-digit", month: "long", year: "numeric" });

const euros = (cents: number): string =>
  (cents / 100).toLocaleString("fr-FR", { style: "currency", currency: "EUR" });

/** Les solutions qui donnent lieu à un avoir. `replacement` n'en est pas un. */
const CREDIT_REMEDIES = ["credit", "refund", "partial_refund"] as const;

export async function GET(_request: Request, { params }: { params: Promise<{ ref: string }> }) {
  const { ref } = await params;
  const customer = await requireCustomer(`/account/support/${ref}`);
  const claim = claimByReference(ref);
  if (!claim || claim.email !== customer.email) {
    return new Response("Dossier introuvable.", { status: 404 });
  }
  if (claim.status !== "resolved") {
    return new Response("Aucun avoir n'a été émis pour ce dossier.", { status: 409 });
  }
  if (!(CREDIT_REMEDIES as readonly string[]).includes(claim.remedy)) {
    return new Response("La solution retenue ne donne pas lieu à un avoir.", { status: 409 });
  }

  const order = await findOrder(claim.orderRef);
  const line = order?.lines.find((candidate) => candidate.id === claim.lineId);
  if (!line) return new Response("Article introuvable dans la commande.", { status: 409 });

  /* Le montant vient de la règle partagée, pas d'un calcul local : la route et
   * l'écran doivent afficher le même chiffre, ou l'un des deux ment. */
  const amountCents = creditAmountFor(claim, lineTotalCents(line));
  if (amountCents <= 0) {
    return new Response("Le montant de l'avoir n'est pas encore arrêté.", { status: 409 });
  }
  const store = order ? await storeInfo(order.storeId) : null;
  const now = new Date();

  const blocks: PdfBlock[] = [
    { kind: "title", text: "Maison Annois — Avoir" },
    { kind: "text", text: `Titulaire : ${customer.firstName} ${customer.lastName}` },
    { kind: "text", text: `Compte : ${customer.email}` },
    { kind: "text", text: `Dossier : ${claim.reference}` },
    { kind: "text", text: `Commande : ${claim.orderRef}${order ? ` du ${longDate(order.createdAt)}` : ""}` },
    { kind: "text", text: `Émis le : ${longDate(now.toISOString())}` },
    { kind: "rule" },
    { kind: "heading", text: "Article concerné" },
    { kind: "text", text: `${line.name}` },
    { kind: "small", text: `Lot : ${claim.lotCode ?? "—"}${store ? ` · ${store.name}` : ""}` },
    { kind: "space", height: 10 },
    { kind: "rule" },
    { kind: "heading", text: "Avoir" },
    { kind: "title", text: euros(amountCents) },
    { kind: "small", text: "Valable 12 mois à compter de l'émission, utilisable en une ou plusieurs fois." },
    { kind: "space", height: 10 },
    { kind: "rule" },
    { kind: "heading", text: "Ce que cet avoir reconnaît" },
    {
      kind: "small",
      text:
        "La maison reconnaît le motif déclaré au dossier et émet cet avoir en règlement de la solution retenue. " +
        "Cet avoir ne remplace ni la garantie légale de conformité (deux ans à compter de la remise, art. L. 217-12 " +
        "C. conso.), ni le droit de rétractation, ni la possibilité de saisir le médiateur de la consommation.",
    },
    { kind: "space", height: 8 },
    {
      kind: "small",
      text:
        "Le montant correspond à la solution retenue pour ce dossier : il provient de la décision enregistrée " +
        "ou du prix facturé de la ligne, selon la règle applicable. Aucun avoir n'est émis pour un dossier non résolu.",
    },
  ];

  const bytes = renderPdf(blocks, `Maison Annois · ${claim.reference} · avoir non conservé`);
  const stamp = now.toISOString().slice(0, 10);

  return new Response(new Blob([bytes], { type: "application/pdf" }), {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `attachment; filename="maison-annois-avoir-${claim.reference}-${stamp}.pdf"`,
      "cache-control": "private, no-store",
      "x-robots-tag": "noindex, nofollow",
    },
  });
}
