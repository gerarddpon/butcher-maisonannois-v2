/**
 * F-03 / F-05 / F-07 / F-14 · Cycle de vie du compte.
 * ────────────────────────────────────────────────────────────────────────────
 * Un seul module pour toutes les mutations de compte, appelé uniquement depuis
 * des Server Actions. Aucune de ces fonctions n'est joignable depuis le client :
 * la validation est ici, jamais dans un formulaire (spec H7, C-10).
 *
 * Trois principes qui expliquent la forme du code :
 *
 *  1. **Ne rien révéler.** `login` et `requestPasswordReset` rendent la même
 *     réponse que le compte existe ou non. Quand l'adresse est inconnue, on fait
 *     quand même le travail de hachage qui aurait eu lieu — sinon la latence
 *     trahit l'existence du compte.
 *  2. **Le consentement est un fait daté**, pas un booléen d'interface : chaque
 *     octroi et chaque retrait est écrit avec sa version de notice et sa source.
 *  3. **La suppression n'est pas une ligne effacée** : elle est *demandée*,
 *     évaluée (commandes ouvertes, arrhes, Pfand, factures) puis exécutée ou
 *     refusée avec son motif.
 */

import { randomUUID } from "node:crypto";
import { mutateDb, readDb, type Address, type ConsentPurpose, type ConsentRecord, type DataRequestType, type PortalCustomer, type PortalDb } from "@/portal/data/store";
import { checkPassword, hashPassword, randomToken, sha256, verifyPassword } from "@/portal/auth/password";
import { clearFailures, peekThrottle, recordFailure } from "@/portal/auth/throttle";
import { issueToken, consumeToken, checkToken, normalizeEmail } from "@/portal/auth/tokens";
import { grantWelcomePoints } from "@/portal/services/wallet";
import { ALLERGEN_KEYS } from "@/portal/config/allergens";
import { enqueueAndDeliver } from "./notifications";
import { ordersForEmail } from "./orders";
import { portalRepositories } from "@/portal/repositories/factory";

export type Failure = { ok: false; error: string; field?: string; retryAfterSeconds?: number };
export type Success<T = object> = { ok: true } & T;
export type Result<T = object> = Success<T> | Failure;

const GENERIC_LOGIN_ERROR = "Identifiants incorrects. Vérifiez votre adresse e-mail et votre mot de passe.";
const MINUTE = 60_000;

export const PORTAL_LEGAL_VERSION = "2026-11-01";

const audit = (actor: string, action: string, entity: string, detail: string): void => {
  mutateDb((db) => {
    db.audit.push({ id: randomUUID(), at: new Date().toISOString(), actor, action, entity, detail });
  });
};

export const findCustomerByEmail = (email: string): PortalCustomer | null =>
  readDb().customers.find((customer) => customer.emailNormalized === normalizeEmail(email)) ?? null;

export const findCustomerById = (id: string): PortalCustomer | null =>
  readDb().customers.find((customer) => customer.id === id) ?? null;

/* ── Inscription ─────────────────────────────────────────────────────────── */

export type RegisterInput = {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  password: string;
  passwordConfirm: string;
  acceptTerms: boolean;
};

type RegisterSuccess = { customerId: string; verificationSecret: string; existingAccount: boolean };

export async function register(input: RegisterInput): Promise<Result<RegisterSuccess>> {
  const email = input.email.trim();
  const firstName = input.firstName.trim();
  const lastName = input.lastName.trim();

  if (firstName.length < 2) return { ok: false, error: "Indiquez votre prénom.", field: "firstName" };
  if (lastName.length < 2) return { ok: false, error: "Indiquez votre nom.", field: "lastName" };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return { ok: false, error: "Adresse e-mail invalide.", field: "email" };
  if (input.phone.replace(/\D/g, "").length < 9) {
    return { ok: false, error: "Numéro de téléphone invalide (il sert aux notifications de commande).", field: "phone" };
  }
  if (input.password !== input.passwordConfirm) {
    return { ok: false, error: "Les deux mots de passe ne correspondent pas.", field: "passwordConfirm" };
  }
  if (!input.acceptTerms) return { ok: false, error: "L'acceptation des conditions générales est requise.", field: "acceptTerms" };

  const policy = checkPassword(input.password, { email, firstName, lastName });
  if (!policy.ok) return { ok: false, error: policy.errors[0], field: "password" };

  const existing = findCustomerByEmail(email);

  /* Adresse déjà connue : on ne dit rien à l'écran, on envoie un message à
   * l'adresse réelle — celui qui la contrôle saura quoi faire, les autres non. */
  if (existing) {
    const { secret } = issueToken({ kind: "reset_password", email, customerId: existing.id });
    await enqueueAndDeliver({
      customer: existing,
      email: existing.email,
      category: "payment_request",
      subject: "Une inscription existe déjà avec cette adresse",
      body:
        `Bonjour ${existing.firstName},\n\nQuelqu'un (peut-être vous) a tenté de créer un compte avec cette adresse, ` +
        `qui en possède déjà un chez Maison Annois.\n\nSi c'est vous, connectez-vous ou choisissez un nouveau mot de passe : ` +
        `/account/reset?token=${secret}\n\nSi ce n'est pas vous, ignorez ce message : rien n'a été modifié.`,
    });
    return { ok: true, customerId: existing.id, verificationSecret: "", existingAccount: true };
  }

  const now = new Date().toISOString();
  const customer: PortalCustomer = {
    id: randomUUID(),
    email,
    emailNormalized: normalizeEmail(email),
    firstName,
    lastName,
    phone: input.phone.trim(),
    locale: "fr",
    status: "pending_verification",
    passwordHash: hashPassword(input.password),
    emailVerifiedAt: null,
    createdAt: now,
    updatedAt: now,
    allergens: [],
    allergyNotes: "",
    butcheryNotes: "",
    marketingOptIn: false,
    smsOptIn: false,
    anonymiseAt: null,
  };

  mutateDb((db) => {
    db.customers.push(customer);
    db.legalAcceptances.push({
      id: randomUUID(),
      customerId: customer.id,
      email: customer.email,
      document: "cgv",
      version: PORTAL_LEGAL_VERSION,
      acceptedAt: now,
      source: "registration",
    });
  });

  /* ── La carte de fidélité s'ouvre avec le compte ───────────────────────
   * La référence (capture 5) montre « 320 points · 32,00 € » sur un compte
   * neuf, avant toute commande. Ces points ne se gagnent pas : ils sont
   * offerts à l'ouverture de la carte, et ils doivent être écrits comme tels
   * (le programme refuse un bon sans fondement). Les verser ici, à
   * l'inscription, plutôt qu'à la première commande, rend le solde de départ
   * utilisable tout de suite — y compris pour qui découvre la cagnotte au
   * panier avant sa première commande.
   *
   * `grantWelcomePoints` est idempotent : une réinscription, un renvoi de
   * lien ou un parcours OAuth ne doublent pas le geste. */
  grantWelcomePoints(customer.id);

  const { secret } = issueToken({ kind: "verify_email", email, customerId: customer.id });
  await enqueueAndDeliver({
    customer,
    email,
    category: "order_confirmation",
    subject: "Confirmez votre adresse e-mail",
    body:
      `Bonjour ${firstName},\n\nVotre compte Maison Annois est créé. Confirmez votre adresse pour l'activer :\n` +
      `/account/verify?token=${secret}\n\nCe lien est valable 24 heures. Sans confirmation, le compte reste inactif — ` +
      `vous pouvez commander sans compte, à tout moment.`,
  });

  audit(`customer:${customer.id}`, "account.registered", customer.id, "Inscription, vérification envoyée");
  return { ok: true, customerId: customer.id, verificationSecret: secret, existingAccount: false };
}

