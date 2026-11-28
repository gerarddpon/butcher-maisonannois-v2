/**
 * API des favoris — la **seule** porte d'entrée de la vitrine vers le carnet.
 *
 * ────────────────────────────────────────────────────────────────────────────
 * POURQUOI UNE ROUTE, ET PAS UNE SERVER ACTION SUR CHAQUE CŒUR
 *
 * Le cœur d'une carte produit est un contrôle client, répété sur une grille de
 * 47 cartes. Une server action par clic renverrait un re-rendu complet de la
 * page à chaque battement de cœur — coûteux et désorientant (le focus saute).
 * Une route JSON renvoie **l'état du favori**, et le composant ne met à jour
 * qu'un bouton.
 *
 * ────────────────────────────────────────────────────────────────────────────
 * SÉCURITÉ (Décision #7, appliquée dès cette phase)
 *
 *   · **Propriétaire résolu côté serveur**, jamais transmis par le client : un
 *     corps de requête ne peut pas dire « ces favoris sont à quelqu'un
 *     d'autre ». On lit la session, puis le cookie de visiteur, dans cet ordre.
 *   · **Méthodes bornées** : `GET`, `POST`, `DELETE`. Toute autre méthode tombe
 *     en `405` avec l'en-tête `Allow` — un client qui se trompe doit pouvoir le
 *     savoir.
 *   · **Corps borné et validé** : un `slug` de 120 caractères au plus, contrôlé
 *     au catalogue avant écriture. Pas de JSON libre, pas de liste en vrac.
 *   · **`Cache-Control: no-store`** : une liste de favoris est personnelle ;
 *     elle ne doit jamais être servie depuis un cache partagé.
 *   · **Pas de bruit** : une erreur renvoie un message court et un code, jamais
 *     une trace, jamais un chemin de fichier.
 *   · **Limite de débit** par propriétaire : un cœur maintenu enfoncé ne doit
 *     pas pouvoir écrire des centaines de lignes.
 */

import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { isSameOriginRequest } from "@/core/http/security";
import { currentCustomer } from "@/portal/auth/session";
import { issueVisitorId, readVisitorId } from "@/portal/auth/visitor";
import {
  addFavourite,
  clearFavourites,
  hasFavourite,
  ownerOf,
  removeFavourite,
  slugsFor,
  toggleFavourite,
  type Owner,
} from "@/portal/services/favourite";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const NO_STORE = { "Cache-Control": "no-store, max-age=0", Vary: "Cookie" } as const;
const MAX_SLUG = 120;
const favouritesPostSchema = z.union([
  z.object({ clear: z.literal(true) }),
  z.object({ slug: z.string().trim().min(1).max(MAX_SLUG) }),
]);

/* ── Limite de débit ───────────────────────────────────────────────────────
 * En mémoire du processus : suffisant pour couper un cœur bloqué, honnête sur
 * sa limite (elle ne survit pas à un redémarrage, et ne partage rien entre
 * instances). En production, la limite vit côté serveur — c'est écrit ici pour
 * ne pas laisser croire que celle-ci suffit. */
const WINDOW_MS = 60_000;
const MAX_WRITES = 30;
const buckets = new Map<string, { count: number; resetAt: number }>();

function throttled(key: string): boolean {
  const now = Date.now();
  const bucket = buckets.get(key);
  if (!bucket || now > bucket.resetAt) {
    buckets.set(key, { count: 1, resetAt: now + WINDOW_MS });
    return false;
  }
  bucket.count += 1;
  return bucket.count > MAX_WRITES;
}

/* ── Résolution du propriétaire ────────────────────────────────────────────
 * La session d'abord : un client authentifié ne doit jamais écrire dans le
 * carnet de son navigateur, même si le cookie de visiteur traîne encore. C'est
 * la règle qui empêche les deux carnets de réapparaître par accident. */
async function resolveOwner(): Promise<{ owner: Owner | null; isVisitor: boolean }> {
  const customer = await currentCustomer();
  if (customer) return { owner: ownerOf.customer(customer.id), isVisitor: false };
  const visitorId = await readVisitorId();
  if (visitorId) return { owner: ownerOf.visitor(visitorId), isVisitor: true };
  return { owner: null, isVisitor: true };
}

/** `true` en HTTPS, `false` en HTTP de développement — même règle que le portail. */
function isSecure(request: NextRequest): boolean {
  const forwarded = request.headers.get("x-forwarded-proto");
  if (forwarded) return forwarded.split(",")[0].trim() === "https";
  return request.nextUrl.protocol === "https:";
}

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: NO_STORE });

