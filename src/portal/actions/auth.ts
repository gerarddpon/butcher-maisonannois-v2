"use server";

/**
 * Server Actions — authentification (F-03).
 * ────────────────────────────────────────────────────────────────────────────
 * Chaque action : lit le formulaire, appelle le service, ouvre la session puis
 * redirige. Aucune ne renvoie d'objet au client, donc aucun message d'erreur
 * détaillé ne peut fuiter hors du rendu serveur.
 */

import { redirect } from "next/navigation";
import {
  confirmEmailChange,
  constantTimeDelay,
  register,
  requestEmailChange,
  requestPasswordReset,
  resetPassword,
  verifyEmail,
} from "@/portal/services/account";
import { endSession, startSession } from "@/portal/auth/session";
import { login } from "@/portal/services/account";
import { safeNext } from "@/portal/auth/guard";
import { bool, done, fail, str } from "./forms";

/* ── Connexion ───────────────────────────────────────────────────────────── */

export async function signInAction(data: FormData): Promise<void> {
  const startedAt = Date.now();
  const email = str(data, "email", 200);
  const password = str(data, "password", 400);
  const next = safeNext(str(data, "suite", 300));

  if (!email || !password) {
    await constantTimeDelay(startedAt);
    fail("/account/login", "identifiants", { suite: next === "/account" ? "" : next });
  }

  const result = await login(email, password);
  if (!result.ok) {
    await constantTimeDelay(startedAt);
    /* Le message reste générique ; le cas « adresse non confirmée » est le seul
     * qui reçoive une explication, parce qu'il n'apprend rien à un inconnu et
     * évite un blocage incompréhensible. */
    const code = result.error.includes("confirmée") ? "email-non-verifie" : result.retryAfterSeconds ? "verrouille" : "identifiants";
    fail("/account/login", code, { suite: next === "/account" ? "" : next });
  }

  await startSession(result.customerId);
  redirect(next);
}

/* ── Inscription ─────────────────────────────────────────────────────────── */

export async function signUpAction(data: FormData): Promise<void> {
  const result = await register({
    firstName: str(data, "firstName", 80),
    lastName: str(data, "lastName", 80),
    email: str(data, "email", 200),
    phone: str(data, "phone", 40),
    password: str(data, "password", 400),
    passwordConfirm: str(data, "passwordConfirm", 400),
    acceptTerms: bool(data, "acceptTerms"),
  });

  if (!result.ok) {
    const code =
      result.field === "acceptTerms"
        ? "conditions-requises"
        : result.field === "passwordConfirm"
          ? "mot-de-passe-different"
          : result.field === "phone"
            ? "telephone-invalide"
            : result.field === "email"
              ? "email-invalide"
              : result.field === "password"
                ? /12 caractères/.test(result.error)
                  ? "mot-de-passe-court"
                  : "mot-de-passe-faible"
                : "champ-requis";
    fail("/account/register", code);
  }

  /* Le message de vérification contient le lien : on ne connecte pas encore, on
   * explique où cliquer. `existingAccount` mène au même écran — c'est ce qui
   * empêche l'énumération des adresses. */
  fail("/account/register", result.existingAccount ? "inscription-existante" : "inscription-envoyee", {
    email: result.existingAccount ? "" : str(data, "email", 200),
  });
}

/* ── Vérification d'adresse ──────────────────────────────────────────────── */

export async function verifyEmailAction(data: FormData): Promise<void> {
  const token = str(data, "token", 400);
  const result = verifyEmail(token);
  if (!result.ok) fail("/account/verify", "lien-invalide");
  await startSession(result.customerId);
  redirect("/account?ok=bienvenue");
}

export async function resendVerificationAction(data: FormData): Promise<void> {
  const { resendVerification } = await import("@/portal/services/account");
  await resendVerification(str(data, "email", 200));
  done("/account/verify", "renvoye");
}

/* ── Mot de passe oublié ─────────────────────────────────────────────────── */

export async function requestResetAction(data: FormData): Promise<void> {
  const startedAt = Date.now();
  const email = str(data, "email", 200);
  await requestPasswordReset(email);
  await constantTimeDelay(startedAt);
  /* Même redirection, même code et mêmes paramètres qu'il s'agisse d'un
   * compte connu ou non. Le secret n'appartient qu'au message de réinitialisation,
   * jamais à l'URL de retour du formulaire. */
  done("/account/reset", "demande-envoyee");
}

export async function resetPasswordAction(data: FormData): Promise<void> {
  const token = str(data, "token", 400);
  const password = str(data, "password", 400);
  const confirm = str(data, "passwordConfirm", 400);
  const result = resetPassword(token, password, confirm);
  if (!result.ok) {
    const code = result.field === "passwordConfirm" ? "mot-de-passe-different" : /12 caractères/.test(result.error) ? "mot-de-passe-court" : "lien-invalide";
    fail(`/account/reset?token=${encodeURIComponent(token)}`, code);
  }
  redirect("/account/login?ok=reinitialise");
}

/* ── Session ─────────────────────────────────────────────────────────────── */

export async function signOutAction(): Promise<void> {
  await endSession();
  redirect("/account/login?ok=deconnecte");
}

/* ── Changement d'adresse e-mail (F-14) ──────────────────────────────────── */

export async function requestEmailChangeAction(data: FormData): Promise<void> {
  const { requireCustomer } = await import("@/portal/auth/guard");
  const customer = await requireCustomer("/account/settings");
  const result = await requestEmailChange(customer, str(data, "newEmail", 200), str(data, "password", 400));
  if (!result.ok) {
    fail("/account/settings", result.field === "password" ? "mot-de-passe-incorrect" : "email-invalide");
  }
  done("/account/settings", "email-change-envoyee");
}

export async function confirmEmailChangeAction(data: FormData): Promise<void> {
  const result = confirmEmailChange(str(data, "token", 400));
  if (!result.ok) fail("/account/settings", "lien-invalide");
  done("/account/settings", "email-change-confirmee");
}
