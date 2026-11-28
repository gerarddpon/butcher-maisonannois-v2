"use server";

/**
 * Server Actions — compte, préférences, adresses, notifications.
 * ────────────────────────────────────────────────────────────────────────────
 * Toutes commencent par `requireCustomer()` : l'identité vient de la session
 * serveur, jamais d'un champ caché du formulaire. Un identifiant de client posté
 * à la main ne peut donc pas viser le compte d'un autre.
 */

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { mutateDb } from "@/portal/data/store";
import { requireCustomer } from "@/portal/auth/guard";
import { generateRecoveryCodes } from "@/portal/auth/totp";
import { confirmWithPassword, pauseAccount, setAllConsents } from "@/portal/services/account";
import { answerQuote, requestQuote } from "@/portal/services/quotes";
import { activeSessions, currentSession, endSession, revokeOtherSessions, revokeSession } from "@/portal/auth/session";
import {
  cancelErasure,
  changePassword,
  confirmConsent,
  requestDataAction,
  requestErasure,
  saveAddress,
  deleteAddress,
  setConsent,
  updateProfile,
} from "@/portal/services/account";
import { requestExport } from "@/portal/services/privacy";
import { enableTotp, totpStateFor } from "@/portal/services/business";
import { clearEnrolment, pendingEnrolment, provisioningUri, startEnrolment } from "@/portal/auth/totp";
import { setPreference } from "@/portal/services/notifications";
import type { NotificationCategory } from "@/portal/data/store";
import { bool, done, fail, list, str } from "./forms";

/* ── Profil et allergènes (F-05) ─────────────────────────────────────────── */

export async function updateProfileAction(data: FormData): Promise<void> {
  const customer = await requireCustomer("/account/preferences");
  const result = updateProfile(customer, {
    firstName: str(data, "firstName", 80),
    lastName: str(data, "lastName", 80),
    phone: str(data, "phone", 40),
    allergens: list(data, "allergens"),
    allergyNotes: str(data, "allergyNotes", 1000),
    butcheryNotes: str(data, "butcheryNotes", 1000),
    /* La langue n'est plus réglable ici (GAP-19) : le portail est livré en
     * français, et une préférence de langue sans traduction derrière elle
     * était un faux réglage. Le champ n'existe plus dans le formulaire, donc
     * on ne le lit plus — relire un champ absent aurait silencieusement
     * ramené le compte à « fr » à chaque enregistrement de profil. */
  });
  if (!result.ok) fail("/account/preferences", result.field === "phone" ? "telephone-invalide" : "champ-requis");
  revalidatePath("/account/preferences");
  done("/account/preferences", "profil-enregistre");
}

/**
 * Le numéro de téléphone, depuis la page des notifications (capture 4).
 *
 * Cette action ne touche QUE le téléphone. Un formulaire de notifications n'a
 * pas à pouvoir renvoyer le prénom, les allergènes ou la langue : accepter le
 * profil entier depuis cette page ouvrirait un chemin d'écriture qui n'a rien
 * à y faire, et ferait dépendre l'enregistrement d'un numéro de champs que la
 * page n'affiche pas.
 */
export async function updateChannelsAction(data: FormData): Promise<void> {
  const customer = await requireCustomer("/account/notifications");
  const phone = str(data, "phone", 40);
  const result = updateProfile(customer, {
    firstName: customer.firstName,
    lastName: customer.lastName,
    phone,
    allergens: customer.allergens,
    allergyNotes: customer.allergyNotes,
    butcheryNotes: customer.butcheryNotes,
    locale: customer.locale,
  });
  if (!result.ok) fail("/account/notifications", result.field === "phone" ? "telephone-invalide" : "champ-requis");
  revalidatePath("/account/notifications");
  done("/account/notifications", "canaux-enregistres");
}

/* ── Mot de passe (F-03 / F-14) ──────────────────────────────────────────── */