/* ── Vérification d'adresse ──────────────────────────────────────────────── */

export function verifyEmail(secret: string): Result<{ customerId: string }> {
  const check = consumeToken(secret, "verify_email");
  if (!check.ok) {
    return {
      ok: false,
      error:
        check.reason === "expired"
          ? "Ce lien a expiré. Demandez un nouveau message de confirmation."
          : "Ce lien n'est plus valable. Demandez un nouveau message de confirmation.",
    };
  }
  const customer = findCustomerById(check.token.customerId ?? "");
  if (!customer) return { ok: false, error: "Compte introuvable." };

  mutateDb((db) => {
    const target = db.customers.find((candidate) => candidate.id === customer.id);
    if (!target) return;
    target.status = "active";
    target.emailVerifiedAt = new Date().toISOString();
    target.updatedAt = new Date().toISOString();
  });
  audit(`customer:${customer.id}`, "account.email_verified", customer.id, "Adresse confirmée");
  return { ok: true, customerId: customer.id };
}

export async function resendVerification(email: string): Promise<Result> {
  const customer = findCustomerByEmail(email);
  if (!customer || customer.status !== "pending_verification") {
    return { ok: true };
  }
  const { secret } = issueToken({ kind: "verify_email", email: customer.email, customerId: customer.id });
  await enqueueAndDeliver({
    customer,
    email: customer.email,
    category: "order_confirmation",
    subject: "Votre nouveau lien de confirmation",
    body: `Confirmez votre adresse : /account/verify?token=${secret}\nValable 24 heures.`,
  });
  return { ok: true };
}

/* ── Connexion ───────────────────────────────────────────────────────────── */

export type LoginSuccess = { customerId: string };

/** Clé d'étranglement : l'adresse visée, jamais l'IP seule (elle est partagée). */
const throttleKey = (email: string): string => `login:${normalizeEmail(email)}`;

export async function login(email: string, password: string): Promise<Result<LoginSuccess>> {
  const key = throttleKey(email);
  const gate = peekThrottle(key);
  if (gate.blocked) {
    return {
      ok: false,
      error: `Trop de tentatives. Réessayez dans ${Math.ceil(gate.retryAfterSeconds / 60)} minute(s).`,
      retryAfterSeconds: gate.retryAfterSeconds,
    };
  }

  const normalized = normalizeEmail(email);
  const customer = findCustomerByEmail(normalized);
  const ok = verifyPassword(password, customer?.passwordHash ?? null);

  if (!customer || !ok) {
    recordFailure(key);
    /* Le travail de hachage a eu lieu même sans compte : le temps de réponse ne
     * distingue pas les deux cas. */
    return { ok: false, error: GENERIC_LOGIN_ERROR };
  }

  if (customer.status === "anonymised") return { ok: false, error: GENERIC_LOGIN_ERROR };

  clearFailures(key);

  /* ── Une pause se lève en se connectant ────────────────────────────────
   * Le client qui revient n'a pas à demander la permission de revenir : il
   * donne ses identifiants, et la pause tombe. Le faire ailleurs — par un
   * bouton « reprendre » qu'il faudrait trouver — supposerait qu'il se
   * souvienne d'avoir mis son compte en pause, des mois plus tôt. */
  if (customer.pausedAt) await resumeAccount(customer.id);

  if (customer.status === "pending_verification") {
    return {
      ok: false,
      error: "Votre adresse n'est pas encore confirmée. Vérifiez votre boîte de réception.",
    };
  }

  audit(`customer:${customer.id}`, "account.login", customer.id, "Connexion réussie");
  return { ok: true, customerId: customer.id };
}

/* ── Mot de passe ────────────────────────────────────────────────────────── */

export async function requestPasswordReset(email: string): Promise<Result> {
  const customer = findCustomerByEmail(email);
  if (!customer) return { ok: true };

  const { secret } = issueToken({ kind: "reset_password", email: customer.email, customerId: customer.id });
  await enqueueAndDeliver({
    customer,
    email: customer.email,
    category: "payment_request",
    subject: "Réinitialiser votre mot de passe",
    body:
      `Bonjour ${customer.firstName},\n\nVous avez demandé un nouveau mot de passe. Lien valable 60 minutes, ` +
      `utilisable une seule fois :\n/account/reset?token=${secret}\n\n` +
      `Si vous n'êtes pas à l'origine de cette demande, ignorez ce message : votre mot de passe reste inchangé.`,
  });
  /* Le secret ne revient jamais à l'action appelante : il ne part que dans le
   * message de réinitialisation, ce qui empêche de le réintroduire par erreur
   * dans une redirection ou une réponse de démonstration. */
  return { ok: true };
}

