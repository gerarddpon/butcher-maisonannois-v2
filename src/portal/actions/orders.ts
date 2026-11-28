"use server";

/**
 * Server Actions — commandes et accès invité (F-01, F-05, F-13).
 * ────────────────────────────────────────────────────────────────────────────
 * Deux choses se jouent ici, et il faut les tenir ensemble :
 *
 *   · **l'accès** — un invité prouve la maîtrise de son adresse par un code à six
 *     chiffres ; le jeton qui en résulte ne vaut que pour cette commande ;
 *   · **les gestes** — modifier le retrait, annuler, régler le solde. Chacun est
 *     arbitré par le service d'habilitation, jamais par la page : c'est la seule
 *     façon d'éviter qu'un formulaire posté à la main contourne une échéance.
 *
 * Aucun montant ne vient du formulaire : le serveur relit la commande (H4).
 */

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { checkToken, consumeToken, issueToken, normalizeEmail } from "@/portal/auth/tokens";
import { closeOrderSession, openOrderSession, openStatusAccess, orderAccess } from "@/portal/auth/order-access";
import { clearFailures, peekThrottle, recordFailure } from "@/portal/auth/throttle";
import { constantTimeDelay } from "@/portal/services/account";
import { findOrder, setOrderOverride } from "@/portal/services/orders";
import { availableOrderChangeSlotFromRepositories } from "@/portal/services/order-slots";
import { savePortalOrderFulfilment } from "@/portal/services/portal-orders";
import { orderEntitlements } from "@/portal/core/entitlements";
import { deliverOutboxNotifications, enqueue, enqueueAndDeliver, revealOtp } from "@/portal/services/notifications";
import { currentCustomer } from "@/portal/auth/session";
import { requireCustomer } from "@/portal/auth/guard";
import { sendAtelierMessage } from "@/portal/services/atelier";
import { done, fail, list, str } from "./forms";

/* ── G1 : accès « statut » (référence + e-mail ou téléphone) ─────────────── */

export async function statusAccessAction(data: FormData): Promise<void> {
  const startedAt = Date.now();
  const reference = str(data, "reference", 40).toUpperCase();
  const identity = str(data, "identity", 200);
  const order = await findOrder(reference);

  // Comparer uniquement des numéros complets : un suffixe vide ou court ne
  // prouve pas l'identité. Accepter les formes françaises usuelles équivalentes.
  const phoneKey = (value: string): string | null => {
    const compact = value.replace(/[\s.\-()]/g, "");
    if (!/^\+?\d+$/.test(compact)) return null;
    const digits = compact.replace(/^\+/, "");
    const national = digits.startsWith("0033") ? digits.slice(4) : digits.startsWith("33") && digits.length === 11 ? digits.slice(2) : digits;
    const key = national.length === 10 && national.startsWith("0") ? national.slice(1) : national;
    return /^\d{9}$/.test(key) ? key : null;
  };
  const suppliedPhone = phoneKey(identity);
  const storedPhone = order ? phoneKey(order.customerPhone) : null;
  const matches =
    order !== null &&
    ((identity.length > 0 && normalizeEmail(order.customerEmail) === normalizeEmail(identity)) ||
      (suppliedPhone !== null && storedPhone !== null && suppliedPhone === storedPhone));

  /* Réponse identique dans les deux cas, et durée constante : ni le message ni
   * le temps de réponse ne disent si la commande existe. */
  await constantTimeDelay(startedAt, 350);
  if (!matches || !order) fail("/track", "acces-refuse");

  const { secret } = issueToken({ kind: "order_access", email: order.customerEmail, orderRef: order.reference });
  await openStatusAccess(secret);
  redirect(`/track/${encodeURIComponent(order.reference)}`);
}

/* ── G2 : demande de code à six chiffres ─────────────────────────────────── */