export async function changePasswordAction(data: FormData): Promise<void> {
  const customer = await requireCustomer("/account/settings");
  const result = changePassword(customer, str(data, "current", 400), str(data, "next", 400), str(data, "confirm", 400));
  if (!result.ok) {
    const code = result.field === "current" ? "mot-de-passe-incorrect" : result.field === "confirm" ? "mot-de-passe-different" : /12 caractères/.test(result.error) ? "mot-de-passe-court" : /externe/.test(result.error) ? "mot-de-passe-externe" : "mot-de-passe-identique";
    fail("/account/settings", code);
  }
  done("/account/settings", "mot-de-passe-modifie");
}

/* ── Sessions (F-14) ─────────────────────────────────────────────────────── */

/**
 * Fermeture d'une session précise.
 *
 * L'identifiant vient du formulaire, donc du client : il ne peut pas être cru.
 * On vérifie qu'il appartient bien au client connecté avant toute chose, et on
 * refuse de fermer la session courante ici — c'est « Se déconnecter » qui le
 * fait, avec son propre effet de bord sur le cookie.
 */
export async function revokeOneSessionAction(data: FormData): Promise<void> {
  const context = await currentSession();
  if (!context) fail("/account/login", "identifiants");
  const sessionId = str(data, "sessionId", 80);
  if (!sessionId) fail("/account/settings", "session-inconnue");
  if (sessionId === context.session.id) fail("/account/settings", "session-courante");
  const owned = activeSessions(context.customer.id).some((session) => session.id === sessionId);
  if (!owned) fail("/account/settings", "session-inconnue");
  revokeSession(sessionId);
  fail("/account/settings", "sessions-fermees");
}

export async function revokeOtherSessionsAction(): Promise<void> {
  const context = await currentSession();
  if (!context) fail("/account/login", "identifiants");
  const count = revokeOtherSessions(context.customer.id, context.session.id);
  fail("/account/settings", count > 0 ? "sessions-fermees" : "aucune-session");
}

/* ── Consentements (F-07) ────────────────────────────────────────────────── */

export async function setConsentAction(data: FormData): Promise<void> {
  const customer = await requireCustomer("/account/privacy");
  const purpose = str(data, "purpose", 40) as "marketing_email" | "marketing_sms" | "analytics" | "product_personalisation" | "events_invitations" | "profiling";
  const granted = bool(data, "granted");
  const result = await setConsent(customer, purpose, granted);
  if (!result.ok) fail("/account/privacy", "marketing-seulement");
  /* `pending` n'est pas un détail : un accord d'observation est déjà actif,
   * annoncer « en attente de confirmation » décrirait un état qui n'existe
   * pas et ferait douter le client de son propre clic. */
  /* Un retrait d'accord est un SUCCÈS, pas une erreur : il est immédiat et il
   * répond exactement à ce que le client a demandé. Passé par `fail()`, il
   * s'affichait avec `role="alert"` et un ton de danger — un lecteur d'écran
   * l'interrompt pour annoncer que quelque chose s'est mal passé, alors que
   * la demande a abouti. Les trois issues de cette action passent donc par
   * `done()` : `role="status"`, ton neutre. Mesuré par
   * `scripts/audit-feedback.cjs`, qui lit la source. */
  if (!granted) done("/account/privacy", "consentement-retire");
  done("/account/privacy", result.pending ? "consentement-en-attente" : "consentement-accorde");
}

export async function confirmConsentAction(data: FormData): Promise<void> {
  const customer = await requireCustomer("/account/preferences");
  const result = await confirmConsent(customer.id, str(data, "secret", 100));
  if (!result.ok) fail("/account/preferences", "lien-invalide");
  done("/account/preferences", "consentement-confirme");
}

/* ── Suppression et demandes RGPD (F-07) ─────────────────────────────────── */