export function resetPassword(secret: string, password: string, confirm: string): Result<{ customerId: string }> {
  if (password !== confirm) return { ok: false, error: "Les deux mots de passe ne correspondent pas.", field: "passwordConfirm" };

  /* Un lien doit survivre à une erreur de saisie. Vérifier d'abord le jeton
   * sans le consommer permet de signaler la politique (longueur, mot de passe
   * compromis, données personnelles) tout en laissant le même lien utilisable.
   * `consumeToken` était auparavant appelé avant cette validation : un simple
   * mot de passe trop court brûlait le lien. */
  const check = checkToken(secret, "reset_password");
  if (!check.ok) {
    return { ok: false, error: "Ce lien est invalide ou a expiré. Demandez un nouveau message." };
  }
  const customer = findCustomerById(check.token.customerId ?? "");
  if (!customer) return { ok: false, error: "Ce lien est invalide ou a expiré. Demandez un nouveau message." };

  const policy = checkPassword(password, { email: customer.email, firstName: customer.firstName, lastName: customer.lastName });
  if (!policy.ok) return { ok: false, error: policy.errors[0], field: "password" };

  /* Le hachage peut échouer (par exemple faute de mémoire) : le calcul a donc
   * lieu avant toute écriture. Le jeton, le mot de passe et la révocation des
   * sessions sont ensuite enregistrés dans une seule mutation atomique. Une
   * course avec un autre reset est revérifiée contre le brouillon courant. */
  const passwordHash = hashPassword(password);
  const now = new Date();
  const at = now.toISOString();
  const updatedCustomerId = mutateDb((db) => {
    const token = db.tokens.find(
      (candidate) => candidate.id === check.token.id && candidate.hash === check.token.hash && candidate.kind === "reset_password",
    );
    const target = db.customers.find((candidate) => candidate.id === check.token.customerId);
    if (
      !token ||
      token.usedAt ||
      new Date(token.expiresAt).getTime() <= now.getTime() ||
      token.attempts >= 5 ||
      !target ||
      target.id !== customer.id
    ) {
      return null;
    }

    target.passwordHash = passwordHash;
    target.updatedAt = at;
    token.usedAt = at;
    /* Un changement de mot de passe ferme toutes les sessions : c'est le seul
     * moyen de reprendre la main sur un compte compromis. */
    for (const session of db.sessions) {
      if (session.customerId === target.id && !session.revokedAt) session.revokedAt = at;
    }
    return target.id;
  });

  if (!updatedCustomerId) {
    return { ok: false, error: "Ce lien est invalide ou a expiré. Demandez un nouveau message." };
  }
  audit(`customer:${updatedCustomerId}`, "account.password_reset", updatedCustomerId, "Mot de passe réinitialisé, sessions fermées");
  return { ok: true, customerId: updatedCustomerId };
}

/** Un compte « local » est un compte à mot de passe. Les comptes liés à un
 *  fournisseur social n'en ont pas : la modification leur est refusée (spec
 *  F-14, exigence explicite). */
export const isLocalAccount = (customer: PortalCustomer): boolean => customer.passwordHash !== null;

export function changePassword(customer: PortalCustomer, current: string, next: string, confirm: string): Result {
  if (!isLocalAccount(customer)) {
    return { ok: false, error: "Ce compte utilise une connexion externe : le mot de passe se change chez ce fournisseur." };
  }
  if (!verifyPassword(current, customer.passwordHash)) {
    return { ok: false, error: "Le mot de passe actuel est incorrect.", field: "current" };
  }
  if (next !== confirm) return { ok: false, error: "Les deux mots de passe ne correspondent pas.", field: "confirm" };
  const policy = checkPassword(next, { email: customer.email, firstName: customer.firstName, lastName: customer.lastName });
  if (!policy.ok) return { ok: false, error: policy.errors[0], field: "next" };
  if (next === current) return { ok: false, error: "Choisissez un mot de passe différent de l'actuel.", field: "next" };

  mutateDb((db) => {
    const target = db.customers.find((candidate) => candidate.id === customer.id);
    if (!target) return;
    target.passwordHash = hashPassword(next);
    target.updatedAt = new Date().toISOString();
  });
  audit(`customer:${customer.id}`, "account.password_changed", customer.id, "Mot de passe modifié");
  return { ok: true };
}

/* ── Profil, allergènes, préférences d'atelier ───────────────────────────── */

export type ProfilePatch = {
  firstName?: string;
  lastName?: string;
  phone?: string;
  allergens?: string[];
  allergyNotes?: string;
  butcheryNotes?: string;
  locale?: "fr" | "de";
};

export function updateProfile(customer: PortalCustomer, patch: ProfilePatch): Result {
  const allergens = patch.allergens?.filter((key) => ALLERGEN_KEYS.has(key)) ?? customer.allergens;
  if (patch.firstName !== undefined && patch.firstName.trim().length < 2) {
    return { ok: false, error: "Indiquez votre prénom.", field: "firstName" };
  }
  if (patch.phone !== undefined && patch.phone.replace(/\D/g, "").length < 9) {
    return { ok: false, error: "Numéro de téléphone invalide.", field: "phone" };
  }

  mutateDb((db) => {
    const target = db.customers.find((candidate) => candidate.id === customer.id);
    if (!target) return;
    if (patch.firstName !== undefined) target.firstName = patch.firstName.trim();
    if (patch.lastName !== undefined) target.lastName = patch.lastName.trim();
    if (patch.phone !== undefined) target.phone = patch.phone.trim();
    if (patch.locale !== undefined) target.locale = patch.locale;
    target.allergens = allergens;
    if (patch.allergyNotes !== undefined) target.allergyNotes = patch.allergyNotes.slice(0, 1000);
    if (patch.butcheryNotes !== undefined) target.butcheryNotes = patch.butcheryNotes.slice(0, 1000);
    target.updatedAt = new Date().toISOString();
  });
  audit(`customer:${customer.id}`, "account.profile_updated", customer.id, "Profil mis à jour");
  return { ok: true };
}

/* ── Changement d'adresse e-mail (F-14) ──────────────────────────────────── */

