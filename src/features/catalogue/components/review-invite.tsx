"use client";

import { AccountAwareLink } from "@/shared/components/account-aware-link";

/**
 * « Donner mon avis » n'existait que dans l'espace client, et rien sur la fiche
 * produit ne le disait. Le lien suit la règle de session commune
 * (`AccountAwareLink`) : l'espace client pour un membre, la connexion avec
 * retour pour un visiteur.
 *
 * Aucune promesse en l'air : l'avis n'est publié qu'après une commande retirée
 * ou livrée, et le dire ici évite la déception au moment de l'envoi.
 */
export function ReviewInvite({ productSlug }: { productSlug: string }) {
  return (
    <div className="mt-8 rounded-lg border border-lin-300 bg-white p-5 sm:p-6">
      <p className="text-h4 text-ardoise-900">Vous avez commandé cette pièce ?</p>
      <p className="measure mt-1.5 text-small leading-relaxed text-ardoise-600">
        Les avis sont publiés après un retrait ou une livraison : c'est ce qui rend le « achat vérifié » vrai. Vous pouvez
        revenir sur votre avis, et nous répondons aux critiques comme aux compliments.
      </p>
      <AccountAwareLink
        memberHref={`/account/reviews?produit=${encodeURIComponent(productSlug)}`}
        guestLabel="Me connecter pour donner mon avis"
        memberLabel="Donner mon avis"
        className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-md border border-ardoise-900 px-4 text-small font-semibold text-ardoise-900 transition-colors hover:bg-ardoise-900 hover:text-lin-50"
      >
        <span aria-hidden="true">→</span>
      </AccountAwareLink>
    </div>
  );
}