export async function requestErasureAction(data: FormData): Promise<void> {
  const customer = await requireCustomer("/account/privacy");
  /* Deux verrous, pas un : le mot de passe prouve qui agit, la case cochée
   * prouve que la conséquence a été lue. Un compte sans mot de passe (OAuth)
   * est dispensé du premier — il n'en a pas. */
  if (customer.passwordHash) {
    const password = str(data, "password", 200);
    if (!password || !confirmWithPassword(customer, password)) fail("/account/privacy", "mot-de-passe-invalide");
  }
  if (str(data, "acknowledge", 5) !== "on") fail("/account/privacy", "confirmation-requise");
  await requestErasure(customer, str(data, "erasureNote", 1000) || str(data, "note", 1000));
  revalidatePath("/account/privacy");
  fail("/account/privacy", "suppression-demandee");
}

export async function cancelErasureAction(): Promise<void> {
  const customer = await requireCustomer("/account/privacy");
  cancelErasure(customer);
  revalidatePath("/account/privacy");
  done("/account/privacy", "suppression-annulee");
}

export async function requestDataActionAction(data: FormData): Promise<void> {
  const customer = await requireCustomer("/account/privacy");
  const type = str(data, "type", 20) as "rectification" | "objection" | "restriction";
  requestDataAction(customer, type, str(data, "detail", 1000) || str(data, "note", 1000));
  done("/account/privacy", "demande-enregistree");
}

/* ── Export (F-07) ───────────────────────────────────────────────────────── */

export async function exportDataAction(): Promise<void> {
  const customer = await requireCustomer("/account/privacy");
  const result = requestExport(customer);
  if (!result.ok) fail("/account/privacy", "export-indisponible");
  done("/account/privacy", "export-pret");
}

/* ── Adresses (F-13 / F-14) ──────────────────────────────────────────────── */

export async function saveAddressAction(data: FormData): Promise<void> {
  const customer = await requireCustomer("/account/addresses");
  const id = str(data, "id", 60) || undefined;
  const result = saveAddress(
    customer.id,
    {
      label: str(data, "label", 60) || "Adresse",
      recipient: str(data, "recipient", 120),
      street: str(data, "street", 200),
      postalCode: str(data, "postalCode", 10),
      city: str(data, "city", 120),
      country: str(data, "country", 60) || "France",
      phone: str(data, "phone", 40),
      deliveryNotes: str(data, "deliveryNotes", 400),
      accessCode: str(data, "accessCode", 40),
      isDefaultDelivery: bool(data, "isDefaultDelivery"),
      isDefaultBilling: bool(data, "isDefaultBilling"),
    },
    id,
  );
  if (!result.ok) fail("/account/addresses", "adresse-incomplete");
  revalidatePath("/account/addresses");
  done("/account/addresses", "adresse-enregistree");
}

export async function deleteAddressAction(data: FormData): Promise<void> {
  const customer = await requireCustomer("/account/addresses");
  deleteAddress(customer.id, str(data, "id", 60));
  revalidatePath("/account/addresses");
  done("/account/addresses", "adresse-supprimee");
}

/* ── Notifications (F-12) ────────────────────────────────────────────────── */

export async function setPreferenceAction(data: FormData): Promise<void> {
  const customer = await requireCustomer("/account/notifications");
  const category = str(data, "category", 40) as NotificationCategory;
  const channel = str(data, "channel", 10) === "sms" ? "sms" : "email";
  await setPreference(customer.id, category, channel, bool(data, "enabled"));
  revalidatePath("/account/notifications");
  done("/account/notifications", "preference-enregistree");
}

/* ── Double facteur TOTP (F-14), depuis « Compte et sécurité » ──────────────
 * Trois actions, même motif en deux temps qu'à l'enrôlement professionnel :
 * on ouvre un secret, on l'affiche une fois, on le confirme par un premier
 * code. Rien n'est actif avant la confirmation — un secret affiché puis
 * abandonné expire en quinze minutes.
 *
 * La garde est `requireCustomer` : l'identité vient de la session, pas d'un
 * champ posté. Le secret ne sort jamais d'ici en clair — seul l'URI
 * `otpauth://` est présentée, et elle n'est jamais journalisée. */

