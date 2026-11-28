/**
 * ══ LA BOUTIQUE PARLE AU SERVEUR ═══════════════════════════════════════════
 *
 * ── Le problème, en une phrase ────────────────────────────────────────────
 * Le tunnel de commande est un composant client. Il concluait la commande dans
 * un tableau en mémoire du navigateur, puis redirigeait vers la confirmation.
 * Le serveur n'en savait rien, et l'espace client encore moins : une commande
 * passée en boutique n'apparaissait jamais dans « Mes commandes ».
 *
 * ── Ce que fait ce module, et ce qu'il ne fait pas ────────────────────────
 * Il **dépose** la commande auprès du serveur (`POST /api/commandes`) et rend
 * un compte-rendu honnête. Il ne décide de rien, ne recalcule rien et ne
 * bloque pas le parcours si le dépôt échoue :
 *
 *   · la commande existe déjà côté boutique — le client a payé, le numéro est
 *     affiché, la confirmation est due. La faire échouer parce qu'un dépôt
 *     secondaire n'a pas abouti serait punir le client pour notre panne ;
 *   · mais on ne prétend pas non plus que tout va bien. L'état du dépôt est
 *     remonté à l'appelant, la commande est mise en file localement, et une
 *     nouvelle tentative part au chargement suivant. Le client voit une
 *     confirmation ; l'espace client voit la commande dès que le dépôt passe.
 *
 * ── Pourquoi une file locale ─────────────────────────────────────────────
 * Un onglet fermé trop tôt, un réseau coupé au mauvais moment : sans file, la
 * commande serait perdue pour l'espace client alors qu'elle existe pour la
 * boutique. La file vit dans le `localStorage` du même navigateur, se vide à
 * la première occasion, et ne contient **que** des commandes déjà confirmées.
 * Elle est bornée (dix entrées) : ce n'est pas un journal, c'est un tampon.
 */

import type { Order } from "@/core/domain/orders";

/** Où l'on dépose. Relatif : le serveur qui a servi la page est le bon. */
const ENDPOINT = "/api/commandes";
const QUEUE_KEY = "ma-maison-file-commandes-v1";
const MAX_QUEUE = 10;

export type DepositResult =
  | {
      ok: true;
      reference: string;
      created: boolean;
      invoiceNumber: string | null;
      compte: string;
      /** Cagnotte réellement imputée par le serveur (centimes). */
      wallet: { points: number; cents: number };
    }
  | { ok: false; reason: "reseau" | "refus" | "inconnu"; detail: string };

type QueueEntry = { order: Order; at: string };

function readQueue(): QueueEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(QUEUE_KEY);
    const parsed = raw ? (JSON.parse(raw) as QueueEntry[]) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeQueue(entries: QueueEntry[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(QUEUE_KEY, JSON.stringify(entries.slice(0, MAX_QUEUE)));
  } catch {
    /* quota dépassé : le dépôt en ligne reste la seule voie, on ne bloque rien */
  }
}

function enqueue(order: Order): void {
  const queue = readQueue().filter((entry) => entry.order.reference !== order.reference);
  writeQueue([{ order, at: new Date().toISOString() }, ...queue]);
}

function dequeue(reference: string): void {
  writeQueue(readQueue().filter((entry) => entry.order.reference !== reference));
}

/** Envoie une commande au serveur. Ne lève jamais : rend un compte-rendu. */
export async function depositOrder(order: Order): Promise<DepositResult> {
  try {
    const response = await fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ order }),
      /* Le cookie de session doit partir : c'est lui qui prouve à qui la
       * commande appartient quand le client est connecté. */
      credentials: "same-origin",
    });

    if (response.status === 401) {
      /* Session absente : c'est un parcours invité, ce n'est pas une erreur.
       * La commande est acceptée au nom de l'adresse saisie, et rejoindra le
       * compte si celui-ci est créé avec la même adresse. */
      enqueue(order);
      return { ok: false, reason: "reseau", detail: "session absente — dépôt mis en attente" };
    }

    if (!response.ok) {
      const body = (await response.json().catch(() => ({}))) as { error?: string };
      enqueue(order);
      return { ok: false, reason: "refus", detail: body.error ?? `HTTP ${response.status}` };
    }

    const body = (await response.json()) as {
      reference: string;
      created: boolean;
      invoiceNumber: string | null;
      compte: string;
      wallet?: { points: number; cents: number };
    };
    dequeue(order.reference);
    return { ok: true, ...body, wallet: body.wallet ?? { points: 0, cents: 0 } };
  } catch (error) {
    /* Réseau coupé, onglet fermé, serveur en train de redémarrer : on garde la
     * commande de côté plutôt que de la perdre. */
    enqueue(order);
    return { ok: false, reason: "reseau", detail: error instanceof Error ? error.message : "inconnu" };
  }
}

/**
 * Vide la file des dépôts en attente. Appelée au chargement de la boutique (et
 * après chaque commande) : dès que le serveur répond, les commandes passées
 * hors ligne rejoignent l'espace client sans que personne n'ait à y penser.
 */
export async function flushPendingOrders(): Promise<number> {
  const queue = readQueue();
  if (queue.length === 0) return 0;
  let done = 0;
  for (const entry of queue) {
    const result = await depositOrder(entry.order);
    if (result.ok) done += 1;
    else break; /* le serveur ne répond pas : inutile d'insister sur la suite */
  }
  return done;
}

/** Combien de commandes attendent un dépôt — pour l'écran de confirmation. */
export function pendingOrderCount(): number {
  return readQueue().length;
}
