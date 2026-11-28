"use client";

import * as React from "react";
import { Dialog } from "@/shared/ui/dialog";
import { Button } from "@/shared/ui/button";
import { FieldShell, Input, Select, Textarea } from "@/shared/ui/field";
import { saveButcheryPreferenceAction } from "@/portal/actions/butchery";
import {
  BUTCHERY_FAMILIES,
  CUT_PRESETS,
  NOTE_MAX_CHARS,
  PREPARATION_OPTIONS,
  type ButcheryFamily,
} from "@/portal/config/butchery-presets";

/**
 * « Ajouter une consigne de découpe » — la modale de la capture 8.2.
 *
 * Pourquoi une modale ici, alors que le reste du portail préfère les pages
 * ouvertes : la référence montre un geste court et réversible (« Ajouter »),
 * lancé depuis une tuile. Une page entière pour six champs ferait perdre le
 * contexte — on ne saurait plus sur quelle pièce on travaille. La modale
 * nomme la pièce en tête, garde le formulaire au-dessus de la liste, et
 * « Annuler » ramène exactement où l'on était.
 *
 * Le formulaire reste un `<form action={…}>` : sans JavaScript, il part
 * normalement vers le serveur. La modale ne remplace pas le formulaire, elle
 * l'entoure.
 */
