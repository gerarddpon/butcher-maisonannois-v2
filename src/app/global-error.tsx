"use client";

import Link from "next/link";
import { env } from "@/core/config/env";

/**
 * Frontière d'erreur racine (Next.js App Router).
 * Prend le relais uniquement si le layout racine échoue ; utilise des styles
 * autonomes afin de rester lisible même sans feuille CSS chargée.
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const tel = env.brand.phone.replace(/\s/g, "");

  return (
    <html lang="fr">
      <body className="min-h-dvh bg-lin-50 text-ardoise-900 antialiased">
        <main className="shell flex min-h-dvh flex-col items-center justify-center py-16 text-center">
          <p className="overline text-laiton-700">Incident technique</p>
          <h1 className="mt-3 font-serif text-h1 text-ardoise-900">La boutique rencontre un ralentissement</h1>
          <p className="measure mt-4 text-lead text-ardoise-600">
            Votre panier enregistré sur cet appareil reste intact et aucun règlement n&apos;a été déclenché.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={reset}
              className="inline-flex min-h-12 items-center rounded-pill bg-bordeaux-700 px-6 text-small font-semibold text-lin-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700"
            >
              Recharger la page
            </button>
            <Link
              href="/boutique"
              className="inline-flex min-h-12 items-center rounded-pill border border-lin-400 bg-white px-6 text-small font-semibold text-ardoise-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700"
            >
              Aller au comptoir
            </Link>
          </div>
          <p className="mt-8 text-small text-ardoise-600">
            Besoin d&apos;aide ? Appelez-nous au{" "}
            <a href={`tel:${tel}`} className="font-semibold text-bordeaux-700 underline underline-offset-2">
              {env.brand.phone}
            </a>
            .
          </p>
          {error.digest ? (
            <p className="mt-4 text-caption tabular-nums text-ardoise-400">Référence : {error.digest}</p>
          ) : null}
        </main>
      </body>
    </html>
  );
}
