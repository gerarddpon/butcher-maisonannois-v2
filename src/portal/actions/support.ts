"use server";

/**
 * Server Actions — rétractation (F-09) et réclamations (F-10).
 * ────────────────────────────────────────────────────────────────────────────
 * La rétractation est la seule action du portail qui **doit** fonctionner sans
 * compte. L'accès est donc vérifié par le jeton de commande (G2) ou par une
 * session de membre, jamais par l'e-mail posté dans le formulaire : le service
 * reprend l'adresse de la commande.
 *
 * Le double clic est structurel, pas décoratif : l'écran de décision affiche les
 * conséquences, le second écran porte le bouton « Confirmer la rétractation ».
 */

import { revalidatePath } from "next/cache";
import { orderAccess } from "@/portal/auth/order-access";
import { currentCustomer } from "@/portal/auth/session";
import { submitClaim, addClaimMessage, addClaimPhotos, type ClaimReason, type ClaimRemedy, type ClaimPhoto } from "@/portal/services/claims";
import { submitWithdrawal } from "@/portal/services/withdrawals";
import { requireCustomer } from "@/portal/auth/guard";
import { bool, done, fail, list, str } from "./forms";

/* ── Rétractation ────────────────────────────────────────────────────────── */

export async function submitWithdrawalAction(data: FormData): Promise<void> {
  const reference = str(data, "reference", 40).toUpperCase();
  const access = await orderAccess(reference);
  if (access.level !== "member" && access.level !== "guest" && access.level !== "status") {
    fail("/track", "acces-refuse");
  }
  const order = access.order;
  const back = `/account/orders/${encodeURIComponent(order.reference)}/withdraw`;
  const member = access.level === "member" ? await currentCustomer() : null;

  const lineIds = list(data, "lineIds");
  if (lineIds.length === 0) fail(back, "lignes-requises");

  const result = await submitWithdrawal({
    order,
    lineIds,
    name: order.customerName,
    email: order.customerEmail,
    statement: str(data, "statement", 1500),
    source: member ? "member" : "guest",
    customerId: member?.id ?? null,
    goodsReturned: bool(data, "goodsReturned"),
  });

  if (!result.ok) {
    const code = result.error.includes("éligible")
      ? "lignes-requises"
      : result.error.includes("phrase")
        ? "declaration-courte"
        : "retractation-fermee";
    /* Un succès passe par `done`, jamais par `fail` : `fail` pose `?erreur=`,
     * que le rendu traduit en `role="alert"` et en ton d'alerte. Une
     * rétractation enregistrée s'annonçait donc comme un échec. */
    done(back, code);
  }

  revalidatePath(back);
  /* L'accusé est rendu dans l'URL puis relu depuis le magasin : il reste
   * consultable même après un rechargement, et c'est bien un document. */
  done(`/account/orders/${encodeURIComponent(order.reference)}`, "retractation-enregistree", {
    accuse: result.reference,
  });
}

/* ── Réclamations ────────────────────────────────────────────────────────── */

export async function submitClaimAction(data: FormData): Promise<void> {
  const reference = str(data, "reference", 40).toUpperCase();
  const access = await orderAccess(reference);
  if (access.level !== "member" && access.level !== "guest" && access.level !== "status") {
    fail("/track", "acces-refuse");
  }
  const order = access.order;
  const member = access.level === "member" ? await currentCustomer() : null;
  const back = `/account/orders/${encodeURIComponent(order.reference)}/claim`;

  /* Les fiches de photos sont validées AVANT l'appel au service : le motif
   * « qualité » exige une pièce, et cette règle se vérifie sur le nombre de
   * pièces réellement acceptables — pas sur ce que le navigateur prétend. */
  const photos = parsePhotos(str(data, "claimPhotos", 8000));

  const result = await submitClaim({
    order,
    lineId: str(data, "lineId", 60),
    reason: str(data, "reason", 30) as ClaimReason,
    remedy: str(data, "remedy", 30) as ClaimRemedy,
    message: str(data, "message", 2000),
    email: order.customerEmail,
    customerId: member?.id ?? null,
    photoCount: photos.length,
    /* Le poids déclaré, s'il y en a un. `Number("")` vaut 0 : on distingue le
     * champ vide (« pas de poids à déclarer ») du zéro saisi, et l'on borne à
     * ce qu'un rayon peut peser — au-delà, c'est une faute de frappe, et
     * l'atelier n'a que faire d'un « 120 000 g ». */
    weightGrams: (() => {
      const raw = String(data.get("weightGrams") ?? "").trim();
      if (!raw) return undefined;
      const grams = Number(raw);
      return Number.isFinite(grams) && grams > 0 && grams <= 50_000 ? Math.round(grams) : undefined;
    })(),
  });

  if (!result.ok) {
    if (result.error === "PHOTO_REQUISE") fail(back, "photo-requise");
    fail(back, result.error.includes("Décrivez") ? "message-court" : "reclamation-fermee");
  }

  /* ── Pièces jointes (Décision #8) ─────────────────────────────────────────
   * Le formulaire transporte les **fiches** des photos déjà déposées, pas les
   * octets — voir l'en-tête de `photo-uploader.tsx`. Elles sont écrites après
   * `submitClaim` : la réclamation existe, elle a sa référence, la pièce s'y
   * attache.
   *
   * Le JSON est lu avec la même défiance qu'un champ de texte : on ne fait pas
   * confiance à ce qui arrive du navigateur, on **revalide** chaque fiche —
   * type, poids, nombre — et on ignore tout le reste. Un champ forgé à la main
   * ne doit pas pouvoir déposer cinquante « photos » de 400 Mo dans le journal.
   *
   * Une photo illisible ne fait pas échouer la réclamation : le dossier est
   * enregistré, la personne reçoit sa référence, et les pièces valides sont
   * jointes. Faire perdre un dossier entier pour une vignette serait le
   * contraire du service. */
  if (photos.length > 0) addClaimPhotos(result.reference, photos);
  revalidatePath(back);
  /* Réclamations aussi : c'est là que le dossier qu'on vient d'ouvrir se
   * consulte, et c'est la page qui manquait de cache. */
  revalidatePath("/account/support");
  /* ── Où l'on atterrit après avoir signalé un problème ─────────────────
   * On renvoyait sur la page de la COMMANDE, avec un bandeau. De là, le seul
   * bouton offert était « Signaler un problème », qui ramenait vers ce même
   * formulaire : le client tournait entre la commande et la réclamation sans
   * jamais voir le dossier qu'il venait d'ouvrir. Mesuré : deux pages, deux
   * liens qui se pointent l'un l'autre, aucune sortie vers la liste.
   *
   * On atterrit donc sur « Réclamations », filtrée par le repère `dossier` :
   * le dossier créé est à l'écran, avec son numéro, son état et le lien vers
   * la commande concernée. La boucle est rompue par le haut — on entre dans
   * le suivi au lieu de revenir au point de départ. La page de commande, elle,
   * affiche toujours le dossier lié (voir `orderClaims`). */
  done(`/account/support?ok=reclamation-enregistree&dossier=${encodeURIComponent(result.reference)}`, "reclamation-enregistree", {
    dossier: result.reference,
  });
}

