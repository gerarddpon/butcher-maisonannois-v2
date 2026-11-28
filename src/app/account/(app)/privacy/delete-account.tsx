"use client";

import * as React from "react";
import { Dialog } from "@/shared/ui/dialog";
import { Button } from "@/shared/ui/button";
import { FieldShell, Input } from "@/shared/ui/field";
import { requestErasureAction } from "@/portal/actions/account";
import type { ClosureCheck } from "@/portal/services/closure";

/**
 * « Supprimer définitivement votre compte » — la modale de la capture 9.2.
 *
 * Ce qui la rend utile, ce n'est pas la confirmation : c'est l'INVENTAIRE.
 * Avant de demander le mot de passe, elle chiffre ce que la clôture laisse
 * derrière — commandes en cours, avoirs, points — et dit lesquels sont perdus.
 * Un avertissement qui ne cite aucun montant ne se lit pas ; une case à cocher
 * cochée sans rien lire ne protège personne.
 *
 * Le formulaire reste un `<form action>` : sans JavaScript, il s'affiche en
 * ligne et part normalement. La modale l'entoure, elle ne le remplace pas.
 */
export function DeleteAccount({
  check,
  pending,
}: {
  check: ClosureCheck;
  /** Une demande est déjà enregistrée : on n'en propose pas une seconde. */
  pending: boolean;
}) {
  const [open, setOpen] = React.useState(false);
  const [acknowledged, setAcknowledged] = React.useState(false);

  if (pending) return null;

  return (
    <>
      <Button type="button" variant="destructive" onClick={() => setOpen(true)}>
        Supprimer mon compte
      </Button>

      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Supprimer définitivement votre compte"
        panelClassName="max-h-[calc(100dvh-2rem)]"
        scrollableContentLabel="Vérification et confirmation de suppression du compte"
      >
        <form action={requestErasureAction} className="space-y-4">
          <p className="text-small leading-relaxed text-ardoise-800">
            Cette action est irréversible et effacera votre historique ainsi que vos préférences d&apos;atelier.
          </p>

          <div className="rounded-md border border-sauge-300 bg-sauge-50 p-4">
            <p className="text-small font-semibold text-ardoise-900">Vérification avant clôture</p>
            {check.lines.length === 0 ? (
              <p className="mt-1.5 text-small leading-relaxed text-ardoise-800">
                Rien ne resterait en suspens : aucune commande en cours, aucun avoir, aucun point.
              </p>
            ) : (
              <ul className="mt-1.5 space-y-1.5">
                {check.lines.map((line) => (
                  <li key={line.id} className="text-small leading-relaxed text-ardoise-800">
                    <span className="mr-1.5 font-semibold text-ardoise-900" aria-hidden="true">
                      {line.lost ? "✕" : "✓"}
                    </span>
                    <span className="font-semibold text-ardoise-900">{line.label}</span>
                    {line.hint ? <span className="text-ardoise-700"> — {line.hint}</span> : null}
                    {/* Le sort de la ligne est dit UNE fois : soit par son
                      * propre détail, soit par cette mention. « Perdus à la
                      * clôture… Sera perdu. » se lit comme un bégaiement. */}
                    {line.lost && !line.hint ? <span className="text-bordeaux-800"> — sera perdu.</span> : null}
                  </li>
                ))}
              </ul>
            )}
            {check.pendingValueCents > 0 ? (
              <p className="mt-2 text-small font-semibold text-ardoise-900">
                Utilisez ou demandez le remboursement de vos avoirs avant de clôturer.
              </p>
            ) : null}
          </div>

          <FieldShell id="erasure-password" label="Saisissez votre mot de passe pour confirmer" hint="Il vaut preuve que vous êtes bien à l'origine de la demande.">
            <Input id="erasure-password" name="password" type="password" autoComplete="current-password" required />
          </FieldShell>

          <label className="flex items-start gap-3 text-small leading-relaxed text-ardoise-800">
            <input
              type="checkbox"
              name="acknowledge"
              value="on"
              required
              checked={acknowledged}
              onChange={(event) => setAcknowledged(event.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 accent-bordeaux-800"
            />
            Je comprends que la suppression de mon compte Maison Annois est définitive.
          </label>

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="secondary" onClick={() => setOpen(false)}>
              Annuler
            </Button>
            <Button type="submit" variant="destructive" disabled={!acknowledged}>
              Confirmer la suppression
            </Button>
          </div>
        </form>
      </Dialog>
    </>
  );
}