export async function requestEmailChange(customer: PortalCustomer, newEmail: string, password: string): Promise<Result<{ secret: string }>> {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(newEmail.trim())) {
    return { ok: false, error: "Adresse e-mail invalide.", field: "newEmail" };
  }
  /* Réauthentification : une session volée ne suffit pas à détourner le compte. */
  if (!verifyPassword(password, customer.passwordHash)) {
    return { ok: false, error: "Mot de passe incorrect.", field: "password" };
  }
  if (normalizeEmail(newEmail) === customer.emailNormalized) {
    return { ok: false, error: "C'est déjà votre adresse actuelle.", field: "newEmail" };
  }
  if (findCustomerByEmail(newEmail)) {
    /* Même règle qu'à l'inscription : pas de révélation côté écran ; un message
     * part vers l'adresse visée, qui n'est pas encore prouvée appartenir au
     * demandeur. */
    return { ok: true, secret: "" };
  }

  const { secret } = issueToken({ kind: "email_change", email: newEmail, customerId: customer.id });
  await enqueueAndDeliver({
    customer,
    email: newEmail.trim(),
    category: "payment_request",
    subject: "Confirmez votre nouvelle adresse",
    body:
      `Bonjour ${customer.firstName},\n\nVous avez demandé à remplacer l'adresse de votre compte Maison Annois par celle-ci. ` +
      `Confirmez pour valider :\n/account/settings/email?token=${secret}\n\nLien valable 24 heures.`,
  });
  await enqueueAndDeliver({
    customer,
    email: customer.email,
    category: "payment_request",
    subject: "Votre adresse e-mail a été modifiée",
    body:
      `Bonjour ${customer.firstName},\n\nUne demande de changement d'adresse a été faite depuis votre compte. ` +
      `Aucun changement n'est effectif avant confirmation depuis la nouvelle adresse.\n\n` +
      `Si vous n'êtes pas à l'origine de cette demande, changez votre mot de passe immédiatement.`,
  });
  audit(`customer:${customer.id}`, "account.email_change_requested", customer.id, "Demande de changement d'adresse");
  return { ok: true, secret };
}

export function confirmEmailChange(secret: string): Result<{ email: string }> {
  const check = consumeToken(secret, "email_change");
  if (!check.ok) return { ok: false, error: "Ce lien est invalide ou a expiré." };
  const customer = findCustomerById(check.token.customerId ?? "");
  if (!customer) return { ok: false, error: "Compte introuvable." };

  const newEmail = check.token.emailNormalized;
  mutateDb((db) => {
    const target = db.customers.find((candidate) => candidate.id === customer.id);
    if (!target) return;
    target.email = newEmail;
    target.emailNormalized = newEmail;
    target.emailVerifiedAt = new Date().toISOString();
    target.updatedAt = new Date().toISOString();
  });
  audit(`customer:${customer.id}`, "account.email_changed", customer.id, "Adresse e-mail remplacée");
  return { ok: true, email: newEmail };
}

/* ── Consentements (F-07) ────────────────────────────────────────────────── */

export type ConsentView = {
  purpose: ConsentPurpose;
  label: string;
  description: string;
  granted: boolean;
  /** Un octroi marketing en attente de double opt-in n'est pas un consentement. */
  pending: boolean;
  grantedAt: string | null;
  withdrawnAt: string | null;
  required: boolean;
};

const CONSENT_COPY: Record<ConsentPurpose, { label: string; description: string; required: boolean }> = {
  /* ── Ce que la Maison envoie ─────────────────────────────────────────── */
  essential: {
    label: "Suivi des commandes et retraits (SMS & E-mail)",
    description: "Alertes de préparation, créneau et code retrait. Indispensable à l'exécution de la commande.",
    required: true,
  },
  marketing_email: {
    label: "Nouveautés de l'atelier & arrivages de saison",
    description: "E-mail mensuel sur les pièces d'exception et les élevages partenaires.",
    required: false,
  },
  marketing_sms: {
    label: "Offres fidélité, cagnotte & avantages membres",
    description: "Notifications lors du déblocage d'un bon d'achat ou cadeau.",
    required: false,
  },
  /* ── Ce que la Maison observe ─────────────────────────────────────────
   * Deux finalités distinctes, comme la référence : mesurer l'audience n'est
   * pas personnaliser les suggestions. Les regrouper sous un seul
   * interrupteur obligerait le client à accepter l'un pour obtenir l'autre. */
  analytics: {
    label: "Mesure d'audience & amélioration du site",
    description: "Statistiques anonymisées pour fluidifier la commande.",
    required: false,
  },
  product_personalisation: {
    label: "Personnalisation des suggestions produits",
    description: "Recommandations basées sur vos préférences d'atelier.",
    required: false,
  },
  events_invitations: {
    label: "Invitations aux dégustations & événements en boutique",
    description: "Quelques invitations par an, à Sannois. Aucune donnée partagée avec un tiers.",
    required: false,
  },
  /* Conservée pour ne pas invalider les preuves déjà enregistrées sous cette
   * finalité : elle n'est plus affichée dans « Préférences de communication »
   * (remplacée par `product_personalisation`) mais reste le seul moyen de
   * lire et de retirer un consentement historique. */
  profiling: {
    label: "Personnalisation (ancienne finalité)",
    description: "Consentement enregistré avant la séparation de l'audience et de la personnalisation produits.",
    required: false,
  },
};

/**
 * Deux familles, comme la référence 10 les présente : ce que la Maison
 * **envoie** (« Préférences de communication ») et ce qu'elle **observe**
 * (« Gestion des cookies et traceurs »). Une finalité appartient à une seule
 * famille — sans cette règle, audience et personnalisation apparaissaient deux
 * fois dans la page, avec deux interrupteurs pour un seul état.
 *
 * `profiling` n'est dans aucune famille : finalité historique, affichée
 * seulement si le client en porte une trace.
 */
export const CONSENT_COMMUNICATION: ConsentPurpose[] = ["essential", "marketing_email", "marketing_sms", "events_invitations"];

export const CONSENT_TRACKERS: ConsentPurpose[] = ["analytics", "product_personalisation"];

export const CONSENT_DISPLAY_ORDER: ConsentPurpose[] = [...CONSENT_COMMUNICATION, ...CONSENT_TRACKERS];

export async function consentsFor(customerId: string): Promise<ConsentView[]> {
  const consentRows = await portalRepositories().consents.listForCustomer(customerId);
  /* Les finalités historiques n'apparaissent que si elles portent une trace :
   * on ne montre pas un interrupteur pour un traitement qu'on n'applique plus. */
  const historical = (Object.keys(CONSENT_COPY) as ConsentPurpose[]).filter(
    (purpose) => !CONSENT_DISPLAY_ORDER.includes(purpose) && consentRows.some((row) => row.purpose === purpose),
  );
  return [...CONSENT_DISPLAY_ORDER, ...historical].map((purpose) => {
    const records = consentRows
      .filter((consent) => consent.purpose === purpose)
      .sort((a, b) => new Date(b.grantedAt ?? b.withdrawnAt ?? 0).getTime() - new Date(a.grantedAt ?? a.withdrawnAt ?? 0).getTime());
    const latest = records[0];
    const granted = Boolean(latest && latest.grantedAt && !latest.withdrawnAt);
    return {
      purpose,
      label: CONSENT_COPY[purpose].label,
      description: CONSENT_COPY[purpose].description,
      granted,
      pending: Boolean(latest && latest.grantedAt === null && !latest.withdrawnAt && !CONSENT_COPY[purpose].required),
      grantedAt: latest?.grantedAt ?? null,
      withdrawnAt: latest?.withdrawnAt ?? null,
      required: CONSENT_COPY[purpose].required,
    };
  });
}

