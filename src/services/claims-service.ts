/**
 * Service de réclamation — dépôt, message et **pièces jointes** (Décision #8).
 * ────────────────────────────────────────────────────────────────────────────
 * Deux implémentations, une seule interface, **un seul point de bascule**
 * (`isMock`, c'est-à-dire `USE_SERVER_API_INSTEAD_LOCAL_SERVER`). Aucun
 * composant ne connaît la valeur du drapeau : le formulaire de réclamation
 * appelle `claimsService.uploadPhoto` et ne sait pas — ne peut pas savoir — si
 * l'octet a traversé un réseau.
 *
 * ── CE QUI N'EXISTAIT PAS ────────────────────────────────────────────────
 *
 * Le formulaire de réclamation n'avait aucun champ fichier, et `Claim` n'avait
 * aucun emplacement pour une pièce jointe. Ce fichier ajoute les deux, dans le
 * respect de la Règle A : la **forme** de la réponse ne dépend pas de la
 * source. En démonstration comme en production, `uploadPhoto` rend un objet
 * `{ ok: true, photo }` ou lève une `PhotoRejection` avec un **code** et un
 * **statut HTTP**, exactement comme le ferait un serveur.
 *
 * ── CE QUE LA DÉMONSTRATION A LE DROIT DE FAIRE ──────────────────────────
 *
 * Rien ne sort de la page : en mode simulé, **aucune requête réseau n'est
 * émise** (vérifié : le client HTTP refuse de partir, et ce service n'est
 * jamais appelé quand `isMock` est faux). La progression est produite par un
 * `setTimeout` — mais la durée, les paliers et les échecs sont ceux qu'on
 * attendrait d'un vrai envoi, parce qu'un formulaire qui n'échoue jamais ne se
 * teste jamais.
 *
 * ── LES ÉCHECS SONT REPRODUCTIBLES, PAS ALÉATOIRES ───────────────────────
 *
 * Un échec aléatoire rend une démonstration irreproductible et une recette
 * impossible. Les trois échecs sont donc **déclenchés par le nom du fichier**,
 * ce qui laisse la Maison les provoquer à la main quand elle veut montrer le
 * comportement :
 *
 *   · un nom contenant `trop-lourd`  → 413, comme un serveur qui refuse le poids
 *   · un nom contenant `mauvais-type` → 415, type non accepté
 *   · un nom contenant `panne`       → 500, échec de transport (reprise possible)
 *
 * Et deux échecs qui ne sont pas des simulacres, ceux-là : un fichier trop gros
 * ou d'un type refusé sont rejetés **par la validation elle-même**, avant tout
 * envoi, avec le même code et le même message que le serveur aurait rendus.
 */

import { isMock } from "@/core/config/env";
import { http } from "@/services/http/client";
import type { ClaimPhoto } from "@/core/domain/claims";

/* ── Contrat public ──────────────────────────────────────────────────────── */

/** Codes d'erreur. Le premier bloc est vérifié **localement**, avant l'envoi. */
export type PhotoErrorCode =
  | "EMPTY_FILE"          /* fichier de 0 octet */
  | "TOO_LARGE"           /* au-delà de `MAX_BYTES` */
  | "UNSUPPORTED_TYPE"    /* ni JPEG ni PNG ni WebP ni HEIC */
  | "TOO_MANY"            /* au-delà de `MAX_PHOTOS` déjà jointes */
  | "DUPLICATE"           /* même fichier déjà joint */
  | "UPLOAD_FAILED"       /* 500 simulé ou réel : reprise possible */
  | "CANCELLED"           /* annulé par la personne */
  | "NETWORK";            /* transport coupé */

export class PhotoRejection extends Error {
  constructor(
    readonly code: PhotoErrorCode,
    /** Statut HTTP équivalent — le même que celui du serveur réel. */
    readonly status: number,
    message: string,
    /** `true` si un nouvel essai peut aboutir sans rien changer. */
    readonly retryable: boolean,
  ) {
    super(message);
    this.name = "PhotoRejection";
  }
}

