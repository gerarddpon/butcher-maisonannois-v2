"use client";

import * as React from "react";
import Link from "next/link";
import { env } from "@/core/config/env";

/* ──────────────────────────────────────────────────────────────────────────
 * Défaut n° 21 — « Un seul `error.tsx` pour 59 routes ».
 *
 * La frontière existante est celle du **layout racine** : elle fonctionne,
 * mais elle remplace toute la page — coque comprise — et son bouton
 * « Réessayer » relance un rendu complet. Next recommande une frontière par
 * SEGMENT : le site garde son en-tête, son pied de page et son panier, et
 * seule la zone en défaut est rejouée.
 *
 * Ce fichier est la frontière des segments enfants du layout racine. Il ne
 * remplace pas `src/app/error.tsx` : celui-ci couvre le cas où c'est le
 * layout lui-même qui échoue, celui-ci le cas courant où c'est une page.
 *
 * ── Ce qu'un écran d'erreur doit dire, dans cet ordre ─────────────────────
 *  1. ce qui s'est passé, en une phrase, sans jargon ;
 *  2. ce qui est CONSERVÉ (le panier, la commande) — c'est la première
 *     question du client ;
 *  3. quoi faire : réessayer, revenir, ou téléphoner (et à quel numéro) ;
 *  4. la référence technique, discrète, pour le support.
 *
 * Le numéro vient de `env.brand.phone` : la consigne de la maison interdit
 * d'écrire une valeur commerciale en dur dans un composant, et le document
 * d'audit reprochait justement au message existant d'avoir un numéro figé.
 * `error.digest` est l'empreinte que Next corrèle avec les journaux serveur :
 * c'est la seule information qui rend le signalement exploitable.
 * ──────────────────────────────────────────────────────────────────────── */

export default function SegmentError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  React.useEffect(() => {
    /* En production : remontée vers la supervision avec l'empreinte. */
    console.error("Erreur de segment", error.digest ?? error.message);
  }, [error]);

  const tel = env.brand.phone.replace(/\s/g, "");

  return (
    <div role="alert" className="mx-auto w-full max-w-[1280px] px-[var(--gutter)] py-16 sm:py-24">
      <div className="mx-auto max-w-2xl text-center">
        <p className="overline text-laiton-700">Incident technique</p>
        <h1 className="mt-3 font-serif text-h1 text-ardoise-900">Cette page n'a pas pu s'afficher</h1>
        <p className="mt-4 text-lead text-ardoise-600">
          Le reste du site fonctionne. <strong className="font-semibold text-ardoise-800">Votre panier est conservé</strong> — rien
          n'a été commandé ni débité.
        </p>

        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={reset}
            className="inline-flex h-12 items-center rounded-xs bg-bordeaux-700 px-5 text-small font-semibold text-lin-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700"
          >
            Réessayer
          </button>
          <Link
            href="/boutique"
            className="inline-flex h-12 items-center rounded-xs border border-lin-400 bg-white px-5 text-small font-semibold text-ardoise-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700"
          >
            Retour à la boutique
          </Link>
        </div>

        <p className="mt-8 text-small text-ardoise-600">
          Si le problème persiste, appelez-nous au{" "}
          <a href={`tel:${tel}`} className="font-semibold text-bordeaux-700 underline underline-offset-2">
            {env.brand.phone}
          </a>{" "}
          — nous prenons la commande au téléphone.
        </p>

        {error.digest ? (
          <p className="mt-6 text-caption tabular-nums text-ardoise-400">Référence technique : {error.digest}</p>
        ) : null}
      </div>
    </div>
  );
}
