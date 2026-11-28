"use server";

/**
 * Server Actions — comptes professionnels (F-19).
 * ────────────────────────────────────────────────────────────────────────────
 * Deux verrous, tous deux côté serveur :
 *
 *   · **l'enrôlement TOTP** est obligatoire avant toute facturation B2B : la
 *     facture porte des données d'entreprise, elle ne s'obtient pas avec un mot
 *     de passe seul ;
 *   · **le paiement à terme** n'est pas une case à cocher : il exige une
 *     vérification de solvabilité, donc il est refusé tant qu'elle n'a pas eu
 *     lieu. Le message le dit, plutôt que de laisser croire à un bug.
 *
 * La rétractation ne concerne pas ces comptes (art. L. 221-3 C. conso.) : le
 * service `withdrawalApplies` en décide, et les écrans le rappellent.
 */

import { revalidatePath } from "next/cache";
import { requireCustomer } from "@/portal/auth/guard";
import {
  businessFor,
  enableTotp,
  removeBusinessProfile,
  saveBusinessProfile,
  type BusinessInput,
} from "@/portal/services/business";
import { clearEnrolment, pendingEnrolment, provisioningUri, startEnrolment } from "@/portal/auth/totp";
import { done, fail, str } from "./forms";

const PATH = "/account/business";

export async function saveBusinessProfileAction(data: FormData): Promise<void> {
  const customer = await requireCustomer(PATH);
  const input: BusinessInput = {
    companyName: str(data, "companyName", 120),
    siren: str(data, "siren", 20),
    vatId: str(data, "vatId", 20),
    poNumber: str(data, "poNumber", 40),
    role: (str(data, "role", 20) || "buyer") as BusinessInput["role"],
    paymentTerms: (str(data, "paymentTerms", 20) || "card") as BusinessInput["paymentTerms"],
  };
  const result = saveBusinessProfile(customer.id, input);
  if (!result.ok)
    fail(
      PATH,
      result.field === "siren" ? "siren-invalide" : result.field === "vatId" ? "tva-invalide" : result.field === "paymentTerms" ? "terme-refuse" : "champ-requis",
    );
  revalidatePath(PATH);
  done(PATH, "profil-pro-enregistre");
}

export async function removeBusinessProfileAction(data: FormData): Promise<void> {
  const customer = await requireCustomer(PATH);
  if (str(data, "confirm", 20) !== "SUPPRIMER") fail(PATH, "confirmation-requise");
  removeBusinessProfile(customer.id);
  revalidatePath(PATH);
  done(PATH, "profil-pro-supprime");
}

/* ── Enrôlement TOTP en deux temps ──────────────────────────────────────── */

export async function startTotpAction(): Promise<void> {
  const customer = await requireCustomer(PATH);
  /* Le secret ne sort pas de ce module : seul le QR/URI est présenté. */
  startEnrolment(customer.id);
  revalidatePath(PATH);
  done(PATH, "totp-a-confirmer");
}

export async function confirmTotpAction(data: FormData): Promise<void> {
  const customer = await requireCustomer(PATH);
  const code = str(data, "code", 10).replace(/\s/g, "");
  const secret = pendingEnrolment(customer.id);
  if (!secret) fail(PATH, "totp-expire");
  const result = enableTotp(customer.id, secret, code);
  if (!result.ok) fail(PATH, "totp-incorrect");
  clearEnrolment(customer.id);
  revalidatePath(PATH);
  done(PATH, "totp-active");
}

export async function cancelTotpAction(): Promise<void> {
  const customer = await requireCustomer(PATH);
  clearEnrolment(customer.id);
  revalidatePath(PATH);
  done(PATH, "totp-annule");
}

/* ── Lecture pour l'écran (le secret ne quitte jamais le serveur) ───────── */

export async function businessScreenData(): Promise<{
  profile: ReturnType<typeof businessFor>;
  pending: { secret: string; uri: string } | null;
}> {
  const customer = await requireCustomer(PATH);
  const secret = pendingEnrolment(customer.id);
  return {
    profile: businessFor(customer.id),
    pending: secret ? { secret, uri: provisioningUri(secret, customer.email) } : null,
  };
}