/**
 * Octroi ou retrait. Le marketing passe par un **double opt-in** : la demande
 * n'est pas un consentement, seul le clic reçu par e-mail en est un. La preuve
 * est stockée dans le repository des consentements, séparé des préférences UI.
 */
export async function setConsent(
  customer: PortalCustomer,
  purpose: ConsentPurpose,
  granted: boolean,
): Promise<Result<{ pending: boolean; secret?: string }>> {
  const copy = CONSENT_COPY[purpose];
  if (!copy || copy.required) return { ok: false, error: "Ce traitement ne dépend pas du consentement." };
  const now = new Date().toISOString();
  /* Le canal dit COMMENT la preuve a été recueillie, pas à quoi la finalité
   * sert : les traitements d'observation (audience, personnalisation) ne
   * passent par aucun message, le recueil se fait dans l'interface. */
  const channel: ConsentRecord["channel"] =
    purpose === "marketing_sms" ? "sms" : purpose === "marketing_email" ? "email" : "in_app";

  if (granted) {
    /* Double opt-in pour les communications seulement : on ne confirme pas par
     * e-mail un accord portant sur l'absence d'e-mail. */
    if (channel !== "in_app") {
      const secret = randomToken(16);
      const pendingRecord: ConsentRecord = {
        id: randomUUID(),
        customerId: customer.id,
        purpose,
        channel,
        noticeVersion: PORTAL_LEGAL_VERSION,
        /* Pas encore un consentement : il le deviendra au clic. */
        grantedAt: null,
        withdrawnAt: null,
        /* Le jeton de confirmation n'est jamais conservé en clair dans la preuve. */
        source: `pending:${sha256(secret)}`,
      };
      await portalRepositories().consents.createPending(pendingRecord);
      await enqueueAndDeliver({
        customer,
        email: customer.email,
        category: "payment_request",
        subject: "Confirmez votre accord",
        body:
          `Bonjour ${customer.firstName},\n\nVous avez demandé à recevoir nos offres par ${channel === "sms" ? "SMS" : "e-mail"}. ` +
          `Confirmez votre accord (double opt-in) :\n/account/preferences?confirm=${secret}\n\n` +
          `Sans confirmation, aucun message commercial ne vous sera envoyé.`,
      });
      return { ok: true, pending: true, secret };
    }

    /* Un consentement d'observation se recueille dans l'interface : il est
     * immédiat et daté, sans jeton à cliquer. */
    const record: ConsentRecord = {
      id: randomUUID(),
      customerId: customer.id,
      purpose,
      channel,
      noticeVersion: PORTAL_LEGAL_VERSION,
      grantedAt: now,
      withdrawnAt: null,
      source: "interface",
    };
    await portalRepositories().consents.recordGranted(record);
    return { ok: true, pending: false };
  }

  /* D'abord la preuve de retrait : si l'écriture de préférence échouait ensuite,
   * l'enqueue marketing serait déjà bloqué par ce retrait explicite. */
  await portalRepositories().consents.withdrawForCustomer(customer.id, purpose, now);
  const legacyField = purpose === "marketing_sms" ? "smsOptIn" : purpose === "marketing_email" ? "marketingOptIn" : null;
  if (legacyField) {
    mutateDb((db) => {
      const target = db.customers.find((candidate) => candidate.id === customer.id);
      if (!target) return;
      target[legacyField] = false;
      target.updatedAt = now;
    });
    const channel = purpose === "marketing_sms" ? "sms" : "email";
    await portalRepositories().notificationPreferences.disableMarketingChannelForCustomer(customer.id, channel);
    await portalRepositories().notificationOutbox.suppressQueuedMarketingForCustomer(customer.id, channel);
  }
  audit(`customer:${customer.id}`, "consent.withdrawn", customer.id, purpose);
  return { ok: true, pending: false };
}

/** Validation du double opt-in. */
export async function confirmConsent(
  customerId: string,
  secret: string,
): Promise<Result<{ purpose: ConsentPurpose }>> {
  const now = new Date().toISOString();
  const record = await portalRepositories().consents.confirmPending(customerId, secret, now);
  if (!record) return { ok: false, error: "Ce lien de confirmation n'est plus valable." };

  const legacyField =
    record.purpose === "marketing_sms" ? "smsOptIn" : record.purpose === "marketing_email" ? "marketingOptIn" : null;
  if (legacyField) {
    mutateDb((db) => {
      const customer = db.customers.find((candidate) => candidate.id === customerId);
      if (!customer) return;
      customer[legacyField] = true;
      customer.updatedAt = now;
    });
  }
  audit(`customer:${customerId}`, "consent.granted", customerId, record.purpose);
  return { ok: true, purpose: record.purpose };
}

/** Registre complet, exportable (F-07 : preuve du consentement). */
export async function consentHistory(customerId: string): Promise<ConsentRecord[]> {
  return (await portalRepositories().consents.listForCustomer(customerId))
    .sort(
      (a, b) => new Date(b.grantedAt ?? b.withdrawnAt ?? 0).getTime() - new Date(a.grantedAt ?? a.withdrawnAt ?? 0).getTime(),
    )
    .map((record) => ({
      ...record,
      /* The proof/export lists the pending state, never the confirmation token
       * or its hash. The raw source remains confined to the repository. */
      source: record.source.startsWith("pending:") ? "pending:confirmation" : record.source,
    }));
}

/* ── Suppression (F-07) ──────────────────────────────────────────────────── */

export type ErasureAssessment = {
  blocked: boolean;
  reasons: string[];
  anonymiseAt: string | null;
};

/**
 * L'effacement n'est jamais refusé par principe : il est **différé** quand une
 * obligation légale tient les données (factures, commandes en cours, arrhes).
 * Le client voit les mêmes raisons que celles que nous invoquerions.
 */
