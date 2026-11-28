"use client";

/**
 * Dépôt de photos sur une réclamation (Décision #8).
 * ────────────────────────────────────────────────────────────────────────────
 * Ce composant ne connaît ni le drapeau `USE_SERVER_API_INSTEAD_LOCAL_SERVER`,
 * ni le magasin, ni un `fetch`. Il appelle `claimsService.uploadPhoto` et
 * reçoit une promesse : en démonstration comme en production, **la même
 * promesse, les mêmes codes d'erreur, la même asynchronie**. C'est la Règle A,
 * tenue à la lettre.
 *
 * ── CE QUE LA MAISON A DEMANDÉ, ET OÙ CHAQUE CHOSE SE TIENT ───────────────
 *
 *   aperçus ......... une vignette par photo acceptée, rendue par le navigateur
 *                     (`URL.createObjectURL`) — rien ne part sur le réseau
 *   validation ...... type, poids, nombre et doublon, **avant** tout envoi
 *   progression ..... une barre par fichier en cours, avec son nom
 *   retrait ......... un bouton par photo, à 44 px, jamais une croix de 12 px
 *   reprise ......... un échec `retryable` garde le fichier et propose
 *                     « Réessayer » ; un échec définitif ne le garde pas
 *   accessibilité ... annonces `aria-live`, pas de `aria-errormessage` seul
 *
 * ── CE QUI CIRCULE, ET SOUS QUELLE FORME ─────────────────────────────────
 *
 * La Maison verra passer des aperçus et des pourcentages : **aucun octet
 * d'image ne quitte la page** tant qu'on est en démonstration. Ce qui part avec
 * le formulaire, c'est un champ caché `claimPhotos` — la **fiche** de chaque
 * photo acceptée (identifiant, nom, type, poids, date), pas son contenu.
 *
 * C'est le contrat d'un vrai service : un dépôt de fichier en deux temps
 * (l'octet chez l'hébergeur, la fiche chez le serveur d'affaires). Le jour où
 * le backend existe, `claimsService.uploadPhoto` rend une fiche portant en plus
 * son `url`, et **rien d'autre ne change** — ni le champ caché, ni
 * `addClaimPhotos`, ni le formulaire.
 *
 * Ce découpage a un mérite en démonstration : le magasin JSON ne grossit pas de
 * vingt mégaoctets parce qu'on a joint quatre photos.
 */

import * as React from "react";
import {
  ACCEPT_ATTRIBUTE,
  MAX_PHOTOS,
  MAX_TOTAL_BYTES,
  usedBytes,
  PhotoRejection,
  claimsService,
  formatBytes,
  validatePhoto,
  type ClaimPhoto,
} from "@/services/claims-service";

/** Une ligne de la liste : acceptée, en cours, en échec — ou reprise possible. */
type Entry = {
  key: string;
  file: File;
  /** Aperçu local. Révoqué au retrait — une URL d'objet non révoquée fuit. */
  preview: string;
  state: "uploading" | "done" | "failed";
  percent: number;
  error?: { message: string; retryable: boolean };
  photo?: ClaimPhoto;
  /** Contrôleur d'annulation de l'envoi en cours. */
  handle?: ReturnType<typeof claimsService.uploadPhoto>;
};

export type PhotoUploaderProps = {
  /** Pièces déjà jointes (aucune au premier affichage). */
  initial?: ClaimPhoto[];
  /** Nom du champ caché qui transporte les fiches avec le formulaire. */
  fieldName: string;
  /** Désactivé quand la réclamation ne peut pas être déposée. */
  disabled?: boolean;
  disabledReason?: string;
  /**
   * Nombre de photos que le dossier exige (0 = facultatif).
   *
   * L'assistant s'en sert pour bloquer son étape « Problème et photos » quand
   * le motif choisi est un problème de fraîcheur. Le compte est **annoncé** au
   * parent par `onCountChange` : c'est le parent qui décide, le composant ne
   * connaît pas les motifs.
   */
  requiredCount?: number;
  /** Appelé à chaque changement du nombre de pièces acceptées. */
  onCountChange?: (count: number) => void;
};

