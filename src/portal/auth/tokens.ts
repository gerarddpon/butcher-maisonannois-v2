/**
 * F-03 / F-01 · Jetons à usage unique.
 * ────────────────────────────────────────────────────────────────────────────
 * Trois usages, un seul mécanisme : le secret en clair n'existe qu'une fois
 * (dans l'e-mail ou l'écran), seule son empreinte SHA-256 est stockée.
 *
 *   · `verify_email`  — 24 h, un usage  (confirmation d'inscription)
 *   · `reset_password` — 60 min, un usage (spec F-03)
 *   · `order_otp`     — 10 min, 6 chiffres, 5 essais (G2, accès invité complet)
 *   · `order_access`  — 30 min, jeton de session portée par un cookie,
 *                       limité à une commande (G2 sans compte)
 *
 * C-19 : les documents restent consultables des années ; un lien de 90 jours
 * ne peut pas porter cet accès. D'où l'OTP contre l'e-mail de commande, qui
 * re-vérifie la maîtrise de l'adresse à chaque session longue.
 */

import { randomUUID } from "node:crypto";
import { mutateDb, readDb, type TokenKind, type PortalToken } from "@/portal/data/store";
import { randomToken, sha256, sixDigitCode } from "./password";

export const TTL: Record<TokenKind, number> = {
  verify_email: 24 * 3_600_000,
  reset_password: 60 * 60_000,
  order_otp: 10 * 60_000,
  order_access: 30 * 60_000,
  /* Changement d'adresse : le jeton part vers la **nouvelle** adresse (F-14),
   * l'ancienne reçoit un avis qui n'exige aucune action. */
  email_change: 24 * 3_600_000,
  /* Double opt-in marketing : 7 jours, délai au-delà duquel on ne vaut plus
   * consentement (l'accord doit être récent pour être libre et éclairé). */
  marketing_optin: 7 * 24 * 3_600_000,
};

export type IssuedToken = {
  /** Secret en clair — à afficher/envoyer immédiatement, jamais stocké. */
  secret: string;
  expiresAt: string;
};

export function issueToken(input: {
  kind: TokenKind;
  email: string;
  customerId?: string | null;
  orderRef?: string | null;
}): IssuedToken {
  const secret = input.kind === "order_otp" ? sixDigitCode() : randomToken(32);
  const now = Date.now();
  const expiresAt = new Date(now + TTL[input.kind]).toISOString();

  const token: PortalToken = {
    id: randomUUID(),
    kind: input.kind,
    hash: sha256(secret),
    emailNormalized: normalizeEmail(input.email),
    customerId: input.customerId ?? null,
    orderRef: input.orderRef ?? null,
    createdAt: new Date(now).toISOString(),
    expiresAt,
    usedAt: null,
    attempts: 0,
  };

  mutateDb((db) => {
    /* Un seul jeton vivant par (type, e-mail, commande) : réémettre invalide
     * l'ancien, sinon un ancien e-mail resterait utilisable. */
    db.tokens = db.tokens.filter(
      (existing) =>
        !(
          existing.kind === token.kind &&
          existing.emailNormalized === token.emailNormalized &&
          existing.orderRef === token.orderRef &&
          existing.usedAt === null
        ),
    );
    db.tokens.push(token);
  });

  return { secret, expiresAt };
}

export type TokenCheck =
  | { ok: true; token: PortalToken }
  | { ok: false; reason: "unknown" | "expired" | "used" | "attempts" };

/**
 * Vérifie un secret sans le consommer (l'appelant décide : l'OTP se consomme
 * seulement après la création de la session de commande).
 */
export function checkToken(secret: string, kind: TokenKind): TokenCheck {
  const db = readDb();
  const hash = sha256(secret.trim());
  const token = db.tokens.find((candidate) => candidate.hash === hash && candidate.kind === kind);
  if (!token) return { ok: false, reason: "unknown" };
  if (token.usedAt) return { ok: false, reason: "used" };
  if (new Date(token.expiresAt).getTime() < Date.now()) return { ok: false, reason: "expired" };
  if (token.attempts >= 5) return { ok: false, reason: "attempts" };
  return { ok: true, token };
}

export function consumeToken(secret: string, kind: TokenKind): TokenCheck {
  const check = checkToken(secret, kind);
  if (!check.ok) {
    /* Un essai raté est compté, pour que le bruteforce d'un code à six
     * chiffres coûte plus que cinq tentatives. */
    mutateDb((db) => {
      const hash = sha256(secret.trim());
      const token = db.tokens.find((candidate) => candidate.hash === hash && candidate.kind === kind);
      if (token) token.attempts += 1;
    });
    return check;
  }
  mutateDb((db) => {
    const token = db.tokens.find((candidate) => candidate.id === check.token.id);
    if (token) token.usedAt = new Date().toISOString();
  });
  return check;
}

export const normalizeEmail = (email: string): string => email.trim().toLowerCase();

/** Dernier jeton émis pour un usage donné — pratique en démonstration. */
export function lastIssued(kind: TokenKind, email?: string): PortalToken | undefined {
  const db = readDb();
  return db.tokens
    .filter((token) => token.kind === kind && (!email || token.emailNormalized === normalizeEmail(email)))
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())[0];
}

/**
 * Y a-t-il un code à six chiffres encore valable pour cette commande ?
 *
 * Sert à une seule décision d'affichage : ouvrir ou non l'écran de SAISIE du
 * code (voir `codeVivant` dans `app/track/[no]/page.tsx`). Ce n'est pas un
 * contrôle d'accès — la vérification, elle, reste `checkToken`, et elle seule
 * décide de l'ouverture de la commande.
 *
 * Le code est rattaché à l'adresse de la commande (`order_otp`), pas à la
 * référence : c'est le modèle existant, on ne le change pas ici. Un jeton
 * consommé ou expiré rend `false`, ce qui referme l'écran de saisie au moment
 * exact où il n'a plus rien à saisir.
 */
export function hasLiveOtp(email: string, orderRef: string): boolean {
  const db = readDb();
  const now = Date.now();
  return db.tokens.some(
    (token) =>
      token.kind === "order_otp" &&
      !token.usedAt &&
      token.emailNormalized === normalizeEmail(email) &&
      token.orderRef?.toUpperCase() === orderRef.toUpperCase() &&
      new Date(token.expiresAt).getTime() > now,
  );
}