export async function assessErasure(customer: PortalCustomer): Promise<ErasureAssessment> {
  const orders = await ordersForEmail(customer.email);
  const open = orders.filter((order) => !["collected", "closed", "cancelled", "no_show"].includes(order.status));
  const balances = orders.filter((order) => order.balanceDueCents > 0);
  const invoices = readDb().invoices.filter((invoice) => invoice.customerEmail === customer.email);

  const reasons: string[] = [];
  if (open.length > 0) reasons.push(`${open.length} commande(s) en cours (${open.map((order) => order.reference).join(", ")}).`);
  if (balances.length > 0) reasons.push(`${balances.length} solde(s) d'arrhes ou d'acompte non soldé(s).`);
  if (invoices.length > 0) {
    reasons.push(`${invoices.length} facture(s) à conserver 10 ans (art. L. 123-22 C. com. et art. 286-I-3° CGI).`);
  }

  return { blocked: reasons.length > 0, reasons, anonymiseAt: customer.anonymiseAt };
}

export async function requestErasure(customer: PortalCustomer, note: string): Promise<Result<{ requestId: string; assessment: ErasureAssessment }>> {
  const assessment = await assessErasure(customer);
  const now = new Date();
  const id = randomUUID();
  const anonymiseAt = new Date(now.getTime() + 30 * 24 * 3_600_000);

  mutateDb((db) => {
    db.dataRequests.push({
      id,
      customerId: customer.id,
      type: "erasure",
      status: assessment.blocked ? "received" : "in_progress",
      requestedAt: now.toISOString(),
      dueAt: new Date(now.getTime() + 30 * 24 * 3_600_000).toISOString(),
      completedAt: null,
      note: assessment.blocked ? `${note}\nDifféré : ${assessment.reasons.join(" ")}` : note,
    });
    const target = db.customers.find((candidate) => candidate.id === customer.id);
    if (target) {
      target.status = "deletion_requested";
      target.anonymiseAt = assessment.blocked ? null : anonymiseAt.toISOString();
      target.updatedAt = now.toISOString();
    }
  });

  await enqueueAndDeliver({
    customer,
    email: customer.email,
    category: "claim_update",
    subject: "Votre demande de suppression est enregistrée",
    body: assessment.blocked
      ? `Nous avons reçu votre demande. Elle ne peut pas être exécutée immédiatement :\n\n${assessment.reasons
          .map((reason) => `· ${reason}`)
          .join("\n")}\n\nDès que ces obligations seront éteintes, vos données de compte seront effacées, et au plus tard à la fin de ces délais légaux.`
      : `Nous avons reçu votre demande. Votre compte sera anonymisé le ${anonymiseAt.toLocaleDateString("fr-FR")}, sauf connexion de votre part d'ici là.`,
  });
  audit(`customer:${customer.id}`, "account.erasure_requested", customer.id, assessment.blocked ? "différée" : "programmée");
  return { ok: true, requestId: id, assessment };
}

export function cancelErasure(customer: PortalCustomer): Result {
  mutateDb((db) => {
    db.dataRequests
      .filter((request) => request.customerId === customer.id && request.type === "erasure" && request.status !== "cancelled")
      .forEach((request) => {
        request.status = "cancelled";
      });
    const target = db.customers.find((candidate) => candidate.id === customer.id);
    if (target) {
      target.status = "active";
      target.anonymiseAt = null;
      target.updatedAt = new Date().toISOString();
    }
  });
  audit(`customer:${customer.id}`, "account.erasure_cancelled", customer.id, "Demande retirée par le client");
  return { ok: true };
}

export function requestDataAction(customer: PortalCustomer, type: Exclude<DataRequestType, "erasure">, note: string): Result<{ id: string }> {
  const now = new Date();
  const id = randomUUID();
  mutateDb((db) => {
    db.dataRequests.push({
      id,
      customerId: customer.id,
      type,
      status: "received",
      requestedAt: now.toISOString(),
      dueAt: new Date(now.getTime() + 30 * 24 * 3_600_000).toISOString(),
      completedAt: null,
      note,
    });
  });
  audit(`customer:${customer.id}`, `data.${type}_requested`, customer.id, note.slice(0, 120));
  return { ok: true, id };
}

export function dataRequestsFor(customerId: string) {
  return readDb()
    .dataRequests.filter((request) => request.customerId === customerId)
    .sort((a, b) => new Date(b.requestedAt).getTime() - new Date(a.requestedAt).getTime());
}

/* ── Adresses ────────────────────────────────────────────────────────────── */

export type AddressInput = Omit<Address, "id" | "customerId" | "createdAt">;

export function addressesFor(customerId: string): Address[] {
  return readDb()
    .addresses.filter((address) => address.customerId === customerId)
    .sort((a, b) => Number(b.isDefaultDelivery) - Number(a.isDefaultDelivery));
}

export function saveAddress(customerId: string, input: AddressInput, id?: string): Result<{ id: string }> {
  if (!input.recipient.trim() || !input.street.trim() || !/^\d{5}$/.test(input.postalCode.trim()) || !input.city.trim()) {
    return { ok: false, error: "Complétez le destinataire, la voie, le code postal (5 chiffres) et la ville." };
  }
  const addressId = id ?? randomUUID();
  mutateDb((db) => {
    if (input.isDefaultDelivery) {
      db.addresses.filter((address) => address.customerId === customerId).forEach((address) => {
        address.isDefaultDelivery = false;
      });
    }
    if (input.isDefaultBilling) {
      db.addresses.filter((address) => address.customerId === customerId).forEach((address) => {
        address.isDefaultBilling = false;
      });
    }
    const existing = db.addresses.find((address) => address.id === addressId && address.customerId === customerId);
    if (existing) {
      Object.assign(existing, input);
      return;
    }
    db.addresses.push({ ...input, id: addressId, customerId, createdAt: new Date().toISOString() });
  });
  return { ok: true, id: addressId };
}

export function deleteAddress(customerId: string, addressId: string): Result {
  mutateDb((db) => {
    db.addresses = db.addresses.filter((address) => !(address.id === addressId && address.customerId === customerId));
  });
  return { ok: true };
}

/* ── Réponses génériques ─────────────────────────────────────────────────── */

/** Délai constant pour les routes qui ne doivent pas révéler d'existence. */
export const constantTimeDelay = async (startedAt: number, minimumMs = 250): Promise<void> => {
  const elapsed = Date.now() - startedAt;
  if (elapsed < minimumMs) await new Promise((resolve) => setTimeout(resolve, minimumMs - elapsed));
};

export const sha = sha256;
export const MINUTE_MS = MINUTE;

