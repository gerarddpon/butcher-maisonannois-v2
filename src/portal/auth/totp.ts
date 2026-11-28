/**
 * F-14 / F-19 · Double facteur TOTP (RFC 6238).
 * ────────────────────────────────────────────────────────────────────────────
 * Implémenté sans dépendance : HMAC-SHA1 sur un compteur de 30 s, secret en
 * base32, fenêtre de tolérance de ±1 pas (les horloges des téléphones dérivent).
 *
 * Le secret n'est **jamais** journalisé ni renvoyé par une API : il est affiché
 * une fois (avec son URI `otpauth://`), puis stocké côté serveur. Un code ne
 * sert qu'une fois dans sa fenêtre — `consume` le mémorise pour empêcher le
 * rejeu pendant les 30 secondes restantes.
 */

import { createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { mutateDb, readDb } from "@/portal/data/store";

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const PERIOD_SECONDS = 30;
const DIGITS = 6;

export const generateTotpSecret = (bytes = 20): string => {
  const buffer = randomBytes(bytes);
  let bits = "";
  for (const byte of buffer) bits += byte.toString(2).padStart(8, "0");
  let secret = "";
  for (let index = 0; index + 5 <= bits.length; index += 5) {
    secret += ALPHABET[parseInt(bits.slice(index, index + 5), 2)];
  }
  return secret;
};

function base32Decode(secret: string): Buffer {
  const clean = secret.replace(/=+$/, "").replace(/\s/g, "").toUpperCase();
  let bits = "";
  for (const char of clean) {
    const value = ALPHABET.indexOf(char);
    if (value === -1) continue;
    bits += value.toString(2).padStart(5, "0");
  }
  const bytes: number[] = [];
  for (let index = 0; index + 8 <= bits.length; index += 8) bytes.push(parseInt(bits.slice(index, index + 8), 2));
  return Buffer.from(bytes);
}

export function totpCode(secret: string, atMs: number = Date.now(), stepOffset = 0): string {
  const counter = Math.floor(atMs / 1000 / PERIOD_SECONDS) + stepOffset;
  const buffer = Buffer.alloc(8);
  buffer.writeUInt32BE(Math.floor(counter / 2 ** 32), 0);
  buffer.writeUInt32BE(counter >>> 0, 4);
  const digest = createHmac("sha1", base32Decode(secret)).update(buffer).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const binary =
    ((digest[offset] & 0x7f) << 24) | ((digest[offset + 1] & 0xff) << 16) | ((digest[offset + 2] & 0xff) << 8) | (digest[offset + 3] & 0xff);
  return String(binary % 10 ** DIGITS).padStart(DIGITS, "0");
}

/** Vérifie un code dans la fenêtre ±1 pas. Comparaison à temps constant. */
export function verifyTotp(secret: string, code: string, atMs: number = Date.now()): boolean {
  const candidate = code.replace(/\s/g, "");
  if (!/^\d{6}$/.test(candidate)) return false;
  for (const offset of [0, -1, 1]) {
    const expected = totpCode(secret, atMs, offset);
    if (timingSafeEqual(Buffer.from(expected), Buffer.from(candidate))) return true;
  }
  return false;
}

/** URI d'enrôlement, à afficher une seule fois. */
export function provisioningUri(secret: string, account: string, issuer = "Maison Annois"): string {
  const label = `${encodeURIComponent(issuer)}:${encodeURIComponent(account)}`;
  return `otpauth://totp/${label}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=${PERIOD_SECONDS}`;
}

/* ── Secrets en cours d'enrôlement ───────────────────────────────────────── */

/**
 * Un enrôlement se fait en deux temps : le secret est créé, affiché, puis validé
 * par un premier code. Tant qu'il n'est pas validé, il vit dans le magasin avec
 * une échéance courte — un secret affiché puis abandonné ne doit pas rester.
 */
const PENDING_TTL_MS = 15 * 60_000;

export function startEnrolment(customerId: string): string {
  const secret = generateTotpSecret();
  mutateDb((db) => {
    db.totpEnrolments = db.totpEnrolments?.filter((entry) => entry.customerId !== customerId) ?? [];
    db.totpEnrolments.push({ customerId, secret, createdAt: new Date().toISOString(), expiresAt: new Date(Date.now() + PENDING_TTL_MS).toISOString() });
  });
  return secret;
}

export function pendingEnrolment(customerId: string): string | null {
  const entry = readDb().totpEnrolments?.find(
    (candidate) => candidate.customerId === customerId && new Date(candidate.expiresAt).getTime() > Date.now(),
  );
  return entry?.secret ?? null;
}

export function clearEnrolment(customerId: string): void {
  mutateDb((db) => {
    db.totpEnrolments = db.totpEnrolments?.filter((entry) => entry.customerId !== customerId) ?? [];
  });
}

/* ── Codes de récupération ──────────────────────────────────────────────────
 * Le double facteur a un défaut connu : le jour où le téléphone est perdu, le
 * compte est fermé à clé. Les codes de récupération sont la sortie de secours.
 *
 * Deux règles de conception, toutes deux dictées par ce qu'ils sont :
 *
 *  1. **Ils s'affichent une seule fois.** Un code de secours ne se relit pas —
 *     sinon il traîne dans un écran ouvert, et ce n'est plus un secret. On les
 *     montre à la génération, on ne les remontre jamais.
 *  2. **Ils sont hachés au repos.** Le magasin ne contient que des empreintes :
 *     une copie de la base ne rend pas les codes utilisables. Le hachage est
 *     rapide (SHA-256) et non lent, ce qui est le choix correct ici : un code de
 *     10 caractères tirés au hasard n'a pas besoin d'un KDF coûteux, et un KDF
 *     lent rendrait la vérification d'un code pénible sans rien apporter.
 *
 * Un code consommé est marqué comme tel, jamais supprimé : on veut pouvoir
 * répondre à « combien m'en reste-t-il » et tracer l'usage.
 */
const RECOVERY_COUNT = 8;
const RECOVERY_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"; // sans 0/O ni 1/I

const hashRecoveryCode = (code: string): string =>
  createHash("sha256").update(`maison-annois:recovery:${code}`).digest("hex");

/** Les codes en clair — rendus à l'appelant, jamais relus depuis le magasin. */
export function generateRecoveryCodes(customerId: string): string[] {
  const codes = Array.from({ length: RECOVERY_COUNT }, () => {
    const raw = Array.from(randomBytes(10), (byte) => RECOVERY_ALPHABET[byte % RECOVERY_ALPHABET.length]).join("");
    /* Groupés par cinq : un code se recopie à la main, sur papier ou dans un
     * gestionnaire. « 7K3M9-2PQR4 » se dicte, « 7K3M92PQR4 » se perd. */
    return `${raw.slice(0, 5)}-${raw.slice(5)}`;
  });

  mutateDb((db) => {
    db.recoveryCodes = [
      ...(db.recoveryCodes ?? []).filter((entry) => entry.customerId !== customerId),
      ...codes.map((code) => ({
        id: randomUUID(),
        customerId,
        hash: hashRecoveryCode(code),
        createdAt: new Date().toISOString(),
        usedAt: null,
      })),
    ];
  });

  return codes;
}

/** Combien de codes restent, et depuis quand. Pour l'affichage, jamais le contenu. */
export function recoveryStatus(customerId: string): { total: number; remaining: number; createdAt: string | null } {
  const entries = (readDb().recoveryCodes ?? []).filter((entry) => entry.customerId === customerId);
  return {
    total: entries.length,
    remaining: entries.filter((entry) => entry.usedAt === null).length,
    createdAt: entries.length > 0 ? entries.map((entry) => entry.createdAt).sort()[0]! : null,
  };
}

/**
 * Consomme un code. Rend `true` une seule fois par code — c'est tout l'intérêt :
 * un code de secours qui servirait deux fois serait un mot de passe bis.
 */
export function consumeRecoveryCode(customerId: string, code: string): boolean {
  const normalized = code.trim().toUpperCase().replace(/\s/g, "");
  const hash = hashRecoveryCode(normalized);
  return mutateDb((db) => {
    const entry = (db.recoveryCodes ?? []).find(
      (candidate) => candidate.customerId === customerId && candidate.hash === hash && candidate.usedAt === null,
    );
    if (!entry) return false;
    entry.usedAt = new Date().toISOString();
    return true;
  });
}
