/**
 * Devis et commandes groupées — le panier d'un traiteur, pas celui d'un
 * particulier.
 *
 * ── Pourquoi un objet distinct de la commande ───────────────────────────────
 * Une commande a un panier arrêté, un créneau, un prix. Un devis n'a rien de
 * tout cela : il a un besoin (« buffet pour 45 personnes le 8 décembre »), une
 * date d'événement, et une réponse humaine. Le confondre avec une commande
 * ferait apparaître des « paniers » vides dans la liste des commandes, avec un
 * montant de 0,00 € qui ne veut rien dire.
 *
 * ── Ce que le service garantit ──────────────────────────────────────────────
 *  - un numéro `DEV-AAAA-NN` unique et lisible, comme sur la capture 11 ;
 *  - une date d'événement **future** (un devis pour hier n'a pas de sens) ;
 *  - un effectif borné, pour qu'un « 0 personne » ou un « 999 999 » ne passe
 *    pas dans la file de l'atelier ;
 *  - un sujet et un détail non vides — un devis sans besoin ne se traite pas.
 *
 * Le devis naît « Demande envoyée » et attend une réponse. Aucun total n'est
 * inventé : c'est l'atelier qui chiffre, et un montant affiché avant devis
 * serait un prix qu'on n'a pas encore tenu.
 */

import { randomUUID } from "node:crypto";
import { mutateDb, readDb, type ProfessionalQuote } from "@/portal/data/store";

export const QUOTE_STATUSES = ["requested", "quoted", "accepted", "declined"] as const;

export const QUOTE_STATUS_LABEL: Record<(typeof QUOTE_STATUSES)[number], string> = {
  requested: "Demande envoyée",
  quoted: "Devis prêt",
  accepted: "Accepté",
  declined: "Sans suite",
};

/** Un devis se demande à partir de demain : aujourd'hui est déjà trop court. */
export const QUOTE_MIN_LEAD_DAYS = 1;

export function quotesFor(customerId: string): ProfessionalQuote[] {
  return (readDb().professionalQuotes ?? [])
    .filter((quote) => quote.customerId === customerId)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

export type QuoteInput = {
  customerId: string;
  email: string;
  subject: string;
  details: string;
  headcount: number;
  eventDate: string;
};

export type QuoteResult = { ok: true; reference: string } | { ok: false; error: "sujet" | "detail" | "effectif" | "date" };

/**
 * Enregistre une demande. Les bornes sont ici, pas dans le formulaire : une
 * requête forgée à la main doit se heurter aux mêmes règles.
 */
export function requestQuote(input: QuoteInput): QuoteResult {
  const subject = input.subject.trim();
  const details = input.details.trim();

  if (subject.length < 3) return { ok: false, error: "sujet" };
  if (details.length < 20) return { ok: false, error: "detail" };
  if (!Number.isFinite(input.headcount) || input.headcount < 1 || input.headcount > 5000) {
    return { ok: false, error: "effectif" };
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.eventDate)) return { ok: false, error: "date" };

  const eventAt = new Date(`${input.eventDate}T12:00:00`);
  const earliest = Date.now() + QUOTE_MIN_LEAD_DAYS * 86_400_000;
  if (Number.isNaN(eventAt.getTime()) || eventAt.getTime() < earliest) return { ok: false, error: "date" };

  const reference = mutateDb((db) => {
    const key = `quote:${new Date().getFullYear()}`;
    db.invoiceSequences[key] = (db.invoiceSequences[key] ?? 0) + 1;
    return `DEV-${new Date().getFullYear()}-${String(db.invoiceSequences[key]).padStart(2, "0")}`;
  });

  const now = new Date().toISOString();
  mutateDb((db) => {
    db.professionalQuotes = db.professionalQuotes ?? [];
    const quote: ProfessionalQuote = {
      id: reference,
      customerId: input.customerId,
      email: input.email,
      subject: subject.slice(0, 180),
      details: details.slice(0, 2000),
      headcount: Math.floor(input.headcount),
      eventDate: input.eventDate,
      status: "requested",
      totalCents: null,
      createdAt: now,
      answeredAt: null,
    };
    db.professionalQuotes.push(quote);
    db.audit.push({
      id: randomUUID(),
      at: now,
      actor: `customer:${input.customerId}`,
      action: "quote.requested",
      entity: reference,
      detail: `${subject.slice(0, 60)} · ${quote.headcount} pers.`,
    });
  });

  return { ok: true, reference };
}

