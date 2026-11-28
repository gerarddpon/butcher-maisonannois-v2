"use client";

import * as React from "react";
import { Button } from "@/shared/ui/button";
import { FieldShell, Checkbox } from "@/shared/ui/field";
import type { Store } from "@/core/domain/fulfilment";

/* ──────────────────────────────────────────────────────────────────────────
 * DEMANDE DE DEVIS — le seul formulaire du site qui ne vend rien
 * ────────────────────────────────────────────────────────────────────────
 * Il n'ouvre pas de commande, il ouvre une conversation : une date, un
 * nombre de convives, une pièce, un téléphone. Trois conséquences de
 * conception, tirées de ce que le formulaire N'EST PAS :
 *
 *   1. **Aucun compte requis.** On ne demande pas de mot de passe à
 *      quelqu'un qui organise un baptême.
 *   2. **Peu de champs, et aucun décoratif.** Cinq champs obligatoires, tout
 *      le reste optionnel. Un formulaire long sur une page de devis se
 *      remplit à moitié puis se ferme.
 *   3. **La confirmation dit ce qui va se passer.** Pas « merci, c'est
 *      envoyé » : qui rappelle, sous quel délai, et à quel numéro.
 *
 * ── ÉTATS ────────────────────────────────────────────────────────────────
 * `idle` → `sending` → `sent` | `error`. Le bouton porte son propre état de
 * chargement (donc pas de double envoi), et les erreurs de validation sont
 * posées champ par champ, reliées par `aria-describedby`, jamais dans une
 * alerte unique en tête de formulaire.
 * ----------------------------------------------------------------------- */

const CONVIVES = ["8 à 15", "15 à 30", "30 à 60", "Plus de 60"];
const PRESTATIONS = [
  "Méchoui (agneau entier à la broche)",
  "Buffet de charcuterie",
  "Pièces à griller au poids",
  "Grande table (pièce d'honneur)",
  "Autre — nous en parlons",
];

type FormState = "idle" | "sending" | "sent" | "error";
type Errors = Partial<Record<"lastName" | "phone" | "date" | "guests" | "prestation" | "consent", string>>;

/** Date minimale : 72 h, le délai de préparation annoncé sur la page. */
const minDate = () => {
  const d = new Date();
  d.setDate(d.getDate() + 3);
  return d.toISOString().slice(0, 10);
};

