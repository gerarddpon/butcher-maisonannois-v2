"use client";

import * as React from "react";
import { Check, ImagePlus, RotateCcw } from "lucide-react";
import { Button } from "@/shared/ui/button";
import { FieldShell, Input, Textarea } from "@/shared/ui/field";
import { PhotoUploader } from "@/portal/ui/photo-uploader";
import { shortDate } from "@/portal/ui/kit";

/**
 * Réclamation en trois étapes successives — structure des captures 7.2 (étapes 1 et 2).
 *
 * Chaque étape s'affiche l'une après l'autre : « Commande et article », puis
 * « Problème et photos », puis « Résolution ». Un bouton « Continuer » fait
 * avancer, « Retour » fait revenir. Le formulaire complet est toujours dans le
 * document (les étapes masquées portent `hidden`), donc il se soumet entier
 * sans JavaScript, et les règles sont revalidées côté serveur (`submitClaim`).
 *
 * Organisation visuelle alignée sur la référence ex3 (workflow réclamation) :
 *   · stepper en grille 3 colonnes avec ligne de raccordement entre les étapes
 *   · cartes `rounded-xl border border-lin-200 bg-white p-3.5 shadow-card`
 *   · h2 `text-[22px] font-medium`, libellés `text-[16px] font-semibold`
 *   · cases carrées avec « ✓ » blanc sur fond sombre (bordure rouge pour l'article)
 *   · motif sélectionné sur bande #78675F, texte blanc
 *   · hints affichés sous chaque motif (capture 21)
 *   · poids en pleine largeur, « g » dans le cadre
 */
type Line = {
  lineId: string;
  name: string;
  lotCode: string;
  amountCents: number;
  image: string | null;
  weightLabel: string | null;
  /** Date limite de consommation, vide pour un article non périssable. */
  bestBefore: string;
};

/** « Lot : X » et, quand elle existe, « DLC : 31 oct. 2026 » — la forme de la référence 7.2. */
function LotAndDlc({ line }: { line: Line }) {
  return (
    <span className="block text-caption text-ardoise-600">
      Lot : {line.lotCode}
      {line.bestBefore ? ` | DLC : ${shortDate(line.bestBefore)}` : null}
    </span>
  );
}