const SETTINGS_PATH = "/account/settings";

export async function startTotpEnrolmentAction(): Promise<void> {
  const customer = await requireCustomer(SETTINGS_PATH);
  if (totpStateFor(customer.id).enabled) fail(SETTINGS_PATH, "totp-deja-actif");
  startEnrolment(customer.id);
  revalidatePath(SETTINGS_PATH);
  done(SETTINGS_PATH, "totp-a-confirmer");
}

export async function confirmTotpEnrolmentAction(data: FormData): Promise<void> {
  const customer = await requireCustomer(SETTINGS_PATH);
  const code = str(data, "code", 10).replace(/\s/g, "");
  const secret = pendingEnrolment(customer.id);
  if (!secret) fail(SETTINGS_PATH, "totp-expire");
  const result = enableTotp(customer.id, secret, code);
  if (!result.ok) fail(SETTINGS_PATH, "totp-incorrect");
  clearEnrolment(customer.id);
  revalidatePath(SETTINGS_PATH);
  done(SETTINGS_PATH, "totp-active");
}

export async function cancelTotpEnrolmentAction(): Promise<void> {
  const customer = await requireCustomer(SETTINGS_PATH);
  clearEnrolment(customer.id);
  revalidatePath(SETTINGS_PATH);
  done(SETTINGS_PATH, "totp-annule");
}

/** Ce que l'écran a besoin de savoir — jamais le secret. */
export async function totpEnrolmentView(): Promise<{ enabledAt: string | null; uri: string | null }> {
  const customer = await requireCustomer(SETTINGS_PATH);
  const state = totpStateFor(customer.id);
  const secret = pendingEnrolment(customer.id);
  return {
    enabledAt: state.enabledAt,
    uri: secret ? provisioningUri(secret, customer.email) : null,
  };
}

/* ── Sécurité : codes de récupération, appareils, pause ──────────────────── */

/**
 * Trace d'audit depuis une action. Le service `account` garde son propre
 * `audit()` privé ; ici on écrit la même ligne, avec la même forme, pour que
 * le journal ne contienne pas deux formats selon qui a écrit.
 */
function recordAudit(customer: { id: string }, action: string, detail: string): void {
  mutateDb((db) => {
    db.audit.push({
      id: crypto.randomUUID(),
      at: new Date().toISOString(),
      actor: `customer:${customer.id}`,
      action,
      entity: customer.id,
      detail,
    });
  });
}

/**
 * Génère huit codes de récupération et les rend UNE fois.
 *
 * Le retour passe par l'URL plutôt que par le magasin : `?codes=…` ne
 * contient que les codes du client qui vient de les demander, dans sa propre
 * réponse, et la page les affiche puis les oublie au rechargement. Les laisser
 * en magasin aurait voulu dire qu'ils y restent.
 */
export async function generateRecoveryCodesAction(): Promise<void> {
  const customer = await requireCustomer("/account/settings");
  const codes = generateRecoveryCodes(customer.id);
  recordAudit(customer, "account.recovery_codes_generated", `${codes.length} codes générés`);
  revalidatePath("/account/settings");
  redirect(`/account/settings?codes=${encodeURIComponent(codes.join(","))}#codes-recuperation`);
}

/** Ferme toutes les autres sessions. La session courante reste ouverte. */
export async function revokeOtherDevicesAction(): Promise<void> {
  const customer = await requireCustomer("/account/settings");
  const context = await currentSession();
  if (!context) done("/account/login", "session-courante");
  const closed = revokeOtherSessions(customer.id, context.session.id);
  recordAudit(customer, "account.devices_revoked", `${closed} session(s) fermée(s)`);
  revalidatePath("/account/settings");
  done("/account/settings", closed > 0 ? "appareils-clos" : "aucun-appareil");
}

