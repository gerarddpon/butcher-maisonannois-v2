import * as React from "react";
import { Skeleton } from "@/shared/ui";

/* ──────────────────────────────────────────────────────────────────────────
 * Défaut n° 5 — « Aucun état de chargement sur 59 pages ».
 *
 * Frontière `loading` du panier. C'est la page que le client regarde le plus
 * attentivement : il vient d'ajouter une pièce et attend de voir le total.
 * Sans rien à l'écran, il clique une seconde fois — d'où les doubles ajouts
 * qu'aucun test ne voit.
 *
 * ── Pourquoi cette route, et pourquoi pas la racine ──────────────────────
 * `/panier` et `/commande` ne contiennent **aucun `redirect()` serveur**
 * (vérifié) : on peut donc y installer une frontière sans couper une
 * redirection. Une frontière racine, elle, a été mesurée comme destructrice
 * (elle transformait les 307 du compte et des fiches produit en 200) et a été
 * écartée : voir `src/app/account/(app)/loading.tsx`, qui explique le
 * mécanisme et porte la frontière des pages privées.
 *
 * ── Ce que le bloc garantit ──────────────────────────────────────────────
 *   · l'attente est annoncée (`role="status"`, `aria-live="polite"`,
 *     `aria-busy`), jamais silencieuse ;
 *   · le décor est `aria-hidden` ;
 *   · **aucun titre** : le squelette n'usurpe pas la hiérarchie de la page ;
 *   · le rythme reproduit le panier réel — une ligne par article, puis le
 *     récapitulatif — pour que le contenu ne « saute » pas à l'arrivée.
 * ──────────────────────────────────────────────────────────────────────── */

export default function CartLoading() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className="mx-auto w-full max-w-[1280px] px-[var(--gutter)] py-10 sm:py-14"
    >
      <span className="sr-only">Chargement du panier…</span>
      <div aria-hidden="true">
        <Skeleton className="h-3 w-20" />
        <Skeleton className="mt-4 h-9 w-1/2 max-w-[22rem]" />
        <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
          {/* Les lignes d'articles. */}
          <div className="rounded-xs border border-lin-200 bg-white p-4">
            {[0, 1, 2].map((index) => (
              <div key={index} className="flex gap-4 border-b border-lin-100 py-4 first:pt-0 last:border-0 last:pb-0">
                <Skeleton className="h-20 w-20 shrink-0" />
                <div className="min-w-0 flex-1">
                  <Skeleton className="h-4 w-3/5" />
                  <Skeleton className="mt-2 h-3 w-2/5" />
                  <Skeleton className="mt-4 h-8 w-28" />
                </div>
                <Skeleton className="h-4 w-16 shrink-0" />
              </div>
            ))}
          </div>
          {/* Le récapitulatif : sous-total, livraison, total, bouton. */}
          <div className="rounded-xs border border-lin-200 bg-white p-4">
            <Skeleton className="h-5 w-1/2" />
            <Skeleton className="mt-5 h-3 w-full" />
            <Skeleton className="mt-3 h-3 w-4/5" />
            <Skeleton className="mt-5 h-4 w-full" />
            <Skeleton className="mt-6 h-11 w-full" />
            <Skeleton className="mt-3 h-3 w-3/4" />
          </div>
        </div>
      </div>
    </div>
  );
}