export async function requestOrderCodeAction(data: FormData): Promise<void> {
  const startedAt = Date.now();
  const reference = str(data, "reference", 40).toUpperCase();
  const order = await findOrder(reference);
  const back = `/track/${encodeURIComponent(reference || "inconnue")}`;

  if (!order) {
    await constantTimeDelay(startedAt, 350);
    done(back, "code-envoye");
  }

  const key = `otp:${normalizeEmail(order.customerEmail)}`;
  const gate = peekThrottle(key);
  if (gate.blocked) fail(back, "trop-d-essais");

  /* ── Le défaut ─────────────────────────────────────────────────────────
   * Le code partait bien, mais la réponse renvoyait sur `back`, c'est-à-dire
   * l'écran de DEMANDE. Or l'écran de SAISIE ne s'affiche que si
   * `query.etape === "code"` (page.tsx). Conséquence : la demande réussie
   * ramenait le visiteur sur le bouton « Envoyer le code » avec un message
   * « code envoyé », et **le champ de saisie n'existait nulle part** — sauf
   * en trichant l'URL à la main. Le parcours sans compte était donc cassé
   * juste après l'étape qui marchait.
   *
   * L'action de VÉRIFICATION, elle, utilisait déjà `?etape=code` ; les deux
   * doivent parler la même langue. `fail()` reste le bon véhicule ici : le
   * message « code envoyé » est un fait à afficher, pas une erreur, et le
   * système d'alias le rend correctement (voir `forms.ts`). */
  const backToEntry = `${back}?etape=code`;

  const { secret, expiresAt } = issueToken({ kind: "order_otp", email: order.customerEmail, orderRef: order.reference });
  const queuedOtpNotification = await enqueue({
    customer: null,
    email: order.customerEmail,
    category: "payment_request",
    orderRef: order.reference,
    subject: `Votre code d'accès — commande ${order.reference}`,
    body:
      `Votre code à six chiffres : ${secret}\n\nIl est valable 10 minutes et ne fonctionne que pour cette commande. ` +
      `Si vous n'avez pas demandé ce code, ignorez ce message : il expirera de lui-même.`,
    /* Le code part au client, il ne reste pas dans la trace. */
    redact: [secret],
  });
  /* …et il reste consultable par la démonstration, hors de la file, jusqu'à
   * l'expiration du jeton. Voir `revealOtp` : c'est une faille assumée, pas
   * une fonctionnalité. */
  revealOtp(order.reference, order.customerEmail, secret, expiresAt);
  await deliverOutboxNotifications(queuedOtpNotification ? [queuedOtpNotification.id] : []);

  await constantTimeDelay(startedAt, 350);
  /* Commande inconnue : on renvoie sur l'écran de demande, pas de saisie.
   * Un code n'a pas été envoyé, il n'y a rien à saisir — et surtout, la
   * différence de destination ne doit rien dire sur l'existence de la
   * commande. Les deux écrans sont atteignables sans compte, la réponse
   * visible reste « code envoyé » dans les deux cas. */
  done(order ? backToEntry : back, "code-envoye");
}

/* ── G2 : vérification du code, ouverture du détail ──────────────────────── */

export async function verifyOrderCodeAction(data: FormData): Promise<void> {
  const reference = str(data, "reference", 40).toUpperCase();
  const code = str(data, "code", 12).replace(/\s/g, "");
  const order = await findOrder(reference);
  if (!order) redirect("/track?erreur=commande-introuvable");

  const key = `otp:${normalizeEmail(order.customerEmail)}`;
  const gate = peekThrottle(key);
  if (gate.blocked) fail(`/track/${encodeURIComponent(order.reference)}?etape=code`, "trop-d-essais");

  const check = checkToken(code, "order_otp");
  if (!check.ok || check.token.orderRef?.toUpperCase() !== order.reference.toUpperCase()) {
    recordFailure(key);
    const codeKey = check.ok === false && check.reason === "expired" ? "code-expire" : "code-incorrect";
    fail(`/track/${encodeURIComponent(order.reference)}?etape=code`, codeKey);
  }

  consumeToken(code, "order_otp");
  clearFailures(key);
  const { secret } = issueToken({ kind: "order_access", email: order.customerEmail, orderRef: order.reference });
  await openOrderSession(secret);
  redirect(`/track/${encodeURIComponent(order.reference)}`);
}

/* ── Modification de la remise (F-13) ────────────────────────────────────── */

export async function changeFulfilmentAction(data: FormData): Promise<void> {
  const reference = str(data, "reference", 40).toUpperCase();
  const access = await orderAccess(reference);
  if (access.level !== "member" && access.level !== "guest") fail("/track", "acces-refuse");

  const order = access.order;
  const entitlements = orderEntitlements(order);
  const target = `/account/orders/${encodeURIComponent(order.reference)}`;

  if (!entitlements.items.change_fulfilment.available) fail(target, "creneau-verrouille");

  const choice = str(data, "slotChoice", 100);
  /* Le choix de la liste n'est qu'une aide d'interface : toutes les règles,
   * les commandes actives et les plafonds configurés sont recalculés ici. */
  const slot = await availableOrderChangeSlotFromRepositories(order, choice);
  if (!slot) fail(target, "creneau-indisponible");

  const mode = slot.mode;
  const slotDate = slot.date;
  const slotTime = slot.startTime;
  const modeLabel = mode === "delivery" ? "Livraison" : "Retrait";

  await savePortalOrderFulfilment(
    order.reference,
    {
      mode,
      slotDate,
      slotStartTime: slotTime,
      slotLabel: `${modeLabel} · ${slot.label}`,
      note: `[modifiée par le client le ${new Date().toISOString()}]`,
    },
    access.level === "member" ? `customer:${access.order.customerId}` : "guest",
  );

  await enqueueAndDeliver({
    customer: null,
    email: order.customerEmail,
    category: "order_confirmation",
    orderRef: order.reference,
    subject: `Commande ${order.reference} modifiée`,
    body: `Votre commande est désormais prévue en ${mode === "delivery" ? "livraison" : "retrait"} le ${slotDate} à ${slotTime}.`,
  });

  revalidatePath(target);
  done(target, "modification-enregistree");
}

/* ── Annulation (F-13) ───────────────────────────────────────────────────── */

