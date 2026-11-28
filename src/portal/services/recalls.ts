/**
 * F-11a / R21 · Avis de rappel et sécurité alimentaire.
 * ────────────────────────────────────────────────────────────────────────────
 * Un rappel n'est pas une notification commerciale : il est envoyé **même si le
 * client a refusé le marketing**, et il est visible **sans connexion** dès que
 * l'on détient une commande concernée (G1 suffit : statut d'alerte). C'est le
 * sens de l'art. R. 423-3 C. conso. et de la doctrine rappel.conso.
 *
 * La correspondance se fait **par lot**, pas par produit : un rappel ne concerne
 * que les commandes dont une ligne porte le lot visé. Un lot est calculé de
 * façon déterministe (voir `data/traceability.ts`), ce qui permet de simuler un
 * rappel sans base de traçabilité réelle.
 *
 * Le portail n'émet jamais de rappel : il les affiche et les acquitte. L'émission
 * est un geste de la boutique, tracé dans le registre d'audit.
 */

import { randomUUID } from "node:crypto";
import type { Order } from "@/core/domain/orders";
import { mutateDb, readDb, type Recall } from "@/portal/data/store";
import { lotForLine } from "@/portal/data/traceability";
import { enqueueAndDeliver } from "./notifications";

export type RecallHit = {
  recall: Recall;
  lines: { lineId: string; name: string; lotCode: string }[];
};

/** Rappels qui touchent réellement une commande, ligne à ligne. */
export function recallsForOrder(order: Order): RecallHit[] {
  const db = readDb();
  const hits: RecallHit[] = [];
  for (const recall of db.recalls) {
    const lines = order.lines
      .filter((line) => lotForLine(line, order.createdAt).lotCode === recall.lotCode)
      .map((line) => ({ lineId: line.id, name: line.name, lotCode: recall.lotCode }));
    /* Un rappel nominatif (liste de commandes transmise par la boutique) compte
     * autant qu'une correspondance de lot. */
    if (lines.length > 0 || recall.affectedOrderRefs.includes(order.reference)) {
      hits.push({ recall, lines });
    }
  }
  return hits.sort((a, b) => new Date(b.recall.publishedAt).getTime() - new Date(a.recall.publishedAt).getTime());
}

export const allRecalls = (): Recall[] =>
  readDb()
    .recalls.slice()
    .sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime());

export const activeRecalls = (): Recall[] => allRecalls().filter((recall) => recall.severity !== "info");

export const recallByLot = (lotCode: string): Recall | null =>
  readDb().recalls.find((recall) => recall.lotCode === lotCode) ?? null;

/**
 * Enregistre un rappel et diffuse les avis.
 * `affected` est calculé par l'appelant (la boutique), jamais par le portail : un
 * client ne peut pas déclencher un rappel, seulement le lire.
 */
export async function publishRecall(input: {
  lotCode: string;
  productName: string;
  reason: string;
  severity: Recall["severity"];
  affectedOrderRefs: string[];
  rappelConsoRef: string;
  authorityNotifiedAt: string;
  /** Adresses à prévenir — hors préférences, par obligation (R21). */
  affectedEmails: string[];
}): Promise<Recall> {
  const now = new Date().toISOString();
  const recall: Recall = {
    lotCode: input.lotCode,
    productName: input.productName,
    reason: input.reason,
    severity: input.severity,
    affectedOrderRefs: input.affectedOrderRefs,
    rappelConsoRef: input.rappelConsoRef,
    authorityNotifiedAt: input.authorityNotifiedAt,
    id: randomUUID(),
    publishedAt: now,
    notifiedAt: null,
  };

  mutateDb((db) => {
    db.recalls.push(recall);
    db.audit.push({
      id: randomUUID(),
      at: now,
      actor: "store",
      action: "recall.published",
      entity: recall.lotCode,
      detail: `${recall.productName} — ${recall.affectedOrderRefs.length} commande(s), réf. ${recall.rappelConsoRef}`,
    });
  });

  /* Diffusion : obligatoire, donc hors préférences (R21). */
  for (const email of input.affectedEmails) {
    await enqueueAndDeliver({
      customer: null,
      email,
      category: "safety_notice",
      subject: `Avis de sécurité — ${recall.productName}`,
      body:
        `${recall.reason}\n\nLot concerné : ${recall.lotCode}. Référence rappel.conso : ${recall.rappelConsoRef}.\n\n` +
        `Ne consommez pas ce produit. Rapportez-le en boutique : le remboursement est immédiat, sans justificatif d'achat.`,
    });
  }

  mutateDb((db) => {
    const stored = db.recalls.find((candidate) => candidate.id === recall.id);
    if (stored) stored.notifiedAt = new Date().toISOString();
  });

  return recall;
}

/**
 * Semis de démonstration : un rappel sur un lot ancien, pour que l'écran de
 * sécurité ait quelque chose de vrai à montrer sans inventer un incident au
 * client. Le lot est celui d'une commande de démonstration (voir `demo-orders`).
 */
export async function seedDemoRecall(order: Order, lotCode: string, productName: string): Promise<Recall | null> {
  if (readDb().recalls.some((recall) => recall.lotCode === lotCode)) return null;
  return publishRecall({
    lotCode,
    productName,
    reason:
      "Présence possible de Listeria monocytogenes au-delà des critères réglementaires. Ne pas consommer, ne pas cuire : rapportez le produit.",
    severity: "critical",
    affectedOrderRefs: [order.reference],
    rappelConsoRef: "2026-11-0042",
    authorityNotifiedAt: new Date().toISOString(),
    affectedEmails: [order.customerEmail],
  });
}

/**
 * Rappels en cours qui nomment une pièce du catalogue.
 *
 * Distinct de `recallsForOrder` : ici, on ne cherche pas « ce client a-t-il
 * acheté le lot ? » mais « cette fiche produit parle-t-elle d'un rappel ? ».
 * La fiche est publique ; un rappel publié l'est aussi (art. R. 423-3 C.
 * conso.). La comparaison se fait sur le **nom normalisé** (accents, casse,
 * espaces) parce que le rappel est saisi par la boutique et le catalogue
 * importé du back-office : deux écritures, un seul produit.
 */
export function recallsForProduct(slug: string, productName: string): Recall[] {
  const normalize = (value: string) =>
    value
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/\s+/g, " ")
      .trim();
  const target = normalize(productName);
  return allRecalls().filter((recall) => {
    /* La référence catalogue prime : c'est la seule correspondance exacte. */
    if (recall.productSlug) return recall.productSlug === slug;
    if (target.length < 4) return false;
    const name = normalize(recall.productName);
    return name.length >= 4 && (target === name || target.startsWith(`${name} `) || name.startsWith(`${target} `));
  });
}
