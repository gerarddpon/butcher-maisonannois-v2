/**
 * F-03 / F-14 · Sessions serveur.
 * ────────────────────────────────────────────────────────────────────────────
 * Cookie **HttpOnly**, `SameSite=Lax`, `Secure` dès que la requête est en
 * HTTPS, et une empreinte de jeton en base — jamais le jeton lui-même.
 *
 * Deux horloges, comme le demande la spec :
 *   · inactivité : 2 h (`IDLE_MS`)
 *   · durée absolue : 30 jours (`ABSOLUTE_MS`)
 * L'identifiant de session est **rotationné à chaque connexion** : une session
 * volée avant la connexion ne survit pas à celle-ci.
 *
 * Le portail lit la session côté serveur à chaque requête. Rien n'est décidé
 * par le client (spec H7).
 */

import "server-only";
import { clearVisitorId, readVisitorId } from "./visitor";
import { claimVisitorFavourites } from "@/portal/services/favourite";
import { cookies, headers } from "next/headers";
import { randomUUID } from "node:crypto";
import { mutateDb, readDb, type PortalCustomer, type PortalSession } from "@/portal/data/store";
import { randomToken, sha256 } from "./password";

const COOKIE = "ma_portal_sid";
const IDLE_MS = 2 * 3_600_000;
const ABSOLUTE_MS = 30 * 24 * 3_600_000;
/** Intervalle minimal entre deux écritures de `lastSeenAt` (une par minute). */
const TOUCH_MS = 60_000;

export type SessionContext = { session: PortalSession; customer: PortalCustomer };

const deviceOf = (userAgent: string): string => {
  const ua = userAgent.toLowerCase();
  if (/iphone|android|mobile/.test(ua)) return "Téléphone";
  if (/ipad|tablet/.test(ua)) return "Tablette";
  return "Ordinateur";
};

const browserOf = (userAgent: string): string => {
  const ua = userAgent.toLowerCase();
  if (ua.includes("edg/")) return "Edge";
  if (ua.includes("firefox")) return "Firefox";
  if (ua.includes("chrome")) return "Chrome";
  if (ua.includes("safari")) return "Safari";
  return "Navigateur";
};

async function requestMeta() {
  const headerList = await headers();
  const userAgent = headerList.get("user-agent") ?? "";
  const ip =
    headerList.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    headerList.get("x-real-ip") ||
    "0.0.0.0";
  const proto = headerList.get("x-forwarded-proto") ?? "http";
  return { userAgent, ipHash: sha256(`${ip}::${process.env.PORTAL_IP_SALT ?? "maison-annois"}`), secure: proto === "https" };
}

/** Crée une session et pose le cookie. */
export async function startSession(customerId: string): Promise<void> {
  const secret = randomToken(32);
  const meta = await requestMeta();
  const now = Date.now();

  const session: PortalSession = {
    id: randomUUID(),
    tokenHash: sha256(secret),
    customerId,
    createdAt: new Date(now).toISOString(),
    lastSeenAt: new Date(now).toISOString(),
    absoluteExpiresAt: new Date(now + ABSOLUTE_MS).toISOString(),
    revokedAt: null,
    ipHash: meta.ipHash,
    userAgent: meta.userAgent.slice(0, 300),
    device: `${deviceOf(meta.userAgent)} · ${browserOf(meta.userAgent)}`,
  };

  mutateDb((db) => {
    /* Rotation : la session précédente du même navigateur est révoquée. */
    db.sessions
      .filter((existing) => existing.customerId === customerId && existing.revokedAt === null && existing.userAgent === session.userAgent)
      .forEach((existing) => {
        existing.revokedAt = new Date().toISOString();
      });
    db.sessions.push(session);
  });

  const store = await cookies();
  store.set(COOKIE, secret, {
    httpOnly: true,
    sameSite: "lax",
    secure: meta.secure,
    path: "/",
    maxAge: Math.floor(ABSOLUTE_MS / 1000),
  });

  /* ── Le carnet de visiteur rejoint le compte ─────────────────────────────
   * Un visiteur qui a coché des cœurs avant de s'inscrire ne doit pas les
   * perdre — et surtout, il ne doit pas se retrouver avec deux carnets : celui
   * de son cookie et celui de son compte. On réaffecte les lignes au
   * `customerId` **avant** que le cookie ne tombe, dans la même opération.
   *
   * Ce bloc ne peut pas faire échouer la connexion : un carnet perdu est
   * ennuyeux, une connexion perdue est grave. D'où le `try` et l'absence de
   * propagation. */
  try {
    const visitorId = await readVisitorId();
    if (visitorId) {
      await claimVisitorFavourites(visitorId, customerId);
      await clearVisitorId();
    }
  } catch {
    /* Le carnet reste au visiteur : il sera repris à la prochaine connexion
     * depuis le même navigateur, ou pas du tout. Rien n'est cassé. */
  }
}