export type UploadHandle = {
  /** Progression réelle, de 0 à 100. */
  onProgress: (callback: (percent: number) => void) => void;
  /** Résout avec la photo acceptée, rejette avec une `PhotoRejection`. */
  result: Promise<ClaimPhoto>;
  /** Annule l'envoi ; la promesse est rejetée avec le code `CANCELLED`. */
  cancel: () => void;
};

/* ── Règles, écrites une fois ────────────────────────────────────────────── */

/* ── CNT-04 · cinq photos, 5 Mo AU TOTAL ──────────────────────────────────
 *
 * Décision du client, et elle change la nature de la règle : la limite n'est
 * plus « 5 Mo par photo » mais « 5 Mo pour les cinq ». Ce n'est pas un détail
 * d'arithmétique, c'est un autre contrôle.
 *
 * Avec une limite PAR PHOTO, la validation d'un fichier ne dépend que de lui :
 * cinq photos de 4 Mo passent, et l'on envoie 20 Mo. Avec une limite AU TOTAL,
 * un fichier n'est acceptable que *par rapport aux autres* : deux photos de
 * 2,5 Mo sont refusées trois fois de suite, alors que chacune est sous le
 * plafond. `validatePhoto` doit donc recevoir le total déjà joint, et son
 * message doit dire combien il RESTE, pas seulement que c'est trop.
 *
 * Le plafond par fichier ne disparaît pas : il devient le total lui-même.
 * Une seule photo ne peut pas peser plus que le budget entier — inutile
 * d'avoir deux nombres, ils seraient confondus à la première lecture. */
export const MAX_TOTAL_BYTES = 5 * 1024 * 1024;
/** Cinq photos : produit, lot, emballage, étiquette, plus une d'ensemble. */
export const MAX_PHOTOS = 5;
/** Plafond d'un fichier : le budget entier, puisqu'une photo peut le remplir. */
export const MAX_BYTES = MAX_TOTAL_BYTES;

/** Octets déjà engagés par les photos jointes. */
export function usedBytes(existing: ClaimPhoto[]): number {
  return existing.reduce((total, photo) => total + photo.bytes, 0);
}
/** Types acceptés. HEIC est là parce que c'est ce que produit un iPhone ; il est
 *  refusé par beaucoup de serveurs, donc l'interface le dit et propose JPEG. */
export const ACCEPTED_MIME = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif",
] as const;

export const ACCEPT_ATTRIBUTE = "image/jpeg,image/png,image/webp,image/heic,image/heif";

const mimeLabel = (mime: string): string =>
  mime === "image/jpeg" ? "JPEG" : mime === "image/png" ? "PNG" : mime === "image/webp" ? "WebP" : mime.replace("image/", "").toUpperCase();

/* `0` s'écrit « 0 Ko », pas « 1 Ko » : le `Math.max(1, …)` qui protégeait
 * d'un affichage vide faisait mentir le compteur de budget au repos
 * (« Espace utilisé : 1 Ko » sur une zone neuve). Un arrondi ne doit jamais
 * inventer une quantité. */
export const formatBytes = (bytes: number): string => {
  if (bytes <= 0) return "0 Ko";
  return bytes >= 1024 * 1024
    ? `${(bytes / 1024 / 1024).toFixed(1).replace(".", ",")} Mo`
    : `${Math.round(bytes / 1024)} Ko`;
};

/**
 * Validation **locale**, celle qui ne coûte rien et qui doit être identique
 * côté serveur : un formulaire ne doit jamais envoyer un octet qu'il sait déjà
 * refusé. Rend `null` si le fichier est acceptable.
 */