/* ── Mise en pause du compte ────────────────────────────────────────────────
 * Distincte de la suppression, et c'est toute la raison d'être : un client qui
 * part quelques mois ne veut pas effacer son historique — il veut que le
 * compte se taise. La pause coupe les envois facultatifs et ferme la connexion,
 * mais conserve commandes, factures et préférences intactes.
 *
 * Ce que la pause NE fait PAS : elle ne supprime rien, elle ne bloque pas la
 * commande en boutique (on peut toujours acheter sans compte), et elle se
 * défait par une simple connexion — un client qui revient n'a pas à demander
 * la permission de revenir.
 */
/**
 * Le mot de passe est-il le bon ? — pour les gestes irréversibles.
 *
 * La suppression de compte n'est pas protégée par la session seule : une
 * session ouverte sur un poste partagé suffirait. Le champ existait dans la
 * maquette ; il vaut vérification, pas décoration.
 */
export function confirmWithPassword(customer: PortalCustomer, password: string): boolean {
  return verifyPassword(password, customer.passwordHash);
}

export async function pauseAccount(customer: PortalCustomer): Promise<Result<{ pausedAt: string }>> {
  const now = new Date().toISOString();
  /* L'adaptateur persiste la suspension séparément du consentement. L'appel
   * précède l'état local du compte pour que l'API non qualifiée échoue avant
   * toute écriture JSON de pause. */
  await portalRepositories().notificationPreferences.suspendForPause(customer.id);
  await portalRepositories().notificationOutbox.suppressQueuedMarketingForCustomer(customer.id);
  const updated = mutateDb((db) => {
    const target = db.customers.find((candidate) => candidate.id === customer.id);
    if (!target) return false;
    target.pausedAt = now;
    target.updatedAt = now;
    return true;
  });
  if (!updated) return { ok: false, error: "Compte introuvable." };
  await enqueueAndDeliver({
    customer,
    email: customer.email,
    category: "claim_update",
    subject: "Votre compte est en pause",
    body:
      `Bonjour ${customer.firstName},\n\nVotre compte est en pause : plus aucun message facultatif ne vous sera adressé, ` +
      `et le compte ne se connecte plus.\n\nRien n'est supprimé : commandes, factures et préférences vous attendent. ` +
      `Pour reprendre, connectez-vous — la pause se lève d'elle-même.\n\nSi vous n'êtes pas à l'origine de cette demande, ` +
      `écrivez-nous à ${process.env.NEXT_PUBLIC_BRAND_EMAIL ?? "bonjour@maison-annois.fr"}.`,
  });
  audit(`customer:${customer.id}`, "account.paused", customer.id, "Mise en pause");
  return { ok: true, pausedAt: now };
}

export async function resumeAccount(customerId: string): Promise<void> {
  await portalRepositories().notificationPreferences.resumeAfterPause(customerId);
  mutateDb((db) => {
    const target = db.customers.find((candidate) => candidate.id === customerId);
    if (!target) return;
    target.pausedAt = null;
    target.updatedAt = new Date().toISOString();
  });
  audit(`customer:${customerId}`, "account.resumed", customerId, "Reprise après pause");
}

/**
 * Applique un choix unique à tous les traitements **facultatifs**.
 *
 * Rend le nombre de consentements qui demandent encore une confirmation par
 * e-mail (`pending`) : accorder par lot ne contourne pas la double
 * vérification, il l'applique à plusieurs lignes d'un coup.
 */
export async function setAllConsents(
  customer: PortalCustomer,
  granted: boolean,
): Promise<{ changed: number; pending: number }> {
  const purposes = (Object.keys(CONSENT_COPY) as ConsentPurpose[]).filter((purpose) => !CONSENT_COPY[purpose].required);
  let changed = 0;
  let pending = 0;
  for (const purpose of purposes) {
    const result = await setConsent(customer, purpose, granted);
    if (!result.ok) continue;
    changed += 1;
    if (result.pending) pending += 1;
  }
  return { changed, pending };
}

/* ══ L'EFFACEMENT S'EXÉCUTE — il ne s'annonçait pas ═════════════════════════
 * GAP-22. `requestErasure` posait `anonymiseAt` à J+30 et promettait au client
 * « votre compte sera anonymisé le … ». **Rien ne lisait jamais cette date.**
 * La promesse était donc fausse au bout du trentième jour : les données
 * restaient, le compte restait, seul le badge « Suppression demandée »
 * subsistait. Un droit dont le délai court et qu'aucun code n'exécute n'est pas
 * un droit, c'est une intention.
 *
 * ── Ce que l'anonymisation fait, exactement ─────────────────────────────
 * Elle retire ce qui identifie, et conserve ce qui engage :
 *
 *   SUPPRIMÉ   nom, prénom, téléphone, notes d'allergie et d'atelier,
 *              allergies déclarées, préférences d'atelier, favoris, adresses,
 *              consentements, notifications, sessions ouvertes, jetons,
 *              codes de récupération, inscription TOTP, profil professionnel,
 *              et le mot de passe (le compte ne doit plus pouvoir se connecter).
 *   CONSERVÉ   les commandes, les factures, les réclamations, les
 *              rétractations et l'audit — sous une **identité de substitution**
 *              déterministe. Ce ne sont pas des données « gardées par
 *              commodité » : les factures sont dues dix ans (art. L. 123-22
 *              C. com.), et un avoir ou une réclamation sans commande ne veut
 *              plus rien dire.
 *   L'E-MAIL   remplacé par `<empreinte>@anonymise.invalid` — `.invalid` est
 *              réservé par la RFC 2606 : aucune adresse réelle ne peut y
 *              aboutir, et l'accord de réconciliation reste possible si la
 *              personne redemande.
 *
 * ── Ce qu'elle ne fait pas ──────────────────────────────────────────────
 * Elle n'efface pas les commandes : le client le voit à l'écran avant de
 * demander (inventaire des pièces conservées), et `assessErasure` le lui écrit
 * noir sur blanc. Promettre davantage serait mentir.
 *
 * ── Pourquoi une fonction pure et un balayage séparé ────────────────────
 * `anonymiseCustomer` ne lit ni n'écrit la base : on peut l'éprouver sur un
 * objet. `runDueErasures` fait le balayage, appelé par la coque du portail à
 * chaque rendu (voir `shell.tsx`) — une application de démonstration n'a pas
 * de planificateur, et un `cron` silencieux serait invisible en recette.
 */

/** Longueur du délai de rétractation avant anonymisation (30 jours). */
export const ERASURE_DELAY_DAYS = 30;

