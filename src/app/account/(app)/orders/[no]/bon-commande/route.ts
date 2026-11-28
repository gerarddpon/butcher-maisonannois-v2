/**
 * Bon de commande PDF — capture 3, carte « Documents ».
 *
 * ── Pourquoi une route, et pas un lien vers la page ────────────────────
 * La référence pose deux boutons mesurables : « Télécharger le bon de
 * commande (PDF) » et « Télécharger la facture d'acompte (PDF) ». Le rendu
 * n'en avait aucun (écart B3 : `actions PDF = []`).
 *
 * Un bouton qui télécharge doit télécharger. Pointer les deux libellés vers
 * `/account/documents` aurait produit exactement le défaut dénoncé ailleurs
 * dans ce projet : une action qui promet un fichier et rend une page. Le
 * document est donc rendu ici, avec `renderPdf` — le même moteur que l'avoir
 * et l'attestation, cent lignes sans dépendance, déjà éprouvé.
 *
 * ── Trois règles de contenu ────────────────────────────────────────────
 *   1. **Le document ne dit rien que le client ne voie déjà à l'écran.** Il
 *      recopie la commande : lignes, poids, lots, totaux, arrhes. Aucun
 *      montant n'est recalculé ici — `buildOrderView` reste la seule source
 *      (règle H4 de la spécification).
 *   2. **Un bon de commande n'est pas une facture.** Il porte la mention
 *      « ce document n'est pas une facture » : la facture est émise à la
 *      remise, elle a son propre numéro et son XML structuré.
 *   3. **404 si la commande n'est pas au client.** Comme l'avoir : une
 *      commande d'autrui n'est pas une page introuvable, c'est une ressource
 *      qui ne doit pas exister pour vous.
 *
 * `weighingCompletedAt` : tant que la pesée n'a pas eu lieu, les poids sont
 * ceux de l'estimation et le bon le dit. Afficher un poids définitif avant
 * la balance serait un faux document.
 */
import { requireCustomer } from "@/portal/auth/guard";
import { buildOrderView, findOrder } from "@/portal/services/orders";
import { invoicesForOrders } from "@/portal/services/documents";
import { claimsFor } from "@/portal/services/claims";
import { withdrawalForOrder } from "@/portal/services/withdrawals";
import { portalOrdersForCustomer, portalStoreInfo } from "@/portal/services/portal-orders";
import { renderPdf, type PdfBlock } from "@/portal/services/pdf";

export const dynamic = "force-dynamic";

const longDate = (iso: string): string =>
  new Date(iso).toLocaleDateString("fr-FR", { day: "2-digit", month: "long", year: "numeric" });

const euros = (cents: number): string =>
  (cents / 100).toLocaleString("fr-FR", { style: "currency", currency: "EUR" });

const grams = (value: number | null): string =>
  value ? `${(value / 1000).toFixed(3).replace(".", ",")} kg` : "poids estimé";

