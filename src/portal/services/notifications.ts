/**
 * F-12a (transactionnel et sécurité) + F-12b (préférences et marketing).
 * ────────────────────────────────────────────────────────────────────────────
 * Patron *outbox* : une notification est d'abord écrite dans le magasin, puis
 * « envoyée ». Une panne d'envoi ne perd donc pas le message, elle le laisse en
 * file avec son compteur d'essais — c'est le comportement attendu d'un système
 * qui porte des accusés de rétractation et des avis de rappel.
 *
 * Hiérarchie tenue :
 *   · **obligatoire** (confirmation, avis de rappel, accusé de rétractation…) :
 *     jamais filtré par les préférences, jamais dépendant du consentement
 *     marketing (R21 le dit explicitement pour les rappels) ;
 *   · **marketing** : opt-in explicite, retrait aussi simple que l'octroi.
 */

import { mutateDb, readDb, type NotificationCategory, type NotificationPreference, type PortalCustomer } from "@/portal/data/store";
import { portalRepositories } from "@/portal/repositories/factory";

type CategoryMeta = {
  label: string;
  description: string;
  mandatory: boolean;
  channels: ("email" | "sms")[];
};

export const CATEGORIES: Record<NotificationCategory, CategoryMeta> = {
  order_confirmation: {
    label: "Confirmation de commande",
    description: "Contrat et informations de rétractation, sur support durable.",
    mandatory: true,
    channels: ["email"],
  },
  order_ready: { label: "Commande prête", description: "Votre commande vous attend.", mandatory: true, channels: ["email", "sms"] },
  order_dispatched: { label: "Commande expédiée", description: "Départ de la boutique.", mandatory: true, channels: ["email", "sms"] },
  delivery_reminder: { label: "Rappel de livraison", description: "La veille du créneau.", mandatory: true, channels: ["email", "sms"] },
  payment_request: { label: "Demande de paiement", description: "Paiement ou authentification forte.", mandatory: true, channels: ["email"] },
  deposit_due: { label: "Acompte à régler", description: "Échéance d'un versement d'avance.", mandatory: true, channels: ["email"] },
  refund_processed: { label: "Remboursement", description: "Remboursement effectué.", mandatory: true, channels: ["email"] },
  safety_notice: {
    label: "Avis de sécurité",
    description: "Rappel produit : envoyé même si vous avez refusé le marketing.",
    mandatory: true,
    channels: ["email", "sms"],
  },
  withdrawal_acknowledgement: {
    label: "Accusé de rétractation",
    description: "Accusé horodaté sur support durable.",
    mandatory: true,
    channels: ["email"],
  },
  claim_update: { label: "Suivi de réclamation", description: "Réponse de la boutique.", mandatory: true, channels: ["email"] },
  marketing: {
    label: "Offres et nouveautés",
    description: "Nécessite votre accord, retirable à tout moment.",
    mandatory: false,
    channels: ["email", "sms"],
  },
};

const DEFAULTS: NotificationCategory[] = Object.keys(CATEGORIES) as NotificationCategory[];

/** Matrice de préférences d'un client, valeurs par défaut comprises. */
export async function preferencesFor(customerId: string): Promise<NotificationPreference[]> {
  const stored = await portalRepositories().notificationPreferences.listForCustomer(customerId);
  const matrix: NotificationPreference[] = [];
  for (const category of DEFAULTS) {
    for (const channel of CATEGORIES[category].channels) {
      const existing = stored.find((preference) => preference.category === category && preference.channel === channel);
      matrix.push(
        existing ?? {
          id: `${customerId}:${category}:${channel}`,
          customerId,
          category,
          channel,
          /* Les obligations sont actives et verrouillées ; le marketing est
           * fermé par défaut (opt-in). */
          enabled: CATEGORIES[category].mandatory,
          mandatory: CATEGORIES[category].mandatory,
        },
      );
    }
  }
  return matrix;
}