export async function cancelOrderAction(data: FormData): Promise<void> {
  const reference = str(data, "reference", 40).toUpperCase();
  const access = await orderAccess(reference);
  if (access.level !== "member" && access.level !== "guest") fail("/track", "acces-refuse");

  const order = access.order;
  const entitlements = orderEntitlements(order);
  const target = `/account/orders/${encodeURIComponent(order.reference)}`;
  if (!entitlements.items.cancel.available) fail(target, "action-indisponible");

  /* Le motif d'annulation. Facultatif — on ne force personne à se justifier —
   * mais s'il est donné, il est borné et enregistré : une annulation doit
   * rester explicable. Sans ce champ, l'écran demande une confirmation qui ne
   * laisse aucune trace, ce qui revient à ne rien demander. */
  const MOTIFS = [
    "changement-d-avis",
    "erreur-de-commande",
    "date-indisponible",
    "autre",
  ];
  const motifBrut = str(data, "reason", 280).trim();
  const motifCode = str(data, "reasonCode", 40).trim();
  const motif = [
    MOTIFS.includes(motifCode) ? motifCode : null,
    motifBrut || null,
  ].filter(Boolean).join(" · ").slice(0, 280) || null;

  const customer = await currentCustomer();
  await setOrderOverride(order.reference, { cancelledAt: new Date().toISOString(), cancellationReason: motif }, customer ? `customer:${customer.id}` : "guest");

  /* Les arrhes restent acquises (art. L. 214-1) : le message doit le dire avant
   * que le client ne le découvre sur son relevé. */
  await enqueueAndDeliver({
    customer: null,
    email: order.customerEmail,
    category: "order_confirmation",
    orderRef: order.reference,
    subject: `Commande ${order.reference} annulée`,
    body:
      `Votre commande est annulée. Les arrhes versées (${(order.deposit.amountCents / 100).toFixed(2)} €) restent acquises à la boutique : ` +
      `c'est la contrepartie du droit de dédit prévue à l'article L. 214-1 du Code de la consommation.\n` +
      `Si l'annulation vient de la boutique, elles vous seraient rendues doublées.`,
  });
  revalidatePath(target);
  done(target, "annulation-enregistree");
}

/* ── Règlement du solde (F-08) ───────────────────────────────────────────── */

export async function payBalanceAction(data: FormData): Promise<void> {
  const reference = str(data, "reference", 40).toUpperCase();
  const access = await orderAccess(reference);
  if (access.level !== "member" && access.level !== "guest") fail("/track", "acces-refuse");

  const order = access.order;
  const entitlements = orderEntitlements(order);
  const target = `/account/orders/${encodeURIComponent(order.reference)}`;
  if (!entitlements.items.pay_balance.available) fail(target, "action-indisponible");

  /* En démonstration, le solde est marqué réglé. En production, cette action
   * créerait une intention de paiement et redirigerait vers le PSP : la commande
   * ne serait soldée qu'à la réception du webhook signé. */
  await setOrderOverride(
    order.reference,
    { balanceSettledAt: new Date().toISOString() },
    access.level === "member" ? `customer:${access.order.customerId}` : "guest",
  );
  revalidatePath(target);
  done(target, "solde-regle");
}

/* ── Fermeture de l'accès invité ─────────────────────────────────────────── */

export async function closeOrderAccessAction(): Promise<void> {
  await closeOrderSession();
  redirect("/track");
}

/* ── Message à l'atelier (capture 3.3) ──────────────────────────────────────
 * Le chemin de retour est celui de la commande concernée : on renvoie le
 * client là où il a cliqué, avec son accusé. L'identité vient de la session ;
 * la commande est revérifiée côté service, parce qu'un champ `reference`
 * posté à la main ne prouve rien.
 *
 * La pièce jointe n'est décrite que par sa fiche : le magasin de démonstration
 * n'est pas un seau d'octets, et en production le fichier passerait par le
 * stockage objet sans jamais transiter par la base. */
export async function sendAtelierMessageAction(data: FormData): Promise<void> {
  const reference = str(data, "reference", 40).toUpperCase();
  const back = `/account/orders/${reference}`;
  const customer = await requireCustomer(back);

  /* Le champ de fichier est facultatif : un `<input type="file">` vide envoie
   * une entrée de taille 0 et de nom vide, qu'il ne faut pas confondre avec
   * une absence. */
  const file = data.get("attachment");
  let attachment: { name: string; type: string; size: number; kind: "image" | "document" } | null = null;
  if (file && typeof file !== "string" && file.size > 0) {
    attachment = {
      name: file.name.slice(0, 120),
      type: file.type,
      size: file.size,
      kind: file.type.startsWith("image/") ? "image" : "document",
    };
  }

  const result = await sendAtelierMessage({
    customerId: customer.id,
    email: customer.email,
    orderRef: reference,
    subjects: list(data, "subjects"),
    body: str(data, "body", 2000),
    attachment,
  });

  if (!result.ok) fail(back, `atelier-${result.error}`);
  revalidatePath(back);
  done(back, "atelier-message-envoye");
}
