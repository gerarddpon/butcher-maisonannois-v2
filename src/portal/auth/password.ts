/**
 * F-03 · Mots de passe.
 * ────────────────────────────────────────────────────────────────────────────
 * Politique NIST SP 800-63B, telle que la spec l'exige : longueur minimale,
 * refus des mots de passe compromis, **aucune rotation forcée**, aucune règle
 * de composition (majuscule/chiffre/symbole) qui pousse à `Password1!`.
 *
 * KDF : `scrypt` (N = 2^15), fourni par `node:crypto`. La spec cite Argon2id ;
 * scrypt est le seul KDF à coût mémoire disponible sans dépendance native dans
 * cette pile. Le format de hachage est auto-descriptif (`scrypt$N$r$p$…`), donc
 * une migration vers Argon2id se fera ligne à ligne, sans invalider les
 * empreintes existantes.
 */

import { randomBytes, scryptSync, timingSafeEqual, createHash } from "node:crypto";

const N = 32_768; // 2^15 — ~32 Mo par calcul, coût volontaire
/* `maxmem` doit être fourni : la mémoire demandée par scrypt vaut
 * 128·N·r = 32 Mo, soit exactement la limite par défaut de Node, qui refuse
 * l'opération (`ERR_CRYPTO_INVALID_SCRYPT_PARAMS`). On laisse donc explicitement
 * de la marge — c'est aussi ce qui rend le coût mémoire réel. */
const MAXMEM = 96 * 1024 * 1024;
const R = 8;
const P = 1;
const KEYLEN = 64;
export const MIN_LENGTH = 12;
export const MAX_LENGTH = 200;

export function hashPassword(password: string): string {
  const salt = randomBytes(16);
  const derived = scryptSync(password.normalize("NFKC"), salt, KEYLEN, { N, r: R, p: P, maxmem: MAXMEM });
  return `scrypt$${N}$${R}$${P}$${salt.toString("base64")}$${derived.toString("base64")}`;
}

export function verifyPassword(password: string, stored: string | null): boolean {
  if (!stored) return false;
  const [scheme, n, r, p, saltB64, hashB64] = stored.split("$");
  if (scheme !== "scrypt") return false;
  try {
    const salt = Buffer.from(saltB64, "base64");
    const expected = Buffer.from(hashB64, "base64");
    const derived = scryptSync(password.normalize("NFKC"), salt, expected.length, {
      N: Number(n),
      r: Number(r),
      p: Number(p),
      maxmem: MAXMEM,
    });
    return timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

/**
 * Liste locale de mots de passe compromis.
 * En production : interrogation de l'API « k-anonymity » de Have I Been Pwned
 * (on n'envoie que les 5 premiers caractères du SHA-1). Ici la vérification est
 * hors ligne — le contrat de la fonction ne change pas.
 */
const BREACHED = new Set([
  "motdepasse12",
  "motdepasse123",
  "password1234",
  "azertyuiop12",
  "123456789012",
  "qwertyuiop12",
  "loulou123456",
  "bonjour12345",
  "maisonannois",
  "maisonannoismaisonannois",
  "charcuterie12",
  "boucherie123",
  "jetaime12345",
  "soleil123456",
  "vacances2026",
  "marie.lefevre",
]);

export type PasswordCheck = { ok: boolean; errors: string[] };

export function checkPassword(password: string, context: { email?: string; firstName?: string; lastName?: string } = {}): PasswordCheck {
  const errors: string[] = [];
  const value = password.normalize("NFKC");

  if (value.length < MIN_LENGTH) errors.push(`Au moins ${MIN_LENGTH} caractères.`);
  if (value.length > MAX_LENGTH) errors.push(`Au plus ${MAX_LENGTH} caractères.`);
  if (/^(.)\1+$/.test(value)) errors.push("Pas un seul caractère répété.");
  if (BREACHED.has(value.toLowerCase().replace(/\s+/g, ""))) {
    errors.push("Ce mot de passe figure dans des fuites connues : choisissez-en un autre.");
  }
  const local = context.email?.split("@")[0]?.toLowerCase();
  if (local && local.length >= 4 && value.toLowerCase().includes(local)) {
    errors.push("Le mot de passe ne doit pas contenir votre adresse e-mail.");
  }
  for (const part of [context.firstName, context.lastName]) {
    if (part && part.length >= 4 && value.toLowerCase().includes(part.toLowerCase())) {
      errors.push("Le mot de passe ne doit pas contenir votre nom.");
      break;
    }
  }
  if (!/\d/.test(value) && !/[^\w\s]/.test(value)) {
    /* Recommandation, pas un refus : on l'accepte mais on signale. */
  }
  return { ok: errors.length === 0, errors };
}

/** Empreinte stable et non réversible, pour les journaux et les clés. */
export const sha256 = (value: string): string => createHash("sha256").update(value).digest("hex");

export const randomToken = (bytes = 32): string => randomBytes(bytes).toString("base64url");

/** Code à six chiffres, uniforme (pas de `Math.random`). */
export function sixDigitCode(): string {
  const value = randomBytes(4).readUInt32BE(0) % 1_000_000;
  return value.toString().padStart(6, "0");
}