export function CuttingConsigne({
  product,
  saved,
  family,
  justSaved = false,
}: {
  product: { slug: string; name: string };
  /** Vient de `?ok=preference-enregistree` : la modale se referme d'elle-même
   *  au retour du serveur, jamais avant. */
  /** Préférence existante, pour pré-remplir les champs. */
  saved?: {
    thicknessMm: number | null;
    trim: string;
    boneless: boolean;
    portionGrams: number | null;
    roastTying: string;
    packaging: string;
    note: string;
    preparations?: string[];
    family?: string;
    bonesForStock?: boolean;
    isothermalCrates?: number;
    detailedLabel?: boolean;
    minceGrindMm?: number | null;
  } | null;
  /** Famille de la pièce, déduite de sa catégorie. Passée par la page même
   * quand aucune préférence n'est encore enregistrée : la famille suit la
   * pièce, elle ne se choisit pas. */
  family?: string | null;
  justSaved?: boolean;
}) {
  const [open, setOpen] = React.useState(false);
  const [thickness, setThickness] = React.useState<number | null>(saved?.thicknessMm ?? null);
  const [preparations, setPreparations] = React.useState<string[]>(
    saved?.preparations ?? (saved ? [saved.trim === "parée" ? "pared" : "", saved.roastTying === "ficelée" ? "tied" : "", saved.boneless ? "boneless" : ""].filter(Boolean) : ["pared", "tied"]),
  );

  /* La famille suit la pièce, elle ne se choisit pas : le client a déjà dit
   * ce qu'il voulait en cliquant la tuile. Quand aucune préférence n'est
   * encore enregistrée, on la déduit de la catégorie du produit (GAP-25).
   * Les cinq familles restent visibles comme repère de lecture — pas comme
   * second choix à faire. */
  const activeFamily = (saved?.family ?? family ?? null) as ButcheryFamily | null;

  /* Fermer la modale après un enregistrement réussi — pas au clic sur
   * « Enregistrer ». Démonter le formulaire avant que l'action serveur ne
   * parte l'empêcherait de partir : la consigne serait perdue, sans message. */
  React.useEffect(() => {
    if (justSaved) setOpen(false);
  }, [justSaved]);

  const toggle = (id: string) =>
    setPreparations((previous) => (previous.includes(id) ? previous.filter((item) => item !== id) : [...previous, id]));

  return (
    <>
      <Button type="button" variant={saved ? "secondary" : "primary"} size="sm" onClick={() => setOpen(true)}>
        {saved ? "Modifier la consigne" : "Ajouter une consigne"}
      </Button>

      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={saved ? "Modifier la consigne de découpe" : "Ajouter une consigne de découpe"}
        panelClassName="max-h-[calc(100dvh-2rem)]"
        scrollableContentLabel="Formulaire de consigne de découpe"
      >
        <form action={saveButcheryPreferenceAction} className="space-y-5">
          <input type="hidden" name="slug" value={product.slug} />
          {/* Ces réglages vivent dans le panneau « Conditionnement consigné »
            * de la page. La modale ne les montre pas — mais un formulaire qui
            * ne les envoie pas les REMET À ZÉRO à l'enregistrement : on
            * perdait sa consigne de bacs en modifiant une épaisseur. Ils
            * partent donc en champs cachés, avec leur valeur courante. */}
          <input type="hidden" name="isothermalCrates" value={saved?.isothermalCrates ?? 0} />
          <input type="hidden" name="detailedLabel" value={saved?.detailedLabel === false ? "" : "on"} />
          <input type="hidden" name="minceGrindMm" value={saved?.minceGrindMm ?? ""} />

          <div>
            <p className="text-small font-semibold text-ardoise-900">Catégorie de viande ou morceau</p>
            <p className="mt-0.5 text-caption text-ardoise-600">{product.name}</p>
            <ul className="mt-2 flex flex-wrap gap-1.5">
              {BUTCHERY_FAMILIES.map((entry) => {
                const active = entry.id === activeFamily;
                return (
                  <li key={entry.id}>
                    <span
                      aria-current={active ? "true" : undefined}
                      className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-caption font-semibold ${
                        active
                          ? "border-ardoise-900 bg-ardoise-900 text-lin-50"
                          : "border-lin-300 bg-white text-ardoise-600"
                      }`}
                    >
                      {active ? <span aria-hidden="true">✓</span> : null}
                      {entry.label}
                    </span>
                  </li>
                );
              })}
            </ul>
            <p className="mt-1 text-caption text-ardoise-600">
              Elle vient du produit choisi. Pour une autre famille, choisissez une autre pièce.
            </p>
          </div>

          <fieldset>
            <legend className="text-small font-semibold text-ardoise-900">Épaisseur ou type de coupe</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {CUT_PRESETS.map((preset) => {
                const active = thickness === preset.thicknessMm && (preset.thicknessMm !== null || thickness === null);
                return (
                  <button
                    key={preset.label}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setThickness(preset.thicknessMm)}
                    className={`min-h-11 rounded-pill border px-3.5 text-small font-medium transition-colors ${
                      active
                        ? "border-sauge-700 bg-sauge-100 text-sauge-900"
                        : "border-lin-300 bg-white text-ardoise-800 hover:border-lin-400"
                    }`}
                  >
                    {active ? <span aria-hidden="true">✓ </span> : null}
                    {preset.label}
                  </button>
                );
              })}
            </div>
            <FieldShell id="thicknessMm" label="Valeur exacte (facultatif)" hint="Entre 5 et 60 mm. Vide : la coupe choisie ci-dessus.">
              <Input
                id="thicknessMm"
                name="thicknessMm"
                type="number"
                min={5}
                max={60}
                step={1}
                value={thickness ?? ""}
                onChange={(event) => setThickness(event.target.value === "" ? null : Number(event.target.value))}
                className="max-w-[9rem]"
              />
            </FieldShell>
          </fieldset>

          <fieldset>
            <legend className="text-small font-semibold text-ardoise-900">Préparation et finition</legend>
            <div className="mt-2 grid grid-cols-1 gap-x-6 gap-y-1 sm:grid-cols-2">
              {PREPARATION_OPTIONS.map((option) => (
                <label key={option.id} className="flex min-h-11 items-center gap-2.5 text-small text-ardoise-800">
                  <input
                    type="checkbox"
                    name="preparations"
                    value={option.id}
                    checked={preparations.includes(option.id)}
                    onChange={() => toggle(option.id)}
                    className="h-4 w-4 accent-ardoise-900"
                  />
                  {option.label}
                </label>
              ))}
            </div>
            {/* « Désossée » n'est pas une case décorative : c'est le champ
              * `boneless` du service. Deux cases pour un même fait
              * finiraient par se contredire — celle-ci EST celle-là, envoyée
              * sous le nom que le service attend. */}
            <input type="hidden" name="boneless" value={preparations.includes("boneless") ? "on" : ""} />
          </fieldset>

          {/* Les champs historiques restent : ils portent ce que le formulaire
            * de la capture ne montre pas mais que l'atelier lit — parage,
            * ficelage, portions, conditionnement. Les supprimer parce qu'ils
            * ne sont pas sur l'image retirerait de l'information utile. */}
          <details className="rounded-md border border-lin-200 p-3">
            <summary className="min-h-11 cursor-pointer text-small font-semibold text-ardoise-900">
              Précisions pour l&apos;atelier (parage, ficelage, portions, conditionnement)
            </summary>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <FieldShell id="trim" label="Parage">
                <Select id="trim" name="trim" defaultValue={saved?.trim ?? "parée"}>
                  {["parée", "non parée", "sans gras", "avec gras"].map((value) => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
                </Select>
              </FieldShell>
              <FieldShell id="roastTying" label="Ficelage">
                <Select id="roastTying" name="roastTying" defaultValue={saved?.roastTying ?? "ficelée"}>
                  {["ficelée", "non ficelée", "en filet"].map((value) => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
                </Select>
              </FieldShell>
              <FieldShell id="portionGrams" label="Poids des portions" hint="Entre 80 g et 2 kg. Vide : pas de portion imposée.">
                <Input id="portionGrams" name="portionGrams" type="number" min={80} max={2000} step={10} defaultValue={saved?.portionGrams ?? ""} />
              </FieldShell>
              <FieldShell id="packaging" label="Conditionnement">
                <Select id="packaging" name="packaging" defaultValue={saved?.packaging ?? "papier"}>
                  {["sous-vide", "papier", "barquette"].map((value) => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
                </Select>
              </FieldShell>
            </div>
            <div className="mt-2">
              <label className="flex min-h-11 items-center gap-2.5 text-small text-ardoise-800">
                <input type="checkbox" name="bonesForStock" defaultChecked={saved?.bonesForStock ?? false} className="h-4 w-4 accent-ardoise-900" />
                Garder les os pour un fond (remis à part, sans supplément)
              </label>
            </div>
          </details>

          <FieldShell id="note" label="Notes complémentaires pour le boucher" hint={`${NOTE_MAX_CHARS} caractères au maximum.`}>
            <Textarea
              id="note"
              name="note"
              rows={3}
              maxLength={NOTE_MAX_CHARS}
              defaultValue={saved?.note ?? ""}
              placeholder="Ex. : tranches régulières pour cuisson au gril, conserver les os à part…"
            />
          </FieldShell>

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="secondary" onClick={() => setOpen(false)}>
              Annuler
            </Button>
            <Button type="submit" variant="primary">
              Enregistrer la consigne
            </Button>
          </div>
        </form>
      </Dialog>
    </>
  );
}
