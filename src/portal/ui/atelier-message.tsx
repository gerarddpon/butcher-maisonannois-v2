"use client";

import * as React from "react";
import { CalendarDays, Paperclip, Send, X } from "lucide-react";
import { Dialog } from "@/shared/ui/dialog";
import { Button } from "@/shared/ui/button";
import { FieldShell, Textarea } from "@/shared/ui/field";
import { ATELIER_SUBJECTS, ATELIER_MAX_BYTES } from "@/portal/services/atelier-constants";

/**
 * « Envoyer un message à l'atelier » — la modale de la capture 3.3.
 *
 * Quatre sujets cochables (plusieurs à la fois : une découpe ET un
 * conditionnement), le rappel du créneau, un message obligatoire, une pièce
 * jointe facultative. Le bouton primaire est sombre, l'annulation neutre, la
 * croix ferme — exactement la hiérarchie de la référence.
 *
 * Le formulaire est un vrai `<form>` dont `action` est la Server Action : il
 * fonctionne sans JavaScript. Le composant n'ajoute que ce qui ne peut pas
 * exister autrement — l'ouverture de la modale, le nom du fichier choisi et
 * le refus immédiat d'un fichier trop lourd ou d'un type non accepté.
 */
export function AtelierMessageButton({
  reference,
  slotLabel,
  itemSummary,
  action,
}: {
  reference: string;
  slotLabel: string;
  itemSummary: string;
  action: (formData: FormData) => void | Promise<void>;
}) {
  const [open, setOpen] = React.useState(false);
  const [selected, setSelected] = React.useState<string[]>([]);
  const [file, setFile] = React.useState<{ name: string; size: number } | null>(null);
  const [error, setError] = React.useState("");
  const inputRef = React.useRef<HTMLInputElement>(null);
  const formId = React.useId();

  const toggle = (id: string) =>
    setSelected((current) => (current.includes(id) ? current.filter((entry) => entry !== id) : [...current, id]));

  const chooseFile = (event: React.ChangeEvent<HTMLInputElement>) => {
    setError("");
    const chosen = event.target.files?.[0];
    if (!chosen) {
      setFile(null);
      return;
    }
    const accepted = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
    if (!accepted.includes(chosen.type)) {
      setError("Joignez une image JPEG, PNG, WebP ou un PDF.");
      event.target.value = "";
      setFile(null);
      return;
    }
    if (chosen.size > ATELIER_MAX_BYTES) {
      setError("La pièce jointe dépasse 5 Mo.");
      event.target.value = "";
      setFile(null);
      return;
    }
    setFile({ name: chosen.name, size: chosen.size });
  };

  return (
    <>
      <Button type="button" variant="primary" size="sm" onClick={() => setOpen(true)}>
        Envoyer un message à l&apos;atelier
      </Button>

      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Envoyer un message à l'atelier"
        panelClassName="max-h-[calc(100dvh-2rem)]"
        scrollableContentLabel="Contenu du message à l'atelier"
      >
        <form id={formId} action={action} className="space-y-4 text-left">
          <input type="hidden" name="reference" value={reference} />

          <p className="text-small leading-relaxed text-ardoise-700">
            Pour la commande <strong className="text-ardoise-900">{reference}</strong> ({itemSummary}).
          </p>

          <fieldset>
            <legend className="text-small font-semibold text-ardoise-900">Sujet de votre message</legend>
            {/* Les sujets sont des cases à cocher, pas des boutons : on peut en
              * cumuler deux, et un bouton laisserait croire qu'un seul suffit. */}
            <div className="mt-2 flex flex-wrap gap-2">
              {ATELIER_SUBJECTS.map((subject) => {
                const on = selected.includes(subject.id);
                return (
                  <label
                    key={subject.id}
                    className={`inline-flex min-h-9 cursor-pointer items-center rounded-control border px-3 text-small font-medium transition-colors focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-bordeaux-700 ${
                      on
                        ? "border-ardoise-800 bg-ardoise-800 text-lin-50"
                        : "border-lin-400 bg-white text-ardoise-800 hover:border-ardoise-500"
                    }`}
                  >
                    <input
                      type="checkbox"
                      name="subjects"
                      value={subject.id}
                      checked={on}
                      onChange={() => toggle(subject.id)}
                      className="sr-only"
                    />
                    {subject.label}
                  </label>
                );
              })}
            </div>
          </fieldset>

          <div className="flex items-start gap-2 rounded-md bg-[var(--color-zone-100)] px-3 py-2">
            <CalendarDays aria-hidden="true" size={16} className="mt-0.5 shrink-0 text-ardoise-700" />
            <p className="text-small text-ardoise-800">
              <span className="font-semibold">Date et créneau de retrait</span>
              <span className="block text-ardoise-700">{slotLabel}</span>
            </p>
          </div>

          <FieldShell id={`${formId}-body`} label="Votre message" required>
            <Textarea
              id={`${formId}-body`}
              name="body"
              rows={4}
              minLength={5}
              maxLength={2000}
              required
              placeholder="Précisez votre demande ici…"
              className="portal-conversation"
            />
          </FieldShell>

          <div>
            <p className="text-small font-semibold text-ardoise-900">Pièce jointe (facultatif)</p>
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <label htmlFor={`${formId}-file`} className="sr-only">
                Pièce jointe facultative
              </label>
              <input
                ref={inputRef}
                id={`${formId}-file`}
                type="file"
                name="attachment"
                accept="image/jpeg,image/png,image/webp,application/pdf"
                onChange={chooseFile}
                className="sr-only"
              />
              {file ? (
                <span className="inline-flex min-h-9 items-center gap-2 rounded-control border border-lin-300 bg-white px-3 text-small text-ardoise-800">
                  <span className="max-w-[16rem] truncate">{file.name}</span>
                  <button
                    type="button"
                    onClick={() => {
                      if (inputRef.current) inputRef.current.value = "";
                      setFile(null);
                    }}
                    aria-label="Retirer la pièce jointe"
                    className="grid size-6 place-items-center rounded-full text-ardoise-600 hover:bg-lin-100 hover:text-ardoise-900"
                  >
                    <X size={13} aria-hidden="true" />
                  </button>
                </span>
              ) : null}
              <Button type="button" variant="secondary" size="sm" onClick={() => inputRef.current?.click()}>
                <Paperclip aria-hidden="true" size={14} />
                Joindre un fichier
              </Button>
            </div>
            {error ? (
              <p role="alert" className="mt-2 text-small text-bordeaux-800">
                {error}
              </p>
            ) : null}
          </div>

          <div className="rounded-md border border-lin-200 bg-lin-50 px-3 py-2.5">
            <p className="text-small font-semibold text-ardoise-900">Important</p>
            <p className="mt-0.5 text-small leading-relaxed text-ardoise-700">
              Votre demande sera transmise à l&apos;atelier avant la préparation. Nous vous enverrons une confirmation par e-mail
              après validation par le boucher.
            </p>
          </div>

          <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
            <Button type="button" variant="secondary" onClick={() => setOpen(false)}>
              Annuler
            </Button>
            <Button type="submit" variant="primary">
              <Send aria-hidden="true" size={15} />
              Envoyer le message
            </Button>
          </div>
        </form>
      </Dialog>
    </>
  );
}