/**
 * Session courante, ou `null`.
 * Une session expirée (inactivité ou durée absolue) est révoquée à la lecture :
 * le portail ne se contente pas de lancer une exception côté client.
 */
export async function currentSession(): Promise<SessionContext | null> {
  const store = await cookies();
  const secret = store.get(COOKIE)?.value;
  if (!secret) return null;

  const hash = sha256(secret);
  const db = readDb();
  const session = db.sessions.find((candidate) => candidate.tokenHash === hash);
  if (!session || session.revokedAt) return null;

  const now = Date.now();
  const idle = now - new Date(session.lastSeenAt).getTime();
  const expired = idle > IDLE_MS || now > new Date(session.absoluteExpiresAt).getTime();
  if (expired) {
    mutateDb((draft) => {
      const target = draft.sessions.find((candidate) => candidate.id === session.id);
      if (target) target.revokedAt = new Date(now).toISOString();
    });
    return null;
  }

  const customer = db.customers.find((candidate) => candidate.id === session.customerId);
  if (!customer || customer.status === "anonymised") return null;

  if (now - new Date(session.lastSeenAt).getTime() > TOUCH_MS) {
    mutateDb((draft) => {
      const target = draft.sessions.find((candidate) => candidate.id === session.id);
      if (target) target.lastSeenAt = new Date(now).toISOString();
    });
  }

  return { session, customer };
}

export async function currentCustomer(): Promise<PortalCustomer | null> {
  return (await currentSession())?.customer ?? null;
}

export async function endSession(): Promise<void> {
  const store = await cookies();
  const secret = store.get(COOKIE)?.value;
  if (secret) {
    const hash = sha256(secret);
    mutateDb((db) => {
      const target = db.sessions.find((candidate) => candidate.tokenHash === hash && candidate.revokedAt === null);
      if (target) target.revokedAt = new Date().toISOString();
    });
  }
  store.delete(COOKIE);
}

/** Révocation ciblée (F-14 : « sign out other devices »). */
export function revokeSession(sessionId: string): void {
  mutateDb((db) => {
    const target = db.sessions.find((candidate) => candidate.id === sessionId);
    if (target && !target.revokedAt) target.revokedAt = new Date().toISOString();
  });
}

export function revokeOtherSessions(customerId: string, keepSessionId: string): number {
  return mutateDb((db) => {
    let count = 0;
    for (const session of db.sessions) {
      if (session.customerId === customerId && session.id !== keepSessionId && !session.revokedAt) {
        session.revokedAt = new Date().toISOString();
        count += 1;
      }
    }
    return count;
  });
}

export function activeSessions(customerId: string): PortalSession[] {
  return readDb()
    .sessions.filter((session) => session.customerId === customerId && !session.revokedAt)
    .sort((a, b) => new Date(b.lastSeenAt).getTime() - new Date(a.lastSeenAt).getTime());
}

/* ── Accès invité à une commande (G2), jeton porté par un cookie ─────────── */

export const ORDER_COOKIE = "ma_portal_order";

export async function grantOrderAccess(secret: string, secure: boolean): Promise<void> {
  const store = await cookies();
  store.set(ORDER_COOKIE, secret, {
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/",
    maxAge: 30 * 60,
  });
}

export async function revokeOrderAccess(): Promise<void> {
  const store = await cookies();
  store.delete(ORDER_COOKIE);
}

export const orderCookieSecure = async (): Promise<boolean> => (await requestMeta()).secure;
