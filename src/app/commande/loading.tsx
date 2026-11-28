import * as React from "react";
import { Skeleton } from "@/shared/ui";

/* ──────────────────────────────────────────────────────────────────────────
 * Défaut n° 5 — « Aucun état de chargement sur 59 pages ».
 *
 * Frontière `loading` du tunnel de commande (`/commande`, 3 étapes).
 * `/commande` ne contient aucun `redirect()` serveur (vérifié) : la frontière
 * y est sûre. Voir `src/app/account/(app)/loading.tsx` pour le mécanisme qui
 * interdit de la poser à la racine.
 *
 * ── Ce que le bloc garantit ──────────────────────────────────────────────
 *   · l'attente est annoncée (`role="status"`, `aria-live`, `aria-busy`) ;
 *   · le décor est `aria-hidden` ;
 *   · **aucun titre** ;
 *   · le rythme suit le tunnel : barre d'étapes, formulaire en deux colonnes,
 *     puis le bouton de validation — pour que le client ne perde pas le fil
 *     entre deux étapes.
 * ──────────────────────────────────────────────────────────────────────── */

export default function CheckoutLoading() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className="mx-auto w-full max-w-[1280px] px-[var(--gutter)] py-10 sm:py-14"
    >
      <span className="sr-only">Chargement de la commande…</span>
      <div aria-hidden="true">
        {/* La barre d'étapes : 1 — 2 — 3. */}
        <div className="flex items-center gap-3">
          {[0, 1, 2].map((index) => (
            <React.Fragment key={index}>
              <Skeleton className="h-8 w-8 rounded-full" />
              <Skeleton className="h-3 w-24" />
              {index < 2 ? <Skeleton className="h-px flex-1" /> : null}
            </React.Fragment>
          ))}
        </div>
        <Skeleton className="mt-8 h-8 w-1/2 max-w-[24rem]" />
        <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
          {/* Le formulaire : libellé + champ, répété. */}
          <div className="space-y-4">
            {[0, 1, 2, 3].map((index) => (
              <div key={index}>
                <Skeleton className="h-3 w-28" />
                <Skeleton className="mt-2 h-11 w-full" />
              </div>
            ))}
            <Skeleton className="mt-6 h-12 w-56" />
          </div>
          {/* Le récapitulatif de commande. */}
          <div className="rounded-xs border border-lin-200 bg-white p-4">
            <Skeleton className="h-5 w-1/2" />
            <Skeleton className="mt-5 h-3 w-full" />
            <Skeleton className="mt-3 h-3 w-4/5" />
            <Skeleton className="mt-5 h-3 w-full" />
            <Skeleton className="mt-3 h-3 w-2/3" />
          </div>
        </div>
      </div>
    </div>
  );
}