/**
 * Met le compte en pause. La session se ferme dans la foulée : un compte en
 * pause qui resterait ouvert à l'écran ne serait pas en pause.
 */
export async function pauseAccountAction(): Promise<void> {
  const customer = await requireCustomer("/account/settings");
  const result = await pauseAccount(customer);
  if (!result.ok) fail("/account/settings", "action-indisponible");
  await endSession();
  redirect("/account/login?ok=compte-en-pause");
}

/* ── Devis professionnel (capture 11) ────────────────────────────────────── */

/**
 * Une demande de devis se dépose depuis l'espace professionnel et nulle part
 * ailleurs : c'est le seul endroit où le RIB, le SIREN et l'interlocuteur
 * atelier sont connus. Le retour ramène sur la page avec le numéro `DEV-…`,
 * parce que c'est ce numéro qu'on cite au téléphone.
 */
export async function requestQuoteAction(data: FormData): Promise<void> {
  const customer = await requireCustomer("/account/business");
  const result = requestQuote({
    customerId: customer.id,
    email: customer.email,
    subject: str(data, "subject", 180),
    details: str(data, "details", 2000),
    headcount: Number(str(data, "headcount", 10)),
    eventDate: str(data, "eventDate", 10),
  });

  if (!result.ok) fail("/account/business", `devis-${result.error}`, { ancre: "devis" });
  revalidatePath("/account/business");
  done("/account/business", "devis-envoye", { dossier: result.reference });
}

/**
 * Accepter ou refuser un devis chiffré (GAP-21).
 *
 * `<form action>` lié à deux boutons qui portent chacun leur valeur : un seul
 * geste, deux issues. Le service refuse un devis non chiffré ou déjà répondu,
 * donc un second clic sur un formulaire resté ouvert ne change rien.
 */
export async function answerQuoteAction(data: FormData): Promise<void> {
  const customer = await requireCustomer("/account/business");
  const reply = str(data, "reply", 20) === "accepted" ? "accepted" : "declined";
  const result = answerQuote(customer.id, str(data, "reference", 40), reply);
  if (!result.ok) {
    const code =
      result.error === "pas-chiffre" ? "devis-pas-chiffre" : result.error === "deja-repondu" ? "devis-deja-repondu" : "devis-introuvable";
    fail("/account/business", code, { ancre: "devis" });
  }
  revalidatePath("/account/business");
  done("/account/business", reply === "accepted" ? "devis-accepte" : "devis-refuse", { ancre: "devis" });
}

/* ── Consentements en bloc (capture 10) ────────────────────────────────────
 * « Tout refuser » n'est pas un raccourci de confort : le RGPD demande que
 * refuser soit aussi simple qu'accepter. Sans ce bouton, un client devait
 * éteindre six interrupteurs un par un pour dire non — une friction qui, mise
 * en face d'un « tout accepter » d'un clic, oriente le choix.
 *
 * Ce qui n'est PAS touché : les traitements nécessaires (commande, facture,
 * sécurité). Ils ne reposent pas sur le consentement, et un bouton ne peut pas
 * retirer un droit que la loi impose.
 */
export async function setAllConsentsAction(data: FormData): Promise<void> {
  const customer = await requireCustomer("/account/privacy");
  const granted = str(data, "granted", 6) === "true";
  const results = await setAllConsents(customer, granted);
  revalidatePath("/account/privacy");
  /* Un consentement accordé par lot demande une confirmation par e-mail : on
   * le dit, plutôt que d'afficher « c'est enregistré » sur un geste qui n'est
   * pas encore effectif. */
  if (granted && results.pending > 0) {
    done("/account/privacy", "consentements-attente", { combien: String(results.pending) });
  }
  done("/account/privacy", granted ? "consentements-accordes" : "consentements-retires");
}