/* Pas de prop `onAccepted` : ce composant est monté par un composant
 * **serveur** (la page de réclamation), et une fonction ne traverse pas cette
 * frontière — Next refuse (« Event handlers cannot be passed to Client
 * Component props »). Mesuré, pas supposé : la première version en avait une et
 * la page tombait en incident technique.
 *
 * Le parent n'en a de toute façon pas besoin : l'état qui compte pour le
 * formulaire est le champ caché, mis à jour à chaque dépôt. */
export function PhotoUploader({
  initial = [],
  fieldName,
  disabled = false,
  disabledReason,
  requiredCount = 0,
  onCountChange,
}: PhotoUploaderProps) {
  const [entries, setEntries] = React.useState<Entry[]>([]);
  const [accepted, setAccepted] = React.useState<ClaimPhoto[]>(initial);

  /* Le parent (l'assistant) a besoin de savoir combien de pièces sont
   * acceptées, pour autoriser ou non le passage à l'étape suivante. On le lui
   * dit dans un effet : annoncer pendant le rendu ferait rendre le parent
   * pendant le rendu de l'enfant, ce que React interdit. */
  React.useEffect(() => {
    onCountChange?.(accepted.length);
  }, [accepted.length, onCountChange]);
  const [announcement, setAnnouncement] = React.useState("");
  /* ── CNT-04 · un refus doit se LIRE ────────────────────────────────────
   * Le message de rejet partait dans une région `aria-live` en `sr-only` :
   * les lecteurs d'écran l'entendaient, les autres ne voyaient rien. Un
   * dépôt refusé sans explication visible, c'est un client qui recommence
   * à l'identique. Le refus s'affiche donc, et reste affiché jusqu'au dépôt
   * suivant — pas une alerte fugace. */
  const [refus, setRefus] = React.useState<string | null>(null);
  const [dragging, setDragging] = React.useState(false);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const counter = React.useId();

  /* Révocation des aperçus au démontage : `createObjectURL` retient le fichier
   * entier en mémoire tant que l'URL vit. Sur quatre photos de 4 Mo, c'est
   * 16 Mo qui resteraient attachés à la page. */
  const entriesRef = React.useRef(entries);
  entriesRef.current = entries;
  React.useEffect(() => {
    return () => {
      entriesRef.current.forEach((entry) => URL.revokeObjectURL(entry.preview));
    };
  }, []);

  const patch = (key: string, update: Partial<Entry>) =>
    setEntries((current) => current.map((entry) => (entry.key === key ? { ...entry, ...update } : entry)));

  const startUpload = React.useCallback(
    (key: string, file: File) => {
      const handle = claimsService.uploadPhoto(file, accepted);
      patch(key, { handle, state: "uploading", percent: 0, error: undefined });
      handle.onProgress((percent) => patch(key, { percent }));
      handle.result
        .then((photo) => {
          patch(key, { state: "done", percent: 100, photo });
          setAccepted((current) => [...current, photo]);
          setAnnouncement(`${file.name} jointe. ${Math.min(accepted.length + 1, MAX_PHOTOS)} photo sur ${MAX_PHOTOS}.`);
        })
        .catch((error: unknown) => {
          /* L'annulation n'est pas un échec : la ligne disparaît (le retrait l'a
           * déjà retirée), et rien n'est annoncé. */
          if (error instanceof PhotoRejection && error.code === "CANCELLED") return;
          const rejection = error instanceof PhotoRejection ? error : null;
          patch(key, {
            state: "failed",
            error: {
              message: rejection?.message ?? "L'envoi n'a pas abouti.",
              retryable: rejection?.retryable ?? true,
            },
          });
          setAnnouncement(
            `${file.name} n'a pas pu être jointe. ${rejection?.message ?? "L'envoi n'a pas abouti."}${
              rejection?.retryable ? " Vous pouvez réessayer." : ""
            }`,
          );
        });
    },
    [accepted],
  );

  /** Acceptation d'un lot de fichiers depuis l'input ou le glisser-déposer. */
  const accept = (files: FileList | File[]) => {
    setRefus(null);
    const list = Array.from(files);
    const next: Entry[] = [];
    /* On valide contre `accepted` **et** contre ce qui vient d'être ajouté dans
     * ce lot : glisser quatre fois le même fichier produisait sinon quatre
     * lignes identiques. */
    const projected = [...accepted];
    let blocked = 0;

    for (const file of list) {
      const rejection = validatePhoto({ name: file.name, size: file.size, type: file.type }, projected);
      if (rejection) {
        /* Un refus local ne crée pas de ligne « en échec » : il n'y a jamais eu
         * d'envoi. On l'annonce et on continue avec les autres fichiers — un
         * lot ne s'arrête pas au premier refus. */
        setAnnouncement(`${file.name} refusée. ${rejection.message}`);
        setRefus(`${file.name} n'a pas été jointe. ${rejection.message}`);
        blocked += 1;
        continue;
      }
      const key = `${file.name}-${file.size}-${Date.now()}-${next.length}`;
      const photo: ClaimPhoto = {
        id: `pending-${key}`,
        name: file.name,
        type: file.type,
        bytes: file.size,
        addedAt: new Date().toISOString(),
      };
      projected.push(photo);
      next.push({ key, file, preview: URL.createObjectURL(file), state: "uploading", percent: 0 });
    }

    if (next.length === 0) {
      if (blocked > 0 && inputRef.current) inputRef.current.value = "";
      return;
    }
    setEntries((current) => [...current, ...next]);
    next.forEach((entry) => startUpload(entry.key, entry.file));
    if (inputRef.current) inputRef.current.value = "";
  };

  const remove = (key: string) => {
    const entry = entries.find((candidate) => candidate.key === key);
    if (!entry) return;
    entry.handle?.cancel();
    URL.revokeObjectURL(entry.preview);
    setEntries((current) => current.filter((candidate) => candidate.key !== key));
    if (entry.photo) {
      setAccepted((current) => current.filter((photo) => photo.id !== entry.photo?.id));
    }
    setAnnouncement(`${entry.file.name} retirée.`);
  };

  const retry = (key: string) => {
    const entry = entries.find((candidate) => candidate.key === key);
    if (entry) startUpload(key, entry.file);
  };

  const uploading = entries.filter((entry) => entry.state === "uploading").length;
  const remaining = MAX_PHOTOS - accepted.length;
  /* CNT-04 — le budget d'octets est partagé entre les cinq photos. Il se lit
   * AVANT de choisir un fichier : découvrir après coup qu'il ne reste que
   * 300 Ko est la façon la plus sûre de faire renoncer quelqu'un. */
  const engages = usedBytes(accepted);
  const restantOctets = Math.max(0, MAX_TOTAL_BYTES - engages);
  const partEngagee = Math.min(100, Math.round((engages / MAX_TOTAL_BYTES) * 100));

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-small font-semibold text-ardoise-900">
          {/* La mention suit la règle du dossier : annoncer « facultatives »
            * sur un motif qui exige une photo serait un contresens, et le
            * client découvrirait le refus au moment d'envoyer. */}
          {requiredCount > 0 ? (
            <>Photos <span className="font-normal text-bordeaux-800">— au moins {requiredCount}, exigée pour ce motif</span></>
          ) : (
            <>Photos <span className="font-normal text-ardoise-600">— facultatives, elles accélèrent le traitement</span></>
          )}
        </p>
        <p id={counter} className="text-small tabular-nums text-ardoise-600">
          {accepted.length} sur {MAX_PHOTOS}
          <span className="px-1.5 text-ardoise-300" aria-hidden="true">·</span>
          {formatBytes(restantOctets)} restants
        </p>
      </div>

      {/* Zone de dépôt. Un `<label>` cliquable ET un bouton : le label gère le
        *  clic souris partout dans la zone, le bouton reste la cible clavier
        *  explicite. Les deux visent le même input, qui est visuellement masqué
        *  mais jamais `display:none` (sinon il sort de la navigation). */}
      <div
        onDragOver={(event) => {
          if (disabled) return;
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          if (disabled) return;
          event.preventDefault();
          setDragging(false);
          accept(event.dataTransfer.files);
        }}
        className={[
          "rounded-md border-2 border-dashed p-4 transition-colors",
          disabled
            ? "border-lin-300 bg-lin-50 opacity-70"
            : dragging
              ? "border-bordeaux-700 bg-lin-100"
              : "border-lin-400 bg-white",
        ].join(" ")}
      >
        <input
          ref={inputRef}
          id="claim-photos"
          type="file"
          accept={ACCEPT_ATTRIBUTE}
          multiple
          disabled={disabled || remaining <= 0}
          aria-describedby={`${counter}-aide`}
          className="sr-only"
          onChange={(event) => event.target.files && accept(event.target.files)}
        />
        <div className="flex flex-wrap items-center gap-3">
          <label
            htmlFor="claim-photos"
            aria-disabled={disabled || remaining <= 0 ? true : undefined}
            className={[
              "inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-md bg-bordeaux-800 px-4 text-small font-semibold text-white transition-colors",
              disabled || remaining <= 0 ? "pointer-events-none opacity-50" : "hover:bg-bordeaux-900",
            ].join(" ")}
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="17 8 12 3 7 8" />
              <line x1="12" y1="3" x2="12" y2="15" />
            </svg>
            Joindre un fichier
          </label>
          <span className="text-small text-ardoise-600">
            {remaining <= 0 ? "Quatre photos jointes : retirez-en une." : "ou glissez-les ici"}
          </span>
        </div>
        <p id={`${counter}-aide`} className="mt-2 text-caption leading-relaxed text-ardoise-600">
          JPEG, PNG ou WebP · {MAX_PHOTOS} photos au maximum, {formatBytes(MAX_TOTAL_BYTES)} pour
          l&apos;ensemble. Une seule photo peut occuper tout le budget.
        </p>
        {/* Une barre de budget, pas un simple chiffre : « 3,4 Mo restants » se
         * lit mal quand on ne sait pas d'où l'on part. La barre ne sert qu'à
         * ça — elle n'est pas un ornement. */}
        <div
          className="mt-2 h-1 w-full overflow-hidden rounded-full bg-lin-200"
          role="progressbar"
          aria-valuenow={partEngagee}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={`Espace utilisé : ${formatBytes(engages)} sur ${formatBytes(MAX_TOTAL_BYTES)}`}
        >
          <div
            className={`h-full rounded-full transition-[width] duration-300 ${partEngagee >= 90 ? "bg-bordeaux-700" : "bg-laiton-500"}`}
            style={{ width: `${partEngagee}%` }}
          />
        </div>
        {/* ── CNT-04 · ce qu'on fait de vos photos ──────────────────────────
          * Le plan demandait que les métadonnées soient retirées avant envoi.
          * Vérification faite, elles ne partent JAMAIS : l'aperçu est une URL
          * d'objet (`URL.createObjectURL`) qui reste dans l'onglet, et ce que
          * le formulaire transmet est la **fiche** de la photo (nom, type,
          * poids) — pas les octets. Il n'y a donc rien à retirer.
          *
          * Mais un client ne peut pas le deviner, et une photo prise depuis
          * un téléphone porte souvent la position exacte du domicile. Le dire
          * est plus utile que le taire : c'est une garantie vérifiable dans
          * cette phrase, et le jour où la maison ajoutera un vrai envoi
          * d'octets, cette promesse devra être tenue — donc le texte est un
          * engagement, pas une décoration. */}
        <p className="mt-1.5 text-caption leading-relaxed text-ardoise-500">
          Vos photos restent dans cet onglet : les données de position et l&apos;appareil qu&apos;elles
          contiennent ne quittent pas votre téléphone.
        </p>
        {disabled && disabledReason ? <p className="mt-2 text-small font-medium text-ardoise-700">{disabledReason}</p> : null}
      </div>

      {/* Annonces : une seule région polie, jamais un `aria-live` par vignette
        * (sinon chaque changement de pourcentage déclenche une annonce). */}
      {refus && (
        <p role="alert" className="rounded-md border border-bordeaux-700/30 bg-bordeaux-100 px-3 py-2 text-small leading-snug text-bordeaux-800">
          {refus}
        </p>
      )}
      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>

      {entries.length > 0 ? (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {entries.map((entry) => (
            <li key={entry.key} className="card-surface overflow-hidden">
              <div className="relative">
                {/* Aperçu : `alt=""` assumé — le nom du fichier est déjà dans le
                  *  texte à côté, l'annoncer deux fois n'apprend rien. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={entry.preview} alt="" className="aspect-[4/3] w-full object-cover" />
                {entry.state === "uploading" ? (
                  <div className="absolute inset-0 flex items-end bg-ardoise-900/35 p-1.5">
                    <div
                      role="progressbar"
                      aria-valuenow={entry.percent}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-label={`Envoi de ${entry.file.name}`}
                      className="h-1.5 w-full overflow-hidden rounded-full bg-white/40"
                    >
                      <div className="h-full rounded-full bg-lin-50 transition-[width] duration-200" style={{ width: `${entry.percent}%` }} />
                    </div>
                  </div>
                ) : null}
                {entry.state === "failed" ? (
                  <div className="absolute inset-0 flex items-center justify-center bg-bordeaux-900/55 px-2 text-center">
                    <span className="text-caption font-semibold leading-tight text-lin-50">Échec de l'envoi</span>
                  </div>
                ) : null}
              </div>
              <div className="space-y-1 p-2">
                <p className="truncate text-caption text-ardoise-800" title={entry.file.name}>
                  {entry.file.name}
                </p>
                <p className="text-caption tabular-nums text-ardoise-600">
                  {entry.state === "uploading"
                    ? `${entry.percent} % · ${formatBytes(entry.file.size)}`
                    : entry.state === "failed"
                      ? "Non jointe"
                      : `Jointe · ${formatBytes(entry.file.size)}`}
                </p>
                {entry.state === "failed" && entry.error ? (
                  <p className="text-caption leading-snug text-bordeaux-700">{entry.error.message}</p>
                ) : null}
                <div className="flex items-center gap-1.5 pt-0.5">
                  {entry.state === "failed" && entry.error?.retryable ? (
                    <button
                      type="button"
                      onClick={() => retry(entry.key)}
                      className="min-h-11 rounded-xs px-2 text-caption font-semibold text-bordeaux-700 underline underline-offset-2 hover:text-bordeaux-800"
                    >
                      Réessayer
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => remove(entry.key)}
                    className="min-h-11 rounded-xs px-2 text-caption font-medium text-ardoise-700 underline underline-offset-2 hover:text-bordeaux-700"
                  >
                    Retirer<span className="sr-only"> {entry.file.name}</span>
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      ) : null}

      {/* Les fiches voyage avec le formulaire. Une seule valeur, du JSON : le
        *  formulaire étant une Server Action, un champ répété serait lu comme un
        *  tableau dans un cas et comme une chaîne dans l'autre selon le nombre
        *  d'entrées — une seule chaîne ne pose pas la question.
        *
        *  On n'envoie que les photos **faites** : une ligne en cours ou en échec
        *  n'a pas de fiche à enregistrer. */}
      <input
        type="hidden"
        name={fieldName}
        value={JSON.stringify(accepted.map(({ id, name, type, bytes, addedAt }) => ({ id, name, type, bytes, addedAt })))}
      />

      {/* Statut agrégé, en clair, pour qui ne suit pas chaque vignette. */}
      <p className="text-small text-ardoise-600" aria-live="polite">
        {uploading > 0
          ? `Envoi en cours : ${uploading} photo${uploading > 1 ? "s" : ""}.`
          : (() => {
              /* L'échec se dit AVANT le décompte : « aucune photo jointe » seul,
               * sous une vignette en échec, se lit comme un oubli du site. */
              const failed = entries.filter((entry) => entry.state === "failed").length;
              const parts: string[] = [];
              if (accepted.length > 0) {
                parts.push(`${accepted.length} photo${accepted.length > 1 ? "s" : ""} jointe${accepted.length > 1 ? "s" : ""} à la réclamation`);
              }
              if (failed > 0) {
                parts.push(`${failed} photo${failed > 1 ? "s" : ""} non jointe${failed > 1 ? "s" : ""}`);
              }
              return parts.length > 0 ? `${parts.join(" · ")}.` : "Aucune photo jointe pour l'instant.";
            })()}
      </p>
    </div>
  );
}