export async function setPreference(
  customerId: string,
  category: NotificationCategory,
  channel: "email" | "sms",
  enabled: boolean,
): Promise<void> {
  const meta = CATEGORIES[category];
  /* Les catégories obligatoires sont verrouillées. Les entrées de formulaire
   * inconnues ou canaux non utilisés ne créent aucune préférence. */
  if (!meta || meta.mandatory || !meta.channels.includes(channel)) return;
  await portalRepositories().notificationPreferences.upsertForCustomer(customerId, { category, channel, enabled });
}

export type EnqueueInput = {
  customer: Pick<PortalCustomer, "id" | "email"> | null;
  email: string;
  category: NotificationCategory;
  subject: string;
  body: string;
  orderRef?: string;
  channel?: "email" | "sms";
  /**
   * Secrets à **masquer dans le corps conservé** : le message part avec son
   * code, la trace garde le message sans lui.
   *
   * Le jeton d'accès est déjà haché en base (`portal/auth/tokens.ts`) ; la file
   * d'envoi, elle, gardait le corps entier — donc un code à six chiffres
   * **vivant**, valable dix minutes, lisible par quiconque ouvre le magasin.
   * Hacher le jeton et publier le même secret en clair deux lignes plus loin
   * n'est pas une protection, c'est une décoration.
   *
   * Ce qui est masqué ne l'est que dans la TRACE. L'envoi, lui, doit bien
   * porter le code — sinon le client ne le reçoit jamais. Le fournisseur réel
   * l'aurait reçu et ne l'aurait pas conservé ; c'est ce comportement qu'on
   * imite.
   */
  redact?: string[];
};

/**
 * Met un message en file. Le filtrage est ici, pas chez l'appelant :
 *   · obligatoire → toujours mis en file ;
 *   · marketing → seulement si la préférence est active ET le consentement
 *     correspondant accordé.
 * Renvoie `null` quand le message est volontairement supprimé (opposition).
 */
/* ══ LE RÉVÉLATEUR DE DÉMONSTRATION ════════════════════════════════════════
 * Le code n'étant plus dans la file, la recette — et l'écran de suivi en
 * démonstration — n'auraient plus aucun moyen de le connaître. On le range
 * donc **hors de la file**, sous une clé qui dit ce qu'elle est : `otpReveal`.
 *
 * Une entrée par commande (pas une par envoi), écrasée à chaque émission, et
 * purgée dès l'expiration du jeton. `redact` garantit qu'aucun corps n'est
 * relisible ; ceci garantit qu'une démonstration reste possible sans mentir
 * sur ce qui est stocké.
 */
export function revealOtp(orderRef: string, email: string, code: string, expiresAt: string): void {
  mutateDb((db) => {
    const now = Date.now();
    db.otpReveal = (db.otpReveal ?? []).filter(
      (entry) => entry.orderRef !== orderRef && new Date(entry.expiresAt).getTime() > now,
    );
    db.otpReveal.push({ orderRef, email, code, createdAt: new Date(now).toISOString(), expiresAt });
  });
}

/** Le dernier code émis pour une commande, s'il est encore valable. */
export function revealedOtp(orderRef: string): string | null {
  const entry = readDb().otpReveal?.find(
    (candidate) => candidate.orderRef === orderRef && new Date(candidate.expiresAt).getTime() > Date.now(),
  );
  return entry?.code ?? null;
}

export async function enqueue(input: EnqueueInput) {
  const channel = input.channel ?? "email";
  const meta = CATEGORIES[input.category];
  /* Une catégorie inconnue ou un canal absent de sa définition ne doit pas
   * produire une ligne d'outbox. */
  if (!meta || !meta.channels.includes(channel)) return null;

  /* La marque de rédaction. Elle est visible dans la trace : un message qui a
   * porté un secret le dit, au lieu de laisser croire qu'il n'en portait pas. */
  const redactedBody = input.redact?.length
    ? input.redact.reduce((text, secret) => (secret ? text.split(secret).join("••••••") : text), input.body)
    : input.body;

  /* L'adaptateur Mock vérifie préférence + preuve de consentement + pause au
   * moment atomique de l'enqueue marketing. Un futur adaptateur API doit tenir
   * cette même règle côté serveur; tant qu'il n'est pas qualifié, il échoue
   * fermé au lieu de relire le JSON local. */
  return portalRepositories().notificationOutbox.enqueue({
    customerId: input.customer?.id ?? null,
    email: input.email,
    category: input.category,
    channel,
    subject: input.subject,
    body: redactedBody,
    mandatory: meta.mandatory,
    orderRef: input.orderRef ?? null,
  });
}

