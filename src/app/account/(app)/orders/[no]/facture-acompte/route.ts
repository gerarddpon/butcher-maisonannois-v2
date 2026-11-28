/**
 * Facture d'acompte PDF — capture 3, carte « Documents ».
 *
 * ── Ce que ce document est, et ce qu'il n'est pas ──────────────────────
 * Un acompte versé ouvre droit à une **facture d'acompte** : un document
 * comptable qui constate une somme déjà encaissée, avec son propre numéro,
 * sa date et son assiette de TVA. Ce n'est pas un devis, ce n'est pas une
 * facture de solde, et surtout : **il n'existe pas si aucun acompte n'a été
 * encaissé.**
 *
 * D'où le 409. Un bouton grisé qui n'explique rien est un défaut (GAP-01,
 * corrigé sur l'avoir) ; un bouton actif qui produit un document vide serait
 * pire — un faux document comptable. La page décide de l'afficher ou non
 * (elle connaît `depositCents`) ; la route refuse quand même, parce qu'un
 * document ne se fie pas à l'écran qui l'appelle.
 *
 * ── La règle des arrhes (art. L. 214-1 C. conso.) ──────────────────────
 * Le code de la commande distingue `deposit.kind` (`arrhes` / acompte) : deux
 * qualifications juridiques distinctes. Le PDF ne les confond pas dans un
 * mot-valise — il imprime la qualification qui a été retenue et rappelle la
 * conséquence (double restitution pour les arrhes, simple pour l'acompte),
 * parce que c'est exactement ce que le client vient vérifier.
 */
import { requireCustomer } from "@/portal/auth/guard";
import { buildOrderView, findOrder } from "@/portal/services/orders";
import { portalOrdersForCustomer, portalStoreInfo } from "@/portal/services/portal-orders";
import { invoicesForOrders } from "@/portal/services/documents";
import { claimsFor } from "@/portal/services/claims";
import { withdrawalForOrder } from "@/portal/services/withdrawals";
import { depositLedger } from "@/portal/services/deposits";
import { renderPdf, type PdfBlock } from "@/portal/services/pdf";

export const dynamic = "force-dynamic";

const longDate = (iso: string): string =>
  new Date(iso).toLocaleDateString("fr-FR", { day: "2-digit", month: "long", year: "numeric" });

const euros = (cents: number): string =>
  (cents / 100).toLocaleString("fr-FR", { style: "currency", currency: "EUR" });

/** Le mot juste pour la nature, et la note légale — les deux viennent du
 *  registre des arrhes (`depositLedger`), jamais d'une copie locale : c'est
 *  la même règle qui s'affiche sur `/account/deposits`, et deux textes
 *  juridiques écrits deux fois finissent par diverger. */
const QUALIFICATION_LABEL = { arrhes: "Arrhes", acompte: "Acompte" } as const;

export async function GET(_request: Request, { params }: { params: Promise<{ no: string }> }) {
  const { no } = await params;
  const customer = await requireCustomer(`/account/orders/${no}`);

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

  /* Aucun acompte encaissé : il n'y a rien à constater, donc pas de document.
   * Le dépôt peut exister « décidé » sans avoir été payé — c'est `paidCents`
   * qui fait foi, jamais l'intention. */
  const depositPaidCents = view.totals.depositCents;
  if (depositPaidCents <= 0) {
    return new Response(
      "Aucun acompte n'a été encaissé sur cette commande : il n'y a pas de facture d'acompte à émettre.",
      { status: 409 },
    );
  }

  const ledgerLine = depositLedger([raw]).find((line) => line.kind === "deposit");
  const noun = ledgerLine && ledgerLine.nature !== "consigne" ? ledgerLine.nature : "acompte";
  const qualification = {
    label: QUALIFICATION_LABEL[noun],
    rule:
      ledgerLine?.legalNote ??
      "Versement à valoir sur le prix : il est déduit du solde, celui-ci restant dû au retrait.",
  };

  /* L'assiette : les arrhes portent sur la commande entière ; on imprime le
   * taux de TVA par grande catégorie, tel que la vue le calcule déjà. */
  const vatLines = new Map<string, { base: number; vat: number }>();
  for (const entry of view.lines) {
    const base = entry.netCents;
    const vat = entry.vatCents;
    const key = `${(entry.vatRate * 100).toFixed(1).replace(".", ",")} %`;
    const current = vatLines.get(key) ?? { base: 0, vat: 0 };
    vatLines.set(key, { base: current.base + base, vat: current.vat + vat });
  }

  const blocks: PdfBlock[] = [];

  blocks.push({ kind: "title", text: `Facture d'acompte — commande ${raw.reference}` });
  blocks.push({
    kind: "small",
    text: `Émise le ${longDate(raw.createdAt)} · document comptable constatant un acompte encaissé.`,
  });
  blocks.push({ kind: "rule" });

  blocks.push({ kind: "heading", text: "Vendeur" });
  blocks.push({ kind: "text", text: store?.name ?? raw.storeName });
  if (store?.address) blocks.push({ kind: "small", text: store.address });
  if (store?.phone) blocks.push({ kind: "small", text: store.phone });

  blocks.push({ kind: "heading", text: "Client" });
  blocks.push({ kind: "text", text: raw.customerName });
  blocks.push({ kind: "small", text: raw.customerEmail });

  blocks.push({ kind: "heading", text: `${qualification.label} encaissés` });
  blocks.push({ kind: "text", text: `${euros(depositPaidCents)} — ${qualification.label.toLowerCase()}` });
  blocks.push({ kind: "small", text: `Commande du ${longDate(raw.createdAt)} · retrait prévu le ${longDate(raw.slotDate)}` });

  blocks.push({ kind: "heading", text: "Assiette de TVA de la commande" });
  for (const [rate, amounts] of vatLines) {
    blocks.push({
      kind: "small",
      text: `Base HT ${euros(amounts.base)} · TVA ${rate} : ${euros(amounts.vat)}`,
    });
  }

  blocks.push({ kind: "rule" });
  blocks.push({ kind: "text", text: `Total TTC de la commande : ${euros(view.totals.totalCents)}` });
  blocks.push({
    kind: "text",
    text: `${qualification.label} déduits : ${euros(depositPaidCents)}`,
  });
  blocks.push({
    kind: "text",
    text: `Solde ${raw.mode === "pickup" ? "à régler au retrait" : "à régler à la livraison"} : ${euros(view.balanceDueCents)}`,
  });

  blocks.push({ kind: "rule" });
  blocks.push({ kind: "small", text: qualification.rule });
  blocks.push({
    kind: "small",
    text:
      "Document produit à votre demande depuis votre espace client, non conservé par la maison. " +
      "La facture définitive est émise à la remise des marchandises et remplace ce document pour le solde.",
  });

  const bytes = renderPdf(blocks, `Maison Annois · facture d'acompte ${raw.reference} · non conservée`);

  return new Response(new Blob([bytes], { type: "application/pdf" }), {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `attachment; filename="maison-annois-facture-acompte-${raw.reference}.pdf"`,
      "cache-control": "private, no-store",
      "x-robots-tag": "noindex, nofollow",
    },
  });
}