export function ClaimWizard({
  reference,
  lines,
  reasons,
  remedies,
  action,
}: {
  reference: string;
  lines: Line[];
  reasons: { key: string; label: string; hint: string }[];
  remedies: { key: string; label: string; hint: string }[];
  action: (formData: FormData) => void | Promise<void>;
}) {
  const [step, setStep] = React.useState(0);
  const [lineId, setLineId] = React.useState(lines[0]?.lineId ?? "");
  const [reason, setReason] = React.useState(reasons[0]?.key ?? "");
  /* Le compteur « 0/1000 » de la capture. Il compte la DESCRIPTION, pas le
   * champ du message client : c'est le texte qui engage le dossier, et c'est
   * lui qui est borné à 1000. */
  const [messageLength, setMessageLength] = React.useState(0);
  const [remedy, setRemedy] = React.useState(remedies[0]?.key ?? "");
  const [photoCount, setPhotoCount] = React.useState(0);
  const [touched, setTouched] = React.useState<string | null>(null);

  const current = lines.find((line) => line.lineId === lineId);
  /* Le motif « Problème fraîcheur » (clé "quality") exige une photo. La
   * correspondance se fait sur la clé métier, pas sur le libellé affiché. */
  const photoRequired = reason === "quality";
  const canLeaveStep2 = !photoRequired || photoCount > 0;

  const go = (target: number) => {
    if (target === 2 && !canLeaveStep2) {
      setTouched("photo");
      return;
    }
    setTouched(null);
    setStep(target);
  };

  const railLabels = ["Commande et Article", "Problème et Photos", "Résolution"];
  const railIcons = [<span className="text-small font-semibold">1</span>, <ImagePlus size={18} aria-hidden="true" />, <RotateCcw size={18} aria-hidden="true" />];

  const selectable = (on: boolean) =>
    `grid size-[25px] shrink-0 place-items-center rounded transition-colors ${
      on ? "bg-[#5C5247] text-white" : "bg-white border border-ardoise-400"
    }`;

  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="reference" value={reference} />
      <input type="hidden" name="lineId" value={lineId} />
      <input type="hidden" name="reason" value={reason} />
      <input type="hidden" name="remedy" value={remedy} />

      {/* ── Rail des trois étapes — grille 3 colonnes, comme la référence ex3 ── */}
      <ol className="mx-auto mt-4 grid max-w-2xl grid-cols-3" aria-label="Étapes de la réclamation">
        {railLabels.map((label, index) => {
          const done = index < step;
          const active = index === step;
          return (
            <li key={label} className="relative flex flex-col items-center text-center">
              {index < 2 && (
                <span
                  aria-hidden="true"
                  className={`absolute right-1/2 top-[18px] h-0.5 w-[calc(100%-44px)] -translate-x-[22px] ${
                    done ? "bg-bordeaux-800" : "bg-lin-400"
                  }`}
                />
              )}
              <span
                aria-current={active ? "step" : undefined}
                className={`relative z-10 flex size-9 shrink-0 items-center justify-center rounded-full border-2 transition-colors ${
                  done || active
                    ? "border-bordeaux-800 bg-bordeaux-800 text-lin-50"
                    : "border-lin-400 bg-[var(--color-zone-50,#fbf9f5)] text-ardoise-500"
                }`}
              >
                {done ? (
                  <Check size={18} aria-hidden="true" />
                ) : (
                  railIcons[index]
                )}
              </span>
              <span className={`mt-1.5 text-[16px] ${
                active ? "font-bold" : "font-normal"
              } ${!done && !active ? "text-ardoise-500" : ""}`}>
                {label}
              </span>
            </li>
          );
        })}
      </ol>

      {/* ── Étape 1 : commande et article ── */}
      <fieldset hidden={step !== 0} className="rounded-xl border border-lin-200 bg-white p-3.5 shadow-[var(--shadow-card)]">
        {/* Le numéro de commande est un titre, pas une légende. La capture
         * montre « CMD-2446 — quel article est concerné ? ». */}
        <h2 className="text-[22px] font-semibold text-ardoise-900">
          {reference} — quel article est concerné ?
        </h2>
        <ul className="mt-3 space-y-2">
          {lines.map((line) => {
            const on = line.lineId === lineId;
            return (
              <li key={line.lineId}>
                <label
                  className={`flex cursor-pointer items-center gap-3 rounded-control border p-2.5 transition-colors focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-bordeaux-700 ${
                    on ? "border-ardoise-900 bg-[rgba(169,169,169,0.08)]" : "border-lin-300 bg-white hover:border-ardoise-400"
                  }`}
                  onClick={() => setLineId(line.lineId)}
                >
                  <span aria-hidden="true" className={selectable(on)}>
                    {on ? <Check size={13} strokeWidth={3} /> : null}
                  </span>
                  <input
                    type="radio"
                    name="lineChoice"
                    value={line.lineId}
                    checked={on}
                    onChange={() => setLineId(line.lineId)}
                    className="sr-only"
                  />
                  {line.image ? (
                    /* eslint-disable-next-line @next/next/no-img-element -- vignette de référence, déjà optimisée par la source */
                    <img src={line.image} alt="" width={56} height={56} className="size-14 shrink-0 rounded-xs object-cover" />
                  ) : (
                    <span aria-hidden="true" className="size-14 shrink-0 rounded-xs bg-lin-100" />
                  )}
                  <span className="min-w-0">
                    <span className="block text-body font-medium text-ardoise-900">
                      {line.name}
                      {line.weightLabel ? <span className="text-ardoise-700"> · {line.weightLabel}</span> : null}
                    </span>
                    <LotAndDlc line={line} />
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
        <div className="mt-5 flex justify-end">
          <Button type="button" variant="primary" onClick={() => go(1)} disabled={!lineId}>
            Continuer
          </Button>
        </div>
      </fieldset>

      {/* ── Étape 2 : problème et photos ── */}
      <fieldset hidden={step !== 1} className="rounded-xl border border-lin-200 bg-white p-3.5 shadow-[var(--shadow-card)]">
        <legend className="px-1 text-small font-semibold text-ardoise-900">
          {current?.name ?? "L'article"} — que constatez-vous ?
        </legend>

        {/* ── Le rappel de l'article choisi (P13-A-CLAIM-LAYOUT-01) ────────
          * La référence 7.2 garde la carte des articles visible au-dessus du
          * formulaire : on ne remplit pas une réclamation en se demandant de
          * quel produit on parle. L'étape 1 masquée, ce rappel est la seule
          * chose qui ancre le formulaire — photo, nom, lot, poids. Il ne
          * duplique rien : il relit la sélection courante, et le bouton
          * « Changer d'article » ramène à l'étape 1 sans perdre les champs
          * déjà saisis (le formulaire reste monté). */}
        {current ? (
          <div className="mt-3 flex items-start gap-3 rounded-control border border-lin-300 bg-lin-50 p-2.5" data-claim-line-recap="">
            {current.image ? (
              /* eslint-disable-next-line @next/next/no-img-element -- vignette de référence, déjà optimisée par la source */
              <img src={current.image} alt="" width={56} height={56} className="size-14 shrink-0 rounded-xs object-cover" />
            ) : (
              <span aria-hidden="true" className="size-14 shrink-0 rounded-xs bg-lin-100" />
            )}
            <div className="min-w-0">
              <p className="text-body font-medium text-ardoise-900">
                {current.name}
                {current.weightLabel ? <span className="text-ardoise-700"> · {current.weightLabel}</span> : null}
              </p>
              <LotAndDlc line={current} />
              <button
                type="button"
                onClick={() => go(0)}
                className="mt-1 text-caption font-semibold text-bordeaux-800 underline underline-offset-2 hover:text-bordeaux-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700"
              >
                Changer d&apos;article
              </button>
            </div>
          </div>
        ) : null}

        <div className="mt-3">
          <p className="text-[16px] font-semibold text-ardoise-900" id="motif-label">
            Type de problème
          </p>
          <ul
            aria-labelledby="motif-label"
            className="mt-2 divide-y divide-lin-200 overflow-hidden rounded-control border border-lin-300"
          >
            {reasons.map((item) => {
              const on = item.key === reason;
              return (
                <li key={item.key} onClick={() => setReason(item.key)}>
                  <label
                    className={`flex cursor-pointer items-center gap-3 px-3 py-2.5 transition-colors ${
                      on ? "bg-[#78675F] text-lin-50" : "bg-white text-ardoise-900 hover:bg-lin-50"
                    }`}
                  >
                    <input
                      type="radio"
                      name="reasonChoice"
                      value={item.key}
                      checked={on}
                      onChange={() => setReason(item.key)}
                      className="sr-only"
                    />
                    <span aria-hidden="true" className={selectable(on)}>
                      {on ? <Check size={13} strokeWidth={2} /> : null}
                    </span>
                    <span className="min-w-0">
                      <span className={`block text-small font-medium ${on ? "text-lin-50" : "text-ardoise-900"}`}>
                        {item.label}
                      </span>
                      {item.hint && (
                        <span className={`block text-caption ${on ? "text-lin-200" : "text-ardoise-600"}`}>{item.hint}</span>
                      )}
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="mt-4">
          <label htmlFor="weightGrams" className="block text-[16px] font-semibold text-ardoise-900">
            Poids ou quantité concernée
          </label>
          <div className="relative mt-1 w-full">
            <Input
              id="weightGrams"
              name="weightGrams"
              type="number"
              inputMode="numeric"
              min={1}
              max={50000}
              step={1}
              placeholder="800"
              aria-describedby="weightGrams-aide"
              className="h-11 w-full rounded-control border border-lin-400 bg-white pl-3 pr-12 text-body text-ardoise-900 placeholder:text-ardoise-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
            />
            <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-small font-medium text-ardoise-600">
              g
            </span>
          </div>
          <p id="weightGrams-aide" className="mt-1 text-caption text-ardoise-600">
            Si vous l'avez pesé. Laissez vide dans le doute.
          </p>
        </div>

        <div className="mt-4">
          {/* Pas de `required` HTML ici : le champ vit dans un panneau `hidden`,
           * et un navigateur refuserait la soumission d'un champ obligatoire
           * invisible sans pouvoir l'expliquer. La longueur minimale est
           * vérifiée côté serveur. */}
          <FieldShell id="message" label="Description détaillée" required>
            <Textarea
              id="message"
              name="message"
              rows={4}
              minLength={15}
              maxLength={1000}
              placeholder="Précisez votre demande ici…"
              className="portal-conversation"
              onChange={(event) => setMessageLength(event.target.value.length)}
            />
          </FieldShell>
          <p aria-hidden="true" className="mt-1 text-right text-caption tabular-nums text-ardoise-600">
            {messageLength}/1000
          </p>
        </div>

        <div className="mt-4">
          <PhotoUploader fieldName="claimPhotos" onCountChange={setPhotoCount} requiredCount={photoRequired ? 1 : 0} />
          {touched === "photo" && photoRequired && photoCount === 0 ? (
            <p role="alert" className="mt-2 text-small text-bordeaux-800">
              Un problème de fraîcheur demande au moins une photo : c'est elle qui permet à l'atelier de juger,
              et c'est elle qui vous protège d'une réponse à l'aveugle.
            </p>
          ) : null}
        </div>

        <div className="mt-4 flex flex-wrap justify-between gap-2">
          <Button type="button" variant="secondary" onClick={() => go(0)}>
            Retour
          </Button>
          <Button type="button" variant="primary" onClick={() => go(2)}>
            Continuer
          </Button>
        </div>
      </fieldset>

      {/* ── Étape 3 : résolution ── */}
      <fieldset hidden={step !== 2} className="rounded-xl border border-lin-200 bg-white p-3.5 shadow-[var(--shadow-card)]">
        <legend className="px-1 text-small font-semibold text-ardoise-900">Que souhaitez-vous ?</legend>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          {remedies.map((item) => {
            const on = item.key === remedy;
            return (
              <li key={item.key} onClick={() => setRemedy(item.key)}>
                <label
                  className={`flex h-full cursor-pointer items-start gap-3 rounded-control border p-3 transition-colors focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-bordeaux-700 ${
                    on ? "border-bordeaux-700 bg-bordeaux-50/40" : "border-lin-300 bg-white hover:border-ardoise-400"
                  }`}
                >
                  <input
                    type="radio"
                    name="remedyChoice"
                    value={item.key}
                    checked={on}
                    onChange={() => setRemedy(item.key)}
                    className="mt-0.5 size-4 shrink-0 accent-bordeaux-700"
                  />
                  <span className="min-w-0">
                    <span className="block text-small font-semibold text-ardoise-900">{item.label}</span>
                    <span className="block text-caption leading-snug text-ardoise-600">{item.hint}</span>
                  </span>
                </label>
              </li>
            );
          })}
        </ul>

        {/* Le récapitulatif : ce qui va être envoyé, en clair, avant l'envoi. */}
        <dl className="mt-4 rounded-md bg-lin-50 p-3 text-small">
          <div className="flex justify-between gap-4 py-1">
            <dt className="text-ardoise-600">Article</dt>
            <dd className="text-right font-medium text-ardoise-900">{current?.name ?? "—"}</dd>
          </div>
          <div className="flex justify-between gap-4 py-1">
            <dt className="text-ardoise-600">Problème</dt>
            <dd className="text-right font-medium text-ardoise-900">
              {reasons.find((item) => item.key === reason)?.label}
            </dd>
          </div>
          <div className="flex justify-between gap-4 py-1">
            <dt className="text-ardoise-600">Photos</dt>
            <dd className="text-right font-medium text-ardoise-900">
              {photoCount === 0 ? "Aucune" : `${photoCount} photo${photoCount > 1 ? "s" : ""}`}
            </dd>
          </div>
        </dl>

        <div className="mt-4 flex flex-wrap justify-between gap-2">
          <Button type="button" variant="secondary" onClick={() => go(1)}>
            Retour
          </Button>
          <Button type="submit" variant="primary">
            Envoyer la réclamation
          </Button>
        </div>
      </fieldset>
    </form>
  );
}