export function validatePhoto(file: { name: string; size: number; type: string }, existing: ClaimPhoto[]): PhotoRejection | null {
  if (file.size === 0) return new PhotoRejection("EMPTY_FILE", 400, "Ce fichier est vide.", false);
  /* Le budget est partagé : on regarde ce qui reste, pas seulement la taille
   * du fichier. Un refus qui ne dit pas « il reste 1,2 Mo » laisse le client
   * deviner, et il réessaie avec la même photo. */
  const restant = MAX_TOTAL_BYTES - usedBytes(existing);
  if (existing.length === 0 && file.size > MAX_TOTAL_BYTES) {
    return new PhotoRejection(
      "TOO_LARGE",
      413,
      `${formatBytes(file.size)} : la limite est de ${formatBytes(MAX_TOTAL_BYTES)} au total, pour toutes les photos.`,
      false,
    );
  }
  if (file.size > restant) {
    return new PhotoRejection(
      "TOO_LARGE",
      413,
      restant <= 0
        ? `Les ${MAX_PHOTOS} photos atteignent déjà le plafond de ${formatBytes(MAX_TOTAL_BYTES)}. Retirez-en une pour en ajouter une autre.`
        : `${formatBytes(file.size)} est trop lourd : il reste ${formatBytes(restant)} sur les ${formatBytes(MAX_TOTAL_BYTES)}. Retirez une photo ou joignez un fichier plus léger.`,
      false,
    );
  }
  if (!(ACCEPTED_MIME as readonly string[]).includes(file.type)) {
    return new PhotoRejection(
      "UNSUPPORTED_TYPE",
      415,
      file.type
        ? `Le format ${mimeLabel(file.type)} n'est pas accepté. Envoyez une photo JPEG, PNG ou WebP.`
        : "Ce fichier n'est pas reconnu comme une image. Envoyez une photo JPEG, PNG ou WebP.",
      false,
    );
  }
  if (existing.length >= MAX_PHOTOS) {
    return new PhotoRejection("TOO_MANY", 409, `${MAX_PHOTOS} photos au maximum. Retirez-en une pour en ajouter une autre.`, false);
  }
  if (existing.some((photo) => photo.name === file.name && photo.bytes === file.size)) {
    return new PhotoRejection("DUPLICATE", 409, "Cette photo est déjà jointe.", false);
  }
  return null;
}

/** Échec forcé par le nom du fichier — voir l'en-tête. `null` si le nom est neutre. */
function forcedFailure(name: string): PhotoRejection | null {
  const lower = name.toLowerCase();
  if (lower.includes("trop-lourd")) return new PhotoRejection("TOO_LARGE", 413, "Le serveur a refusé ce fichier : trop lourd.", false);
  if (lower.includes("mauvais-type")) return new PhotoRejection("UNSUPPORTED_TYPE", 415, "Le serveur n'accepte pas ce format.", false);
  if (lower.includes("panne")) return new PhotoRejection("UPLOAD_FAILED", 500, "L'envoi a échoué. Réessayez : la photo n'a pas été perdue.", true);
  return null;
}

/* ── Interface ───────────────────────────────────────────────────────────── */

export type ClaimsService = {
  uploadPhoto(file: File, existing: ClaimPhoto[]): UploadHandle;
};

/* ── Implémentation de démonstration ─────────────────────────────────────── */

/**
 * Le rythme d'un envoi réel : la progression n'est pas linéaire (les premiers
 * octets partent vite, l'accusé du serveur arrive après), et le dernier palier
 * ne vaut 100 qu'une fois l'acceptation connue — sinon un échec afficherait
 * « 100 % ».
 */
const MOCK_STEPS = [8, 19, 33, 48, 61, 73, 84, 91, 96, 99];

