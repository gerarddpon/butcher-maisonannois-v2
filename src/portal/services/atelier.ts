/**
 * Messages du client à l'atelier — consignes de préparation.
 * ────────────────────────────────────────────────────────────────────────────
 * L'atelier prépare une commande à partir d'un bon. Tout ce que le client sait
 * de sa pièce — épaisseur, parage, conditionnement, une allergie qui ne
 * concerne pas la pesée — doit arriver sur ce bon AVANT la préparation. Sans
 * ce fil, ces consignes n'existaient que dans la tête de qui passait au
 * comptoir, et la commande repartait découpée comme les autres.
 *
 * Un message n'est pas une réclamation. Il ne crée aucun droit, n'ouvre aucun
 * délai, ne notifie personne en dehors de l'atelier : c'est une instruction.
 * Le distinguer de `claims` est une décision de modèle, pas de vocabulaire —
 * confondre les deux ferait apparaître des « dossiers SAV » pour une demande
 * d'épaisseur.
 *
 * Le service se plie aux vues : il rend les sujets dans l'ordre de la capture
 * et refuse ce qu'un formulaire ne peut pas produire (corps vide, aucun sujet,
 * pièce jointe de plus de 5 Mo).
 */

import type { AtelierMessage } from "@/portal/data/store";
import { portalRepositories } from "@/portal/repositories/factory";
import { ordersForEmail } from "@/portal/services/orders";

/* Les libellés vivent dans `atelier-constants` : la modale est un composant
 * client et ne peut pas importer ce fichier-ci, qui lit le disque. Une seule
 * liste, ré-exportée ici pour les lecteurs serveur. */
export { ATELIER_SUBJECTS, ATELIER_MAX_BYTES, type AtelierSubject } from "@/portal/services/atelier-constants";
import { ATELIER_SUBJECTS, ATELIER_MAX_BYTES, type AtelierSubject } from "@/portal/services/atelier-constants";

const isSubject = (value: string): value is AtelierSubject =>
  ATELIER_SUBJECTS.some((subject) => subject.id === value);

/** Les messages d'une commande, du plus récent au plus ancien. */
export async function atelierMessagesFor(orderRef: string, customerId: string): Promise<AtelierMessage[]> {
  const messages = await portalRepositories().atelierMessages.listForCustomerOrder(customerId, orderRef);
  return [...messages].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

export type AtelierMessageInput = {
  customerId: string;
  email: string;
  orderRef: string;
  subjects: string[];
  body: string;
  attachment: { name: string; type: string; size: number; kind: "image" | "document" } | null;
};

export type AtelierMessageResult = { ok: true; id: string } | { ok: false; error: "commande" | "sujet" | "message" | "piece" };

/**
 * Enregistre un message. Les gardes sont celles qu'un formulaire ne peut pas
 * contourner depuis le navigateur : la commande doit appartenir au client, le
 * corps doit dire quelque chose, la pièce jointe doit respecter la limite.
 */
export async function sendAtelierMessage(input: AtelierMessageInput): Promise<AtelierMessageResult> {
  const order = (await ordersForEmail(input.email)).find((candidate) => candidate.reference === input.orderRef);
  if (!order) return { ok: false, error: "commande" };

  const subjects = input.subjects.filter(isSubject);
  if (subjects.length === 0) return { ok: false, error: "sujet" };

  const body = input.body.trim();
  if (body.length < 5) return { ok: false, error: "message" };

  if (input.attachment && input.attachment.size > ATELIER_MAX_BYTES) return { ok: false, error: "piece" };

  const created = await portalRepositories().atelierMessages.createForCustomer({
    customerId: input.customerId,
    email: input.email,
    orderRef: input.orderRef,
    subjects,
    body,
    attachment: input.attachment,
    createdAt: new Date().toISOString(),
    readByAtelierAt: null,
  });

  return { ok: true, id: created.id };
}

/** Résumé d'un message pour l'affichage : sujets lisibles, date, pièce. */
export function describeAtelierMessage(message: AtelierMessage) {
  return {
    ...message,
    subjectLabels: message.subjects.map(
      (id) => ATELIER_SUBJECTS.find((subject) => subject.id === id)?.label ?? id,
    ),
    pending: message.readByAtelierAt === null,
  };
}