/**
 * Validation serveur des fiches de photos. Ne lève jamais : rend la liste de ce
 * qui est acceptable, silencieusement tronquée à la limite du service.
 *
 * Les bornes sont **répétées ici volontairement** : importer `MAX_TOTAL_BYTES` depuis
 * `claims-service` ferait dépendre une action serveur d'un module qui importe le
 * client HTTP et le drapeau public. Dupliquer quatre constantes est moins
 * dangereux que de faire entrer le navigateur dans un dossier serveur.
 */
/* Bornes dupliquées depuis `claims-service` — voir le commentaire ci-dessus.
 * Elles doivent rester alignées : c'est le seul endroit où le serveur fait
 * foi, une interface ne protège de rien. */
const MAX_PHOTOS_SERVEUR = 5;
const PLAFOND_TOTAL = 5 * 1024 * 1024;

function parsePhotos(raw: string): ClaimPhoto[] {
  if (!raw) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  const seen = new Set<string>();
  return parsed
    .filter((item): item is Record<string, unknown> => typeof item === "object" && item !== null)
    .map((item) => ({
      id: typeof item.id === "string" ? item.id.slice(0, 80) : "",
      name: typeof item.name === "string" ? item.name.slice(0, 180) : "",
      type: typeof item.type === "string" ? item.type : "",
      bytes: typeof item.bytes === "number" ? item.bytes : 0,
      addedAt: typeof item.addedAt === "string" ? item.addedAt : new Date().toISOString(),
    }))
    .filter((photo) => {
      if (!photo.id || !photo.name) return false;
      if (!["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"].includes(photo.type)) return false;
      if (!(photo.bytes > 0) || photo.bytes > PLAFOND_TOTAL) return false;
      if (seen.has(photo.id)) return false;
      seen.add(photo.id);
      return true;
    })
    .slice(0, MAX_PHOTOS_SERVEUR)
    /* ── Le budget se vérifie APRÈS la liste, pas fichier par fichier ─────
     * Cinq photos de 4 Mo sont chacune sous le plafond et font 20 Mo au
     * total : c'est exactement ce que la règle « 5 Mo au total » doit
     * arrêter. On garde donc les photos dans l'ordre de dépôt jusqu'à
     * épuisement du budget, et on s'arrête — sans jamais dépasser. */
    .reduce<ClaimPhoto[]>((gardees, photo) => {
      const engages = gardees.reduce((somme, gardee) => somme + gardee.bytes, 0);
      if (engages + photo.bytes > PLAFOND_TOTAL) return gardees;
      gardees.push(photo);
      return gardees;
    }, []);
}

export async function replyToClaimAction(data: FormData): Promise<void> {
  /* Le fil vit désormais à deux endroits : replié dans la liste, et déployé
   * dans le dossier (`/account/support/REC-…`). La destination du retour est
   * portée par le formulaire lui-même (`retour`), et **validée** : une valeur
   * venue du client ne décide pas où l'on atterrit après une écriture. Seules
   * les deux routes de réclamation sont acceptées. */
  const retour = str(data, "retour", 120);
  const target = /^\/account\/support(\/REC-[A-Za-z0-9-]{6,40})?$/.test(retour) ? retour : "/account/support";
  const customer = await requireCustomer(target);
  const claimId = str(data, "claimId", 60);
  const result = addClaimMessage(claimId, "customer", str(data, "message", 2000));
  if (!result.ok) fail(target, "message-court");
  revalidatePath("/account/support");
  if (target !== "/account/support") revalidatePath(target);
  done(target, "message-envoye");
}
