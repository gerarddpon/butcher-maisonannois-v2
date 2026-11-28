"use client";

import Link from "next/link";
import { env } from "@/core/config/env";
import { Button, buttonClasses } from "@/shared/ui";

/**
 * Frontière d'erreur de segment.
 * Préserve la coque (en-tête, pied de page, panier) et propose reprise,
 * retour catalogue et commande téléphonique sans bruit dans la console.
 */
export default function SegmentError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const tel = env.brand.phone.replace(/\s/g, "");

  return (
    <div role="alert" className="shell py-16 sm:py-24">
      <div className="mx-auto max-w-2xl text-center">
        <p className="overline text-laiton-700">Incident technique</p>
        <h1 className="mt-3 font-serif text-h1 text-ardoise-900">Cette page n&apos;a pas pu s&apos;afficher</h1>
        <p className="mt-4 text-lead text-ardoise-600">
          Le reste du site fonctionne. <strong className="font-semibold text-ardoise-800">Votre panier est conservé</strong>{" "}
          — rien n&apos;a été commandé ni débité.
        </p>

        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Button type="button" onClick={reset} size="md">
            Réessayer
          </Button>
          <Link href="/boutique" className={buttonClasses("secondary", "md")}>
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