function allow(): NextResponse {
  return new NextResponse(null, { status: 405, headers: { ...NO_STORE, Allow: "GET, POST, DELETE" } });
}

/*
 * GET /api/favourites        → { items, slugs, owner: "customer" | "visitor" }
 * GET /api/favourites?slug=x → { favourite: true|false }
 *
 * Une lecture ne crée **jamais** de cookie : consulter une page ne doit pas
 * déposer d'identifiant. Le cookie naît au premier cœur coché.
 */
export async function GET(request: NextRequest) {
  const { owner, isVisitor } = await resolveOwner();
  const slug = request.nextUrl.searchParams.get("slug");

  if (slug) {
    if (slug.length > MAX_SLUG) return json({ error: "Référence invalide.", code: "INVALID_SLUG" }, 400);
    return json({ favourite: owner ? await hasFavourite(owner, slug) : false });
  }

  return json({
    owner: isVisitor ? "visitor" : "customer",
    slugs: owner ? await slugsFor(owner) : [],
  });
}

/*
 * POST /api/favourites  { slug }  → { favourite: true|false }
 * POST /api/favourites  { clear: true } → { cleared: n }
 *
 * Sans session ni cookie, la première écriture crée l'identité de visiteur :
 * c'est le seul moment où un cookie est déposé, et il ne contient qu'un
 * identifiant signé.
 */
export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request)) {
    return json({ error: "Origine non autorisée.", code: "FORBIDDEN_ORIGIN" }, 403);
  }

  let rawPayload: unknown;
  try {
    rawPayload = await request.json();
  } catch {
    return json({ error: "Requête illisible.", code: "INVALID_BODY" }, 400);
  }

  const parsed = favouritesPostSchema.safeParse(rawPayload);
  if (!parsed.success) {
    return json({ error: "Référence de pièce invalide.", code: "INVALID_SLUG" }, 400);
  }
  const payload = parsed.data;

  const { owner, isVisitor } = await resolveOwner();
  const key = owner ? `${owner.kind}:${owner.id}` : "anonymous";

  if (throttled(key)) {
    return json({ error: "Trop de modifications en peu de temps. Réessayez dans un instant.", code: "RATE_LIMITED" }, 429);
  }

  /* Une identité de visiteur n'est créée qu'au moment où elle sert. */
  let effective = owner;
  if (!effective) {
    const visitorId = await issueVisitorId(isSecure(request));
    effective = ownerOf.visitor(visitorId);
  }

  if ("clear" in payload && payload.clear === true) {
    const cleared = await clearFavourites(effective);
    return json({ cleared });
  }

  const slug = "slug" in payload ? payload.slug : "";
  if (!slug || slug.length > MAX_SLUG) {
    return json({ error: "Référence de pièce invalide.", code: "INVALID_SLUG" }, 400);
  }

  const result = await toggleFavourite(effective, slug);
  if (!result.ok) {
    return json({ error: result.error, code: result.code }, result.code === "UNKNOWN_PRODUCT" ? 404 : 409);
  }

  /* Un visiteur qui se connecte plus tard verra son carnet repris par le compte
   * au moment de la connexion (`claimVisitorFavourites`) : rien à faire ici. */
  return json({ favourite: await hasFavourite(effective, slug), owner: isVisitor ? "visitor" : "customer" });
}

/*
 * DELETE /api/favourites?slug=x  → { favourite: false }
 * DELETE /api/favourites         → { cleared: n }
 *
 * La sémantique HTTP compte : retirer un favori n'est pas « basculer ». Un
 * composant qui veut l'état sûr peut appeler `DELETE` sans risquer d'ajouter.
 */
export async function DELETE(request: NextRequest) {
  if (!isSameOriginRequest(request)) {
    return json({ error: "Origine non autorisée.", code: "FORBIDDEN_ORIGIN" }, 403);
  }
  const { owner } = await resolveOwner();
  if (!owner) {
    /* Rien à retirer : un visiteur inconnu a un carnet vide. On ne dépose pas
     * de cookie pour lui annoncer une absence. */
    return json({ cleared: 0, favourite: false });
  }
  if (throttled(`${owner.kind}:${owner.id}`)) {
    return json({ error: "Trop de modifications en peu de temps.", code: "RATE_LIMITED" }, 429);
  }

  const slug = request.nextUrl.searchParams.get("slug");
  if (!slug) {
    return json({ cleared: await clearFavourites(owner) });
  }
  if (slug.length > MAX_SLUG) return json({ error: "Référence invalide.", code: "INVALID_SLUG" }, 400);
  await removeFavourite(owner, slug);
  return json({ favourite: false });
}

export async function PUT() {
  return allow();
}
export async function PATCH() {
  return allow();
}