export function DevisForm({ stores }: { stores: Store[] }) {
  const [state, setState] = React.useState<FormState>("idle");
  const [errors, setErrors] = React.useState<Errors>({});
  const [reference, setReference] = React.useState<string | null>(null);
  const [storeId, setStoreId] = React.useState(stores[0]?.id ?? "");
  const sentRef = React.useRef<HTMLDivElement>(null);

  /* Après envoi, le focus va sur la confirmation : un lecteur d'écran qui ne
   * voit pas le formulaire disparaître doit apprendre que c'est réussi. */
  React.useEffect(() => {
    if (state === "sent") sentRef.current?.focus();
  }, [state]);

  const onSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const value = (key: string) => String(data.get(key) ?? "").trim();

    const next: Errors = {};
    if (!value("lastName")) next.lastName = "Indiquez un nom pour que le comptoir vous rappelle.";
    const phone = value("phone").replace(/[\s.-]/g, "");
    if (!/^0\d{9}$/.test(phone)) next.phone = "Un numéro à 10 chiffres, sans indicatif international.";
    if (!value("date")) next.date = "La date du repas, même approximative.";
    else if (value("date") < minDate()) next.date = "Le comptoir prépare un méchoui en 72 h : choisissez une date plus lointaine.";
    if (!value("guests")) next.guests = "Le nombre de convives détermine la pièce et le poids.";
    if (!value("prestation")) next.prestation = "Choisissez une prestation, ou « Autre ».";
    if (!data.get("consent")) next.consent = "Nous avons besoin de votre accord pour vous rappeler.";

    setErrors(next);
    if (Object.keys(next).length > 0) {
      /* On amène le premier champ fautif à l'écran ET au focus : la personne
       * qui remplit au clavier ne doit pas chercher ce qui bloque. */
      const first = document.querySelector<HTMLElement>("[data-invalid='true']");
      first?.focus();
      return;
    }

    setState("sending");
    try {
      const response = await fetch("/api/devis", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          lastName: value("lastName"),
          firstName: value("firstName"),
          phone,
          email: value("email"),
          date: value("date"),
          guests: value("guests"),
          prestation: value("prestation"),
          storeId,
          notes: value("notes"),
        }),
      });
      if (!response.ok) throw new Error(String(response.status));
      const json = (await response.json()) as { reference: string };
      setReference(json.reference);
      setState("sent");
    } catch {
      setState("error");
    }
  };

  if (state === "sent") {
    return (
      <div
        ref={sentRef}
        tabIndex={-1}
        role="status"
        className="rounded-lg border border-sauge-600/40 bg-sauge-100/60 p-6 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700"
      >
        <p className="overline text-sauge-700">Demande enregistrée</p>
        <p className="mt-2 font-serif text-h3 text-ardoise-900">Le comptoir vous rappelle.</p>
        <p className="mt-3 text-small leading-relaxed text-ardoise-700">
          Votre demande porte la référence <strong className="tabular-nums">{reference}</strong>. Nous rappelons sous
          deux heures ouvrées au numéro indiqué, pour arrêter la pièce, le poids et l'heure de retrait.
        </p>
        <Button
          type="button"
          variant="secondary"
          className="mt-5"
          onClick={() => {
            setState("idle");
            setReference(null);
          }}
        >
          Faire une autre demande
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate className="rounded-lg border border-lin-200 bg-white p-6 shadow-[var(--shadow-card)] sm:p-7">
      <h2 className="font-serif text-h3 text-ardoise-900">Demander un devis</h2>
      <p className="mt-2 text-small leading-relaxed text-ardoise-600">
        Cinq champs, deux minutes. Nous rappelons sous deux heures ouvrées — sans engagement.
      </p>

      {state === "error" && (
        <div role="alert" className="mt-5 rounded-md border border-danger-600/30 bg-danger-100 p-4">
          <p className="text-small font-semibold text-danger-700">L'envoi n'a pas abouti.</p>
          <p className="mt-1 text-small leading-relaxed text-ardoise-800">
            Vérifiez votre connexion et réessayez. En cas d'urgence, le comptoir prend la demande au téléphone.
          </p>
        </div>
      )}

      {/* ── `grid-cols-1` explicite : `minmax(0, 1fr)` ────────────────────
       * La piste implicite d'une grille mesure son minimum sur le CONTENU.
       * Un `<input>` a une largeur intrinsèque d'environ 20 caractères : à
       * 320 px en confort 150 % (racine à 24 px), cette largeur dépasse la
       * colonne disponible de 12 px, et la page entière déborde.
       *
       * `grid-cols-1` déclare la piste en `minmax(0, 1fr)`, qui ignore le
       * contenu et prend la place disponible. Le champ garde `w-full` et
       * rien ne change à taille normale — c'est la même mesure qui, sur la
       * page, avait fait déborder les `<select>` de la colonne de droite. */}
      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <FieldShell id="devis-nom" label="Nom" required error={errors.lastName}>
          <input
            id="devis-nom"
            required
            name="lastName"
            autoComplete="family-name"
            data-invalid={errors.lastName ? "true" : undefined}
            aria-describedby={errors.lastName ? "devis-nom-error" : undefined}
            aria-invalid={errors.lastName ? true : undefined}
            className="h-12 w-full rounded-md border border-lin-400 bg-white px-3.5 text-body text-ardoise-900 placeholder:text-ardoise-400 focus-visible:border-ardoise-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700"
            placeholder="Dupont"
          />
        </FieldShell>
        <FieldShell id="devis-prenom" label="Prénom">
          <input
            id="devis-prenom"
            name="firstName"
            autoComplete="given-name"
            className="h-12 w-full rounded-md border border-lin-400 bg-white px-3.5 text-body text-ardoise-900 placeholder:text-ardoise-400 focus-visible:border-ardoise-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700"
            placeholder="Marie"
          />
        </FieldShell>

        <FieldShell id="devis-tel" label="Téléphone" required error={errors.phone} hint="Celui sur lequel le comptoir peut rappeler.">
          <input
            id="devis-tel"
            required
            name="phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel-national"
            data-invalid={errors.phone ? "true" : undefined}
            aria-describedby={errors.phone ? "devis-tel-error" : "devis-tel-hint"}
            aria-invalid={errors.phone ? true : undefined}
            className="h-12 w-full rounded-md border border-lin-400 bg-white px-3.5 text-body tabular-nums text-ardoise-900 placeholder:text-ardoise-400 focus-visible:border-ardoise-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700"
            placeholder="06 12 34 56 78"
          />
        </FieldShell>
        <FieldShell id="devis-email" label="Courriel" hint="Facultatif — pour recevoir le devis écrit.">
          <input
            id="devis-email"
            name="email"
            type="email"
            autoComplete="email"
            className="h-12 w-full rounded-md border border-lin-400 bg-white px-3.5 text-body text-ardoise-900 placeholder:text-ardoise-400 focus-visible:border-ardoise-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700"
            placeholder="marie@exemple.fr"
          />
        </FieldShell>

        <FieldShell id="devis-date" label="Date du repas" required error={errors.date}>
          <input
            id="devis-date"
            name="date"
            type="date"
            min={minDate()}
            data-invalid={errors.date ? "true" : undefined}
            aria-describedby={errors.date ? "devis-date-error" : undefined}
            aria-invalid={errors.date ? true : undefined}
            className="h-12 w-full rounded-md border border-lin-400 bg-white px-3.5 text-body tabular-nums text-ardoise-900 focus-visible:border-ardoise-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700"
          />
        </FieldShell>
        <FieldShell id="devis-convives" label="Convives" required error={errors.guests}>
          <select
            id="devis-convives"
            required
            name="guests"
            defaultValue=""
            data-invalid={errors.guests ? "true" : undefined}
            aria-describedby={errors.guests ? "devis-convives-error" : undefined}
            aria-invalid={errors.guests ? true : undefined}
            className="h-12 w-full rounded-md border border-lin-400 bg-white px-3 text-body text-ardoise-900 focus-visible:border-ardoise-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700"
          >
            <option value="" disabled>
              Choisir…
            </option>
            {CONVIVES.map((value) => (
              <option key={value} value={value}>
                {value} personnes
              </option>
            ))}
          </select>
        </FieldShell>

        <FieldShell id="devis-prestation" label="Prestation" required error={errors.prestation} className="sm:col-span-2">
          <select
            id="devis-prestation"
            required
            name="prestation"
            defaultValue=""
            data-invalid={errors.prestation ? "true" : undefined}
            aria-describedby={errors.prestation ? "devis-prestation-error" : undefined}
            aria-invalid={errors.prestation ? true : undefined}
            className="h-12 w-full rounded-md border border-lin-400 bg-white px-3 text-body text-ardoise-900 focus-visible:border-ardoise-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700"
          >
            <option value="" disabled>
              Choisir…
            </option>
            {PRESTATIONS.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </FieldShell>

        {stores.length > 1 && (
          <FieldShell id="devis-boutique" label="Boutique" hint="Celle qui préparera et d'où partira le retrait." className="sm:col-span-2">
            <select
              id="devis-boutique"
              name="storeId"
              value={storeId}
              onChange={(event) => setStoreId(event.target.value)}
              className="h-12 w-full rounded-md border border-lin-400 bg-white px-3 text-body text-ardoise-900 focus-visible:border-ardoise-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700"
            >
              {stores.map((store) => (
                <option key={store.id} value={store.id}>
                  {store.name}
                </option>
              ))}
            </select>
          </FieldShell>
        )}

        <FieldShell id="devis-notes" label="Précisions" hint="Allergies, matériel sur place, heure de service…" className="sm:col-span-2">
          <textarea
            id="devis-notes"
            name="notes"
            rows={3}
            className="w-full rounded-md border border-lin-400 bg-white px-3.5 py-3 text-body leading-relaxed text-ardoise-900 placeholder:text-ardoise-400 focus-visible:border-ardoise-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700"
            placeholder="Jardin, 25 personnes, service à 13 h…"
          />
        </FieldShell>
      </div>

      <div className="mt-5">
        <Checkbox
          id="devis-consent"
          name="consent"
          label="J'accepte d'être rappelé au numéro indiqué au sujet de cette demande."
          error={errors.consent}
        />
      </div>

      <Button type="submit" size="lg" fullWidth className="mt-6" loading={state === "sending"}>
        {state === "sending" ? "Envoi…" : "Envoyer ma demande"}
      </Button>
    </form>
  );
}
