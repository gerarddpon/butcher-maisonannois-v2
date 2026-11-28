"use client";

import * as React from "react";
import { requestOrderCodeAction } from "@/portal/actions/orders";
import { Button } from "@/shared/ui/button";

/* ─────────────────────────────────────────────────────────────────────────
 * TRK-03 · le renvoi du code, avec son minuteur
 *
 * Deux défauts relevés par les auditeurs : le bouton « Renvoyer un code »
 * pouvait être pressé indéfiniment (et chaque envoi consomme un jeton), et
 * rien ne disait combien de temps attendre avant qu'un renvoi ait un sens.
 *
 * ── Le piège, et comment il est évité ────────────────────────────────────
 * Une première version tenait le décompte dans un simple `useState`, armé
 * par `onSubmit`. Mesure : le bouton redevient actif immédiatement. La cause
 * est que l'action serveur **recharge la page** (redirection), ce qui remonte
 * le composant et remet le compteur à zéro. Un état local ne survit pas à
 * une navigation de document.
 *
 * L'instant du dernier envoi est donc écrit dans `sessionStorage`, qui, lui,
 * survit au rechargement dans l'onglet — et seulement dans l'onglet : rien
 * n'est partagé entre appareils, rien ne quitte le navigateur, et la mémoire
 * disparaît à la fermeture. Au montage, on relit cet instant et on reprend
 * le décompte là où il en est.
 *
 * ── Ce que le minuteur ne fait PAS ───────────────────────────────────────
 * Il ne prétend pas empêcher le renvoi : le serveur reste seul juge (il a
 * son propre étranglement). Il rend seulement l'attente lisible et évite
 * les clics réflexes.
 *
 * ── Ce qui n'est délibérément pas fait ───────────────────────────────────
 * Pas d'envoi par SMS. La maison n'a pas de fournisseur de SMS dans son
 * modèle de services ; annoncer ce canal serait promettre ce qui n'existe
 * pas derrière (P1 — l'incertitude est dite). On explique à la place quelle
 * boîte consulter, ce qui est vrai et vérifiable.
 * ───────────────────────────────────────────────────────────────────────── */

const DELAI = 30;
const CLE = (reference: string) => `maison-annois:code-renvoye:${reference}`;

function restantDepuis(reference: string): number {
  try {
    const brut = window.sessionStorage.getItem(CLE(reference));
    if (!brut) return 0;
    const ecoule = Math.floor((Date.now() - Number(brut)) / 1000);
    return Math.max(0, DELAI - ecoule);
  } catch {
    /* Navigation privée stricte, stockage refusé : on n'empêche rien, on
     * n'affiche simplement pas de décompte. Le bouton reste utilisable. */
    return 0;
  }
}

export function ResendCode({ reference }: { reference: string }) {
  /* `null` = pas encore lu côté client : on ne rend pas de décompte tant que
   * l'hydratation n'a pas eu lieu, pour ne pas afficher « 30 s » à quelqu'un
   * qui vient d'arriver. */
  const [restant, setRestant] = React.useState<number | null>(null);
  const [envoye, setEnvoye] = React.useState(false);

  React.useEffect(() => {
    setRestant(restantDepuis(reference));
  }, [reference]);

  React.useEffect(() => {
    if (restant === null || restant <= 0) return;
    const id = window.setTimeout(() => setRestant((n) => (n === null ? null : n - 1)), 1000);
    return () => window.clearTimeout(id);
  }, [restant]);

  const bloque = (restant ?? 0) > 0;

  const libelle = bloque
    ? `Nouveau code dans ${restant} s`
    : envoye
      ? "Renvoyer un code"
      : "Recevoir un nouveau code";

  /* Le bouton est rendu HORS du formulaire qui le déclenche, pour pouvoir
   * vivre sur la même ligne que « Ouvrir ma commande » dans le formulaire de
   * saisie (capture 17.3). Un bouton ne déclenche un formulaire que s'il y est
   * rattaché : d'où `form={identifiant}`, qui est la façon standard de le
   * faire sans imbriquer deux formulaires — une imbrication serait invalide. */
  const formId = `resend-${reference}`;

  return (
    <form
      id={formId}
      action={requestOrderCodeAction}
      onSubmit={() => {
        try {
          window.sessionStorage.setItem(CLE(reference), String(Date.now()));
        } catch {
          /* sans stockage, pas de décompte — le serveur reste juge */
        }
        setEnvoye(true);
        setRestant(DELAI);
      }}
      className="space-y-2"
    >
      <input type="hidden" name="reference" value={reference} />
      <Button type="submit" variant="secondary" size="lg" disabled={bloque}>
        {libelle}
      </Button>

      {/* La région `aria-live` est TOUJOURS dans le document, même vide :
        * une région insérée au moment de l'annonce n'est pas lue par tous
        * les lecteurs d'écran. */}
      <p aria-live="polite" className="min-h-4 text-caption text-ardoise-500">
        {bloque
          ? `Un nouveau code pourra être demandé dans ${restant} seconde${(restant ?? 0) > 1 ? "s" : ""}.`
          : envoye
            ? "Code renvoyé. Vérifiez aussi les indésirables."
            : ""}
      </p>
    </form>
  );
}
