/**
 * Identité de **visiteur** — celle qui permet à un cœur de fonctionner sans
 * compte, sans qu'aucun favori ne soit stocké dans le navigateur.
 *
 * ────────────────────────────────────────────────────────────────────────────
 * POURQUOI CE FICHIER EXISTE
 *
 * La Décision #5 demande **une seule source de favoris : le serveur**. Or un
 * visiteur n'a pas de compte, donc pas de `customerId`. Trois issues possibles :
 *
 *   (a) interdire le cœur hors session — on perd le geste le plus spontané de
 *       la boutique ;
 *   (b) garder le carnet `localStorage` — c'est exactement ce que la décision
 *       interdit, et c'est l'origine des « deux carnets » ;
 *   (c) **donner au visiteur une identité serveur** : un identifiant opaque,
 *       dans un cookie `HttpOnly`, qui ne contient aucun favori. Les favoris
 *       restent dans le magasin serveur, sous cet identifiant.
 *
 * C'est (c), et c'est ce fichier.
 *
 * CE QUE LE COOKIE CONTIENT, ET CE QU'IL NE CONTIENT PAS
 *
 *   · contenu : un identifiant aléatoire de 128 bits, et sa signature HMAC ;
 *   · pas de favoris, pas de panier, pas de nom, pas d'e-mail ;
 *   · `HttpOnly` — illisible par un script, donc non exfiltrable par une XSS ;
 *   · `SameSite=Lax` — un site tiers ne peut pas lire la liste à votre insu ;
 *   · durée : 30 jours, renouvelée à chaque usage.
 *
 * CE QU'IL N'EST PAS
 *
 *   · pas une session : il ne donne accès à **rien** d'autre que la liste de
 *     favoris de cet identifiant, et aucune page privée ne l'accepte ;
 *   · pas une preuve d'identité : `currentCustomer()` continue de faire foi ;
 *   · pas un traceur publicitaire : aucun tiers ne le reçoit, et la politique
 *     de confidentialité le mentionne.
 *
 * Le jour où la personne ouvre un compte, `claimVisitorFavourites()` réaffecte
 * les lignes à son `customerId` et le cookie tombe. Aucune recopie côté
 * navigateur, donc aucun risque de divergence entre deux carnets.
 */

import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

export const VISITOR_COOKIE = "ma_visitor";
const MAX_AGE_SECONDS = 60 * 60 * 24 * 30;

/**
 * Secret de signature.
 *
 * En démonstration, un secret d'instance est engendré au démarrage : un cookie
 * signé par une instance précédente est refusé, ce qui se traduit par un
 * visiteur neuf — jamais par une erreur visible. En production, la Maison
 * fournit `VISITOR_SECRET` ; l'absence de ce secret en production est signalée
 * bruyamment, parce qu'un secret régénéré à chaque redémarrage viderait les
 * carnets de tous les visiteurs.
 */
const SECRET =
  process.env.VISITOR_SECRET ??
  (() => {
    if (process.env.NODE_ENV === "production") {
      console.warn(
        "[favoris] VISITOR_SECRET absent : les carnets de visiteurs seront perdus à chaque redémarrage. " +
          "Poser cette variable avant la mise en production.",
      );
    }
    return randomBytes(32).toString("hex");
  })();

const sign = (id: string): string => createHmac("sha256", SECRET).update(id).digest("base64url").slice(0, 27);

/** Comparaison à temps constant : une signature se compare, elle ne se devine pas. */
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

/**
 * Identifiant de visiteur de la requête en cours, ou `null`.
 *
 * Ne crée **jamais** d'identifiant : la lecture d'une liste ne doit pas écrire
 * un cookie. La création est explicite (`issueVisitorId`), appelée au premier
 * cœur coché.
 */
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

/**
 * Émet un identifiant de visiteur et pose le cookie.
 *
 * `secure` est calculé par l'appelant (`orderCookieSecure()` dans le portail,
 * même logique) : en HTTP de développement un cookie `Secure` ne serait jamais
 * renvoyé, et le carnet paraîtrait vide à chaque navigation.
 */
export async function issueVisitorId(secure: boolean): Promise<string> {
  const id = newId();
  const jar = await cookies();
  jar.set(VISITOR_COOKIE, `${id}.${sign(id)}`, visitorCookieOptions(secure));
  return id;
}

/** Retire le cookie : appelé quand un visiteur devient client. */
export async function clearVisitorId(): Promise<void> {
  const jar = await cookies();
  jar.set(VISITOR_COOKIE, "", { ...visitorCookieOptions(false), maxAge: 0 });
}

/** Exposé pour les vérifications : la signature d'un identifiant. */
export const signVisitorId = sign;
