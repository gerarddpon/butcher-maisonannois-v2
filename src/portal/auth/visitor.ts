import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

export const VISITOR_COOKIE = "ma_visitor";
const MAX_AGE_SECONDS = 60 * 60 * 24 * 30;

/**
 * Secret de signature HMAC des cookies visiteurs.
 * En production, renseigner `VISITOR_SECRET` pour conserver les carnets
 * entre redémarrages ; en démonstration, un secret éphémère est généré.
 */
const SECRET = process.env.VISITOR_SECRET ?? randomBytes(32).toString("hex");

const sign = (id: string): string => createHmac("sha256", SECRET).update(id).digest("base64url").slice(0, 27);

const signatureMatches = (id: string, signature: string): boolean => {
  const expected = sign(id);
  const a = Buffer.from(expected);
  const b = Buffer.from(signature);
  return a.length === b.length && timingSafeEqual(a, b);
};

const newId = (): string => randomBytes(16).toString("base64url");

export type VisitorCookieOptions = {
  httpOnly: true;
  sameSite: "lax";
  secure: boolean;
  path: "/";
  maxAge: number;
};

export const visitorCookieOptions = (secure: boolean): VisitorCookieOptions => ({
  httpOnly: true,
  sameSite: "lax",
  secure,
  path: "/",
  maxAge: MAX_AGE_SECONDS,
});

export async function readVisitorId(): Promise<string | null> {
  const jar = await cookies();
  const raw = jar.get(VISITOR_COOKIE)?.value;
  if (!raw) return null;
  const separator = raw.lastIndexOf(".");
  if (separator <= 0) return null;
  const id = raw.slice(0, separator);
  const signature = raw.slice(separator + 1);
  if (!id || !signatureMatches(id, signature)) return null;
  return id;
}

export async function issueVisitorId(secure: boolean): Promise<string> {
  const id = newId();
  const jar = await cookies();
  jar.set(VISITOR_COOKIE, `${id}.${sign(id)}`, visitorCookieOptions(secure));
  return id;
}

export async function clearVisitorId(): Promise<void> {
  const jar = await cookies();
  jar.set(VISITOR_COOKIE, "", { ...visitorCookieOptions(false), maxAge: 0 });
}

export const signVisitorId = sign;