export async function GET(_request: Request, { params }: { params: Promise<{ no: string }> }) {
  const { no } = await params;
  const customer = await requireCustomer(`/account/orders/${no}`);

  /* Le contrôle d'appartenance passe par la LISTE du compte, pas par une
   * comparaison d'e-mail lue sur la commande : c'est déjà la règle de la page
   * (`portalOrdersForCustomer`), et deux règles d'accès différentes pour le
   * même document finiraient par diverger. */
  const mine = await portalOrdersForCustomer(customer.email);
  const order = mine.find((candidate) => candidate.reference.toUpperCase() === no.toUpperCase());
  if (!order) {
    return new Response("Commande introuvable.", { status: 404 });
  }

  const raw = await findOrder(order.reference);
  if (!raw) {
    return new Response("Commande introuvable.", { status: 404 });
  }

  const store = await portalStoreInfo(raw.storeId);
  const claims = claimsFor(customer.email);
  const withdrawals = mine.map((candidate) => withdrawalForOrder(candidate.reference)).filter(Boolean);
  const invoices = invoicesForOrders(mine.map((candidate) => candidate.reference));
  const view = await buildOrderView(raw, {
    claims,
    withdrawals: withdrawals as { orderRef: string }[],
    invoices,
    store,
  });

  const weighed = Boolean(raw.weighingCompletedAt);
  const blocks: PdfBlock[] = [];

  blocks.push({ kind: "title", text: `Bon de commande ${raw.reference}` });
  blocks.push({
    kind: "small",
    text: "Récapitulatif de commande — ce document n'est pas une facture. La facture est émise à la remise des marchandises.",
  });
  blocks.push({ kind: "rule" });

  blocks.push({ kind: "heading", text: "Retrait" });
  blocks.push({ kind: "text", text: `${longDate(raw.slotDate)} · ${raw.slotLabel}` });
  blocks.push({
    kind: "small",
    text: `${store?.name ?? raw.storeName}${store?.address ? ` — ${store.address}` : ""}${
      store?.phone ? ` · ${store.phone}` : ""
    }`,
  });
  blocks.push({ kind: "small", text: `Commande passée le ${longDate(raw.createdAt)} · ${raw.mode === "pickup" ? "Retrait en boutique" : "Livraison"}` });

  blocks.push({ kind: "heading", text: "Articles" });
  for (const entry of view.lines) {
    const quantity =
      entry.line.saleMode === "weight"
        ? weighed && entry.line.realGrams
          ? `pesé ${grams(entry.line.realGrams)}`
          : `estimé ${grams(entry.line.estimatedGrams)}`
        : `${entry.line.quantity} pièce${entry.line.quantity > 1 ? "s" : ""}`;
    blocks.push({
      kind: "text",
      text: `${entry.line.name} — ${quantity} — ${euros(entry.line.finalTotalCents ?? entry.line.estimatedTotalCents)}`,
    });
    blocks.push({
      kind: "small",
      text: `Lot ${entry.lot.lotCode} · découpe du ${longDate(entry.lot.cutDate)}${
        entry.lot.bestBefore ? ` · à consommer jusqu'au ${longDate(entry.lot.bestBefore)}` : ""
      }`,
    });
    if (entry.line.options.length > 0) {
      blocks.push({ kind: "small", text: `Préparation : ${entry.line.options.map((option) => option.label).join(", ")}` });
    }
    if (entry.line.note) {
      blocks.push({ kind: "small", text: `Consigne d'atelier : ${entry.line.note}` });
    }
    if (entry.lot.allergens.length > 0) {
      blocks.push({
        kind: "small",
        text: `Allergènes : ${entry.lot.allergens
          .map((allergen) => `${allergen.label} (${allergen.presence === "contains" ? "présent" : "traces"})`)
          .join(", ")}`,
      });
    } else {
      blocks.push({ kind: "small", text: "Allergènes : aucun déclaré au catalogue pour ce produit." });
    }
  }

  blocks.push({ kind: "rule" });
  blocks.push({ kind: "text", text: `Total TTC : ${euros(view.totals.totalCents)}` });
  if (view.totals.depositCents > 0) {
    blocks.push({ kind: "text", text: `Acompte versé : ${euros(view.totals.depositCents)}` });
  }
  blocks.push({
    kind: "text",
    text: `Solde ${raw.mode === "pickup" ? "à régler au retrait" : "à régler à la livraison"} : ${euros(view.balanceDueCents)}`,
  });
  blocks.push({ kind: "small", text: `TVA incluse : ${euros(view.totals.vatCents)}` });

  if (!weighed && view.lines.some((entry) => entry.line.saleMode === "weight")) {
    blocks.push({ kind: "rule" });
    blocks.push({
      kind: "small",
      text:
        "Les poids des articles vendus au kilo seront arrêtés à la pesée : le montant définitif peut varier " +
        "à la hausse comme à la baisse, et il figure sur le ticket de pesage remis au retrait.",
    });
  }

  blocks.push({ kind: "rule" });
  blocks.push({
    kind: "small",
    text:
      "Document produit à votre demande depuis votre espace client, non conservé par la maison. " +
      "Les mentions de traçabilité (lot, découpe, origine) sont celles de l'étiquette du produit.",
  });

  const bytes = renderPdf(blocks, `Maison Annois · bon de commande ${raw.reference} · non conservé`);

  return new Response(new Blob([bytes], { type: "application/pdf" }), {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `attachment; filename="maison-annois-bon-commande-${raw.reference}.pdf"`,
      "cache-control": "private, no-store",
      "x-robots-tag": "noindex, nofollow",
    },
  });
}
