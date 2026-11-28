import "server-only";
import type { NextRequest } from "next/server";

/**
 * Utilitaires de sécurité HTTP côté serveur.
 * Regroupe la protection CSRF (vérification Origin/Host), la limitation de débit
 * en fenêtre glissante et la normalisation/assainissement des textes utilisateur.
 */

type Bucket = { timestamps: number[] };
const rateBuckets = new Map<string, Bucket>();
const MAX_BUCKETS = 5_000;

export type RateLimitResult = {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
};

/**
 * Limiteur de débit par fenêtre glissante en mémoire de processus.
 * Purge les seaux expirés pour éviter toute dérive mémoire.
 */
export function rateLimit(key: string, maxRequests: number, windowMs: number): RateLimitResult {
  const now = Date.now();
  const cutoff = now - windowMs;

  if (rateBuckets.size > MAX_BUCKETS) {
    for (const [bucketKey, bucket] of rateBuckets.entries()) {
      if (bucket.timestamps.length === 0 || bucket.timestamps[bucket.timestamps.length - 1] <= cutoff) {
        rateBuckets.delete(bucketKey);
      }
    }
  }

  const entry = rateBuckets.get(key) ?? { timestamps: [] };
  entry.timestamps = entry.timestamps.filter((ts) => ts > cutoff);

  if (entry.timestamps.length >= maxRequests) {
    const oldest = entry.timestamps[0] ?? now;
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    rateBuckets.set(key, entry);
    return { allowed: false, remaining: 0, retryAfterSeconds };
  }

  entry.timestamps.push(now);
  rateBuckets.set(key, entry);
  return {
    allowed: true,
    remaining: Math.max(0, maxRequests - entry.timestamps.length),
    retryAfterSeconds: 0,
  };
}

/** Extrait une empreinte client IP fiable pour les clés de rate-limit. */
export function clientIpFromRequest(request: Request | NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const realIp = request.headers.get("x-real-ip")?.trim();
  return forwarded || realIp || "unknown";
}

/**
 * Vérification CSRF Same-Origin sur les routes mutantes.
 * Valide l'en-tête `Origin` (ou à défaut `Referer`) face à `Host` / `NEXT_PUBLIC_SITE_URL`.
 */
export function isSameOriginRequest(request: Request | NextRequest): boolean {
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  const origin = request.headers.get("origin");
  const referer = request.headers.get("referer");
  const configuredSite = process.env.NEXT_PUBLIC_SITE_URL;

  const allowedHosts = new Set<string>();
  if (host) allowedHosts.add(host.toLowerCase());
  if (configuredSite) {
    try {
      allowedHosts.add(new URL(configuredSite).host.toLowerCase());
    } catch {
      /* URL de configuration invalide ignorée */
    }
  }

  if (allowedHosts.size === 0) return false;

  const candidate = origin ?? referer;
  if (!candidate) {
    /* Requête serveur-à-serveur ou client sans Origin/Referer autorisée seulement
     * si Sec-Fetch-Site confirme same-origin/same-site/none. */
    const secFetchSite = request.headers.get("sec-fetch-site");
    return secFetchSite === null || secFetchSite === "same-origin" || secFetchSite === "same-site" || secFetchSite === "none";
  }

  try {
    const parsed = new URL(candidate);
    return allowedHosts.has(parsed.host.toLowerCase());
  } catch {
    return false;
  }
}

/**
 * Assainit une chaîne utilisateur avant stockage ou rendu texte :
 * supprime les caractères de contrôle et neutralise les chevrons HTML.
 */
export function sanitizePlainText(value: unknown, maxLength = 500): string {
  if (typeof value !== "string") return "";
  return value
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/[<>]/g, "")
    .trim()
    .slice(0, maxLength);
}