const mockClaimsService: ClaimsService = {
  uploadPhoto(file, existing) {
    const listeners: ((percent: number) => void)[] = [];
    let timer: ReturnType<typeof setTimeout> | null = null;
    let cancelled = false;
    let rejectWith: ((reason: PhotoRejection) => void) | null = null;

    const result = new Promise<ClaimPhoto>((resolve, reject) => {
      rejectWith = reject;
      const local = validatePhoto({ name: file.name, size: file.size, type: file.type }, existing);
      if (local) {
        /* Refus immédiat, sans progression : le fichier n'a jamais été envoyé.
         * Le rejet part au tour suivant pour que l'appelant ait le temps de
         * brancher son `onProgress` — même asynchronie que la réussite. */
        timer = setTimeout(() => reject(local), 0);
        return;
      }

      const forced = forcedFailure(file.name);
      let step = 0;
      const tick = () => {
        if (cancelled) return;
        listeners.forEach((listener) => listener(MOCK_STEPS[step]));
        if (forced && step === 6) {
          /* L'échec tombe aux deux tiers : c'est là qu'un serveur répond, et
           * c'est là que l'interface doit savoir reprendre. */
          reject(forced);
          return;
        }
        step += 1;
        if (step < MOCK_STEPS.length) {
          timer = setTimeout(tick, 110 + step * 22);
          return;
        }
        listeners.forEach((listener) => listener(100));
        resolve({
          id: `photo-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
          name: file.name,
          type: file.type,
          bytes: file.size,
          addedAt: new Date().toISOString(),
        });
      };
      timer = setTimeout(tick, 60);
    });

    return {
      onProgress: (callback) => {
        listeners.push(callback);
      },
      result,
      cancel: () => {
        if (cancelled) return;
        cancelled = true;
        if (timer) clearTimeout(timer);
        rejectWith?.(new PhotoRejection("CANCELLED", 499, "Envoi annulé.", false));
      },
    };
  },
};

/* ── Implémentation API réelle ───────────────────────────────────────────── */

/**
 * Même contrat, même asynchronie, mêmes codes : seule la source des octets
 * change. Le jour où le backend existe, il suffit que
 * `USE_SERVER_API_INSTEAD_LOCAL_SERVER=true` et que `POST /claims/:ref/photos`
 * réponde `{ photo }` — **aucune ligne d'interface ne bouge**.
 *
 * La progression d'un `fetch` n'est pas exposée par le navigateur sans
 * `XMLHttpRequest` ; on ne prétend donc pas la simuler ici : le composant reçoit
 * un palier d'attente, puis 100. C'est une différence de granularité, pas de
 * contrat — et elle est assumée plutôt que maquillée.
 */
const apiClaimsService: ClaimsService = {
  uploadPhoto(file, existing) {
    const local = validatePhoto({ name: file.name, size: file.size, type: file.type }, existing);
    const listeners: ((percent: number) => void)[] = [];
    let rejectWith: ((reason: PhotoRejection) => void) | null = null;

    const result = new Promise<ClaimPhoto>((resolve, reject) => {
      rejectWith = reject;
      if (local) {
        queueMicrotask(() => reject(local));
        return;
      }
      const body = new FormData();
      body.append("file", file, file.name);
      listeners.forEach((listener) => listener(45));
      http<{ photo: ClaimPhoto }>("/claims/photos", { method: "POST", body })
        .then((response) => {
          listeners.forEach((listener) => listener(100));
          resolve(response.photo);
        })
        .catch((error: unknown) => {
          const status = typeof error === "object" && error !== null && "status" in error ? Number((error as { status: number }).status) : 0;
          reject(
            new PhotoRejection(
              status === 413 ? "TOO_LARGE" : status === 415 ? "UNSUPPORTED_TYPE" : status >= 500 ? "UPLOAD_FAILED" : "NETWORK",
              status || 0,
              status >= 500 ? "L'envoi a échoué. Réessayez : la photo n'a pas été perdue." : "L'envoi n'a pas abouti.",
              status >= 500 || status === 0,
            ),
          );
        });
    });

    return {
      onProgress: (callback) => {
        listeners.push(callback);
      },
      result,
      cancel: () => {
        rejectWith?.(new PhotoRejection("CANCELLED", 499, "Envoi annulé.", false));
      },
    };
  },
};

export const claimsService: ClaimsService = isMock ? mockClaimsService : apiClaimsService;

export type { ClaimPhoto };