/* ══ RÉPONDRE À UN DEVIS — l'étape qui manquait ═══════════════════════════
 * GAP-21. L'écran créait et lisait des devis ; il ne permettait pas d'y
 * RÉPONDRE. Une demande montait donc jusqu'à « Devis prêt » et y restait pour
 * toujours : le client voyait un prix, sans aucun geste pour l'accepter.
 *
 * ── Ce que « accepter » veut dire ici, et ce que cela ne veut PAS dire ──
 * Accepter **engage l'atelier à tenir le chiffrage**, et le client à le
 * prendre : c'est une réponse commerciale, pas une commande. Le devis devient
 * « Accepté », l'atelier est prévenu par un message, et la commande se saisit
 * ensuite avec l'atelier — un buffet de 45 couverts ne se remplit pas depuis
 * un panier.
 *
 * On ne fabrique **pas** une commande à partir d'un devis privé. Une commande
 * naît d'un panier et d'un créneau, avec des arrhes calculées ; en inventer
 * une ici produirait une ligne de commande sans contenu, un montant sans
 * lignes, et un créneau sans vérification. Ce serait la fausse complétude que
 * l'entrée GAP-21 décrivait déjà.
 *
 * ── Les règles, et où elles vivent ───────────────────────────────────────
 * Une seule transition possible, écrite en un seul endroit : depuis
 * `quoted`, vers `accepted` ou `declined`. Un devis non chiffré ne se répond
 * pas (il n'y a rien à accepter), et un devis déjà répondu ne se rouvre pas.
 * ─────────────────────────────────────────────────────────────────────── */

export type QuoteReply = "accepted" | "declined";

export type QuoteAnswerResult =
  | { ok: true; reference: string; status: QuoteReply }
  | { ok: false; error: "introuvable" | "pas-chiffre" | "deja-repondu" };

export function answerQuote(customerId: string, reference: string, reply: QuoteReply): QuoteAnswerResult {
  const wanted = reference.trim().toUpperCase();
  const quote = (readDb().professionalQuotes ?? []).find(
    (candidate) => candidate.id === wanted && candidate.customerId === customerId,
  );
  if (!quote) return { ok: false, error: "introuvable" };
  /* Un devis « accepté » sans montant serait un engagement sans objet. */
  if (quote.totalCents === null) return { ok: false, error: "pas-chiffre" };
  if (quote.status !== "quoted") return { ok: false, error: "deja-repondu" };

  const now = new Date().toISOString();
  mutateDb((db) => {
    const target = (db.professionalQuotes ?? []).find((candidate) => candidate.id === wanted);
    if (!target) return;
    target.status = reply;
    target.answeredAt = now;
    db.audit.push({
      id: randomUUID(),
      at: now,
      actor: `customer:${customerId}`,
      action: reply === "accepted" ? "quote.accepted" : "quote.declined",
      entity: wanted,
      detail: `${target.headcount} pers. · ${((target.totalCents ?? 0) / 100).toFixed(2)} €`,
    });
  });

  return { ok: true, reference: wanted, status: reply };
}

/**
 * Chiffre un devis — geste de l'ATELIER, pas du client.
 *
 * Il existe ici parce que la démonstration a besoin d'un devis chiffré pour
 * montrer l'écran « Devis prêt » et le geste d'acceptation. L'écran client ne
 * l'expose jamais : un client qui pourrait fixer son propre prix n'aurait pas
 * de devis, il aurait une caisse.
 */
export function priceQuote(reference: string, totalCents: number): boolean {
  const wanted = reference.trim().toUpperCase();
  if (!Number.isFinite(totalCents) || totalCents <= 0) return false;
  const quote = (readDb().professionalQuotes ?? []).find((candidate) => candidate.id === wanted);
  if (!quote || quote.status !== "requested") return false;
  const now = new Date().toISOString();
  mutateDb((db) => {
    const target = (db.professionalQuotes ?? []).find((candidate) => candidate.id === wanted);
    if (!target) return;
    target.totalCents = Math.round(totalCents);
    target.status = "quoted";
    target.answeredAt = now;
    db.audit.push({
      id: randomUUID(),
      at: now,
      actor: "staff:atelier",
      action: "quote.priced",
      entity: wanted,
      detail: `${(Math.round(totalCents) / 100).toFixed(2)} €`,
    });
  });
  return true;
}
