import * as React from "react";
import { Skeleton } from "@/shared/ui";

/* ──────────────────────────────────────────────────────────────────────────
 * Défaut n° 5 — « Aucun état de chargement sur 59 pages ».
 *
 * Le dossier `src/app` ne contenait aucun `loading.tsx`. Ce fichier est la
 * frontière `loading` du groupe **`(app)`** : les 25 pages privées du compte
 * (commandes, documents, adresses, favoris…), qui sont les plus lourdes du
 * site — elles agrègent commandes, factures, réclamations et notifications
 * avant de rendre la coque.
 *
 * ── Pourquoi ICI, et pas à la racine ─────────────────────────────────────
 * Une première tentative plaçait la frontière dans `src/app/loading.tsx`.
 * Mesuré, elle était **destructrice** : avec elle, `/account` et
 * `/account/orders` renvoyaient **200** au lieu de **307** vers la connexion,
 * et la redirection de fiche produit (`/boutique/…` → URL canonique) ne
 * partait plus non plus. En A/B sur le même serveur :
 *
 *     sans `loading.tsx` racine : 307 → /account/login?suite=%2Faccount
 *     avec `loading.tsx` racine : 200 (59 399 octets, aucune donnée privée)
 *
 * La cause est structurelle : une frontière posée AU-DESSUS du layout qui
 * appelle `requireCustomer()` engage le streaming avant que la garde n'ait
 * pu poser son en-tête `Location`. Le rendu continue, la redirection est
 * rejouée côté client — d'où un 200 opaque.
 *
 * Placée ici, la frontière est **sous** la garde : `requireCustomer()`
 * s'exécute d'abord, dans le layout du groupe, et peut toujours rediriger.
 * Seul le contenu déjà authentifié passe par le squelette.
 *
 * ── Ce que le bloc garantit ──────────────────────────────────────────────
 *   · `role="status"` + `aria-live="polite"` : l'attente est ANNONCÉE, un
 *     lecteur d'écran ne reste pas muet ;
 *   · `aria-busy="true"` sur le conteneur annoncé ;
 *   · les rectangles sont `aria-hidden` (porté par `Skeleton`) : le décor
 *     n'est pas lu ;
 *   · **aucun titre** : le squelette ne doit pas usurper la hiérarchie de la
 *     page qui arrive ;
 *   · le mouvement vient de `.skeleton`, déjà neutralisé par le garde-fou de
 *     mouvement réduit du site.
 * ──────────────────────────────────────────────────────────────────────── */

export default function PortalLoading() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className="w-full px-4 py-8 sm:px-6 lg:px-8"
    >
      <span className="sr-only">Chargement de votre espace…</span>
      <div aria-hidden="true">
        {/* Titre de section, puis la mesure d'attente. */}
        <Skeleton className="h-3 w-24" />
        <Skeleton className="mt-4 h-8 w-2/3 max-w-[26rem]" />
        {/* Deux colonnes : liste à gauche, résumé à droite — le rythme réel
            des pages du compte. */}
        <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="rounded-xs border border-lin-200 bg-white p-4">
            {[0, 1, 2, 3].map((index) => (
              <div key={index} className="flex items-center gap-4 border-b border-lin-100 py-4 last:border-0">
                <Skeleton className="h-10 w-10 shrink-0 rounded-full" />
                <div className="min-w-0 flex-1">
                  <Skeleton className="h-4 w-1/2" />
                  <Skeleton className="mt-2 h-3 w-1/3" />
                </div>
                <Skeleton className="h-4 w-16 shrink-0" />
              </div>
            ))}
          </div>
          <div className="rounded-xs border border-lin-200 bg-white p-4">
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="mt-4 h-3 w-full" />
            <Skeleton className="mt-2 h-3 w-4/5" />
            <Skeleton className="mt-6 h-10 w-full" />
          </div>
        </div>
      </div>
    </div>
  );
}