/**
 * Traite exclusivement les IDs détenus par l'action serveur qui vient de les
 * créer. En Mock, « envoyé » est une transition d'état de démonstration, pas un
 * transport e-mail/SMS. Le repository API reste fermé tant qu'il n'est pas
 * qualifié; aucun appel ne peut vider la file globale par effet de bord.
 */
export function deliverOutboxNotifications(notificationIds: readonly string[]): Promise<number> {
  const uniqueIds = [...new Set(notificationIds)];
  if (uniqueIds.length === 0) return Promise.resolve(0);
  return portalRepositories().notificationOutbox.deliverQueuedByIds(uniqueIds);
}

/** Enqueue puis traite uniquement la ligne créée par cet appel métier. */
export async function enqueueAndDeliver(input: EnqueueInput): Promise<string | null> {
  const queued = await enqueue(input);
  if (!queued) return null;
  await deliverOutboxNotifications([queued.id]);
  return queued.id;
}

/* ── Compteur de messages non lus (Décision #4) ────────────────────────────
 *
 * CE QUE LE MODÈLE AVAIT, ET CE QU'IL N'AVAIT PAS.
 *
 * L'outbox ne portait aucun état de lecture : ni `readAt`, ni `unread`. Marie a
 * quatre messages dans le magasin — un accusé de rétractation, un rappel de
 * retrait, une confirmation, un avis de sécurité — tous datés d'un passé
 * récent, dont trois qu'elle n'a jamais ouverts. Compter « tout l'outbox »
 * comme « non lu » aurait donc affiché 4 indéfiniment, y compris après qu'elle
 * les ait lus : un badge qui ne s'éteint jamais n'informe pas, il décore — et
 * il finit par être ignoré.
 *
 * LA SOLUTION RETENUE : une date de dernière consultation, pas un drapeau par
 * message.
 *
 *   · Aucun champ n'est ajouté à `OutboxNotification`. L'outbox est une trace
 *     d'envoi, pas une boîte de réception ; y écrire un état de lecture
 *     mélangerait les deux registres, et il faudrait une migration pour chaque
 *     message historique.
 *   · La consultation est un FAIT ou une DÉCLARATION : on enregistre, dans le
 *     journal d'audit qui existe déjà, que la page des notifications a été
 *     ouverte à telle heure par tel compte. Un message est « non lu » s'il est
 *     postérieur à cette date.
 *   · Corollaire honnête, et il faut le dire : ouvrir la page vaut pour avoir
 *     vu. C'est le comportement de la plupart des boîtes de réception, et c'est
 *     le seul qui ne demande pas de JavaScript pour effacer un badge.
 *   · `seenAt` vaut `null` quand le compte n'a jamais ouvert la page : tout ce
 *     qui est arrivé depuis la création du compte est alors non lu, ce qui est
 *     exact.
 *
 * Le compteur ne dit jamais « 0 » : il ne s'affiche pas. Un badge vide est du
 * bruit.
 * ────────────────────────────────────────────────────────────────────────── */

/** Messages postérieurs à la dernière consultation — jamais un total brut. */
export function unreadNotificationCount(customerId: string): Promise<number> {
  return portalRepositories().notificationOutbox.unreadCountForCustomer(customerId);
}

/** Marque la consultation uniquement si un message nouveau existe. */
export function markNotificationsSeen(customerId: string, email: string): Promise<void> {
  return portalRepositories().notificationOutbox.markSeenForCustomer(customerId, email);
}

export function outboxFor(customerId: string) {
  return portalRepositories().notificationOutbox.listForCustomer(customerId);
}

/** Order-detail history is loaded through the selected repository and scoped to its owner. */
export function outboxForOrder(orderRef: string, customerId: string, orderEmail: string) {
  return portalRepositories().notificationOutbox.listForCustomerOrder(customerId, orderRef, orderEmail);
}
