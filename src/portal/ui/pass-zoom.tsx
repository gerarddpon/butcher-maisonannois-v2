"use client";

import * as React from "react";

/**
 * Écart F2 — « Agrandir le code », le laissez-passer en plein écran.
 *
 * ── Pourquoi un composant client, et pourquoi SI PEU de client ───────────
 * Le bouton doit ouvrir un dialogue : cela demande un gestionnaire d'événement,
 * donc un composant client. Mais le tableau de bord est un composant SERVEUR,
 * et une seule ligne de JavaScript y suffirait à faire échouer le rendu
 * (« Event handlers cannot be passed to Client Component props ») — vu à
 * l'écran, page d'incident technique comprise.
 *
 * La frontière est donc posée au bon endroit : le QR, le code et la commande
 * restent rendus par le serveur et passés en PROPS sérialisables (deux
 * chaînes). Le client ne connaît que `src`, `code`, `reference` et `alt` — il
 * ne calcule rien, il n'interroge rien.
 *
 * ── Pourquoi `<dialog>` natif ────────────────────────────────────────────
 * Il apporte gratuitement ce qu'un div modal devrait refaire à la main :
 * capture du focus, fermeture par Échap, fond inerte pour les lecteurs
 * d'écran, empilement au-dessus de tout. Le projet tient à ses formulaires
 * sans JavaScript ; un dialogue natif suit la même ligne et reste utilisable
 * sans script — le bouton devient simplement inerte, il ne casse rien.
 *
 * ── Le QR doit être LISIBLE à un mètre ───────────────────────────────────
 * C'est l'usage réel : le client pose son téléphone sur le comptoir. 168 px
 * dans la carte ne se scannent pas à cette distance ; 352 px (22 rem) se
 * scannent, avec le code de secours en gros caractères pour le cas où la
 * lumière ou la vitre du comptoir gêne l'objectif.
 */
export function PassZoom({
  src,
  code,
  reference,
  alt,
}: {
  src: string;
  code: string;
  reference: string;
  alt: string;
}) {
  const dialogRef = React.useRef<HTMLDialogElement>(null);

  return (
    <>
      <button
        type="button"
        onClick={() => dialogRef.current?.showModal()}
        className="mt-auto inline-flex min-h-11 w-full items-center justify-center rounded-pill border border-ardoise-900/25 bg-white px-3 text-small font-semibold text-ardoise-900 transition-colors hover:border-ardoise-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700"
      >
        Agrandir le code
      </button>

      <dialog
        ref={dialogRef}
        aria-label={`Laissez-passer agrandi de la commande ${reference}`}
        className="m-auto w-[min(92vw,26rem)] rounded-lg border border-lin-300 bg-white p-5 text-center backdrop:bg-ardoise-900/60"
        /* Clic sur le fond, hors du contenu : on ferme. Sur le contenu, on ne
         * ferme pas — c'est le geste involontaire le plus courant. */
        onClick={(event) => {
          if (event.target === event.currentTarget) event.currentTarget.close();
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- même image
          * que la carte, agrandie : aucune optimisation à attendre. */}
        <img src={src} alt={alt} width={720} height={720} className="mx-auto w-full max-w-[22rem]" />
        <p className="mt-3 text-h3 font-semibold tracking-[0.06em] tabular-nums text-ardoise-900">{code}</p>
        <p className="mt-1 text-small text-ardoise-600">Commande {reference}</p>
        <form method="dialog" className="mt-4">
          <button
            type="submit"
            className="inline-flex min-h-11 w-full items-center justify-center rounded-pill bg-ardoise-900 px-4 text-small font-semibold text-lin-50 transition-colors hover:bg-ardoise-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700"
          >
            Fermer
          </button>
        </form>
      </dialog>
    </>
  );
}