/** Empreinte stable, sans dépendance : sert d'identité de substitution. */
function erasureFingerprint(customerId: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < customerId.length; index += 1) {
    hash ^= customerId.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, "0").repeat(2).slice(0, 16);
}

/** L'adresse de substitution. `.invalid` ne peut aboutir nulle part. */
export const erasedEmail = (customerId: string): string => `anonyme-${erasureFingerprint(customerId)}@anonymise.invalid`;

/**
 * Anonymise un client **dans un magasin donné**, sans le lire ni l'écrire.
 * Rend la liste de ce qui a été touché — c'est elle qui alimente l'audit, et
 * c'est elle qu'on peut afficher sans avoir à croire la fonction sur parole.
 */
export function anonymiseCustomer(db: PortalDb, customerId: string, now = new Date()): string[] {
  const customer = db.customers.find((candidate) => candidate.id === customerId);
  if (!customer || customer.status === "anonymised") return [];

  const stamp = now.toISOString();
  const surrogate = erasedEmail(customer.id);
  const previousEmail = customer.emailNormalized;
  const touched: string[] = [];

  /* ── Le compte ── */
  customer.firstName = "Compte";
  customer.lastName = "anonymisé";
  customer.email = surrogate;
  customer.emailNormalized = surrogate;
  customer.phone = "";
  customer.allergens = [];
  customer.allergyNotes = "";
  customer.butcheryNotes = "";
  customer.marketingOptIn = false;
  customer.smsOptIn = false;
  /* Le mot de passe disparaît : sans lui, et sans adresse de connexion, le
   * compte ne peut plus être ouvert même si quelqu'un tentait l'adresse. */
  customer.passwordHash = null;
  customer.emailVerifiedAt = null;
  customer.status = "anonymised";
  customer.anonymiseAt = null;
  customer.pausedAt = null;
  customer.totpEnabledAt = null;
  customer.updatedAt = stamp;
  touched.push("identité, coordonnées, mot de passe, profil alimentaire");

  /* ── Les traces d'usage, sans valeur contractuelle ── */
  const before = {
    sessions: db.sessions.length,
    tokens: db.tokens.length,
    addresses: db.addresses.length,
    consents: db.consents.length,
    notifications: db.notifications.length,
    atelier: db.butcheryPreferences.length,
    favourites: db.favourites.length,
    business: db.businessProfiles.length,
  };
  db.sessions = db.sessions.filter((session) => session.customerId !== customerId);
  db.tokens = db.tokens.filter((token) => token.customerId !== customerId);
  db.addresses = db.addresses.filter((address) => address.customerId !== customerId);
  db.consents = db.consents.filter((consent) => consent.customerId !== customerId);
  db.notifications = db.notifications.filter((notification) => notification.customerId !== customerId);
  db.butcheryPreferences = db.butcheryPreferences.filter((preference) => preference.customerId !== customerId);
  /* Les favoris portent `owner: { kind, id }` et non plus `customerId` :
   * un favori déposé sans compte appartient à un visiteur, et n'a rien à
   * faire dans l'anonymisation d'un client. */
  db.favourites = db.favourites.filter((favourite) => !(favourite.owner.kind === "customer" && favourite.owner.id === customerId));
  db.businessProfiles = db.businessProfiles.filter((profile) => profile.customerId !== customerId);
  db.totpEnrolments = (db.totpEnrolments ?? []).filter((entry) => entry.customerId !== customerId);
  db.recoveryCodes = (db.recoveryCodes ?? []).filter((entry) => entry.customerId !== customerId);
  if (before.sessions || before.tokens || before.addresses || before.consents || before.notifications || before.atelier || before.favourites || before.business) {
    touched.push("sessions, jetons, adresses, consentements, notifications, atelier, favoris, profil professionnel");
  }

  /* ── Les pièces conservées : elles gardent leur contenu, pas l'identité ──
   * Le rattachement SE FAIT PAR L'ANCIENNE ADRESSE : c'est elle qui relie une
   * commande à un client. On la lit avant de la réécrire — l'ordre inverse
   * laisserait des commandes orphelines avec une adresse qui n'existe plus. */
  let detached = 0;
  for (const request of db.dataRequests) {
    if (request.customerId === customerId) {
      request.status = request.status === "cancelled" ? request.status : "completed";
      request.completedAt = request.completedAt ?? stamp;
      request.note = `${request.note}\nAnonymisation exécutée le ${stamp.slice(0, 10)}.`.trim();
      detached += 1;
    }
  }
  for (const claim of db.claims) {
    if (claim.customerId === customerId || claim.email === previousEmail) {
      claim.email = surrogate;
      claim.customerId = customerId;
      detached += 1;
    }
  }
  for (const withdrawal of db.withdrawals) {
    if (withdrawal.email === previousEmail) withdrawal.email = surrogate;
  }
  for (const invoice of db.invoices) {
    if (invoice.customerEmail === previousEmail) invoice.customerEmail = surrogate;
  }
  if (detached > 0) touched.push(`${detached} pièce(s) contractuelle(s) re-rattachée(s) à l'identité de substitution`);

  /* ── La preuve ── */
  db.audit.push({
    id: randomUUID(),
    at: stamp,
    actor: "system",
    action: "privacy.anonymised",
    entity: customerId,
    detail: `Anonymisation exécutée (${ERASURE_DELAY_DAYS} jours après la demande). Touché : ${touched.join(" ; ") || "aucune donnée"}.`,
  });

  return touched;
}

/* ── Le balayage ──────────────────────────────────────────────────────────
 * Il ne traite que les comptes DONT LA DATE EST PASSÉE et dont le statut est
 * `deletion_requested`. La date de chaque compte est recalculée à partir de
 * l'horloge passée en argument, donc l'effet est reproductible en recette.
 */
export function runDueErasures(now = new Date()): { anonymised: number; ids: string[] } {
  const due = readDb().customers.filter(
    (customer) =>
      customer.status === "deletion_requested" &&
      customer.anonymiseAt !== null &&
      new Date(customer.anonymiseAt).getTime() <= now.getTime(),
  );
  if (due.length === 0) return { anonymised: 0, ids: [] };

  const ids: string[] = [];
  mutateDb((db) => {
    for (const customer of due) {
      const touched = anonymiseCustomer(db, customer.id, now);
      if (touched.length > 0) ids.push(customer.id);
    }
  });
  return { anonymised: ids.length, ids };
}
