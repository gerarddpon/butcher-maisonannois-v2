"use client";

import * as React from "react";
import { AccountAwareLink } from "@/shared/components/account-aware-link";
import type { PageContent } from "@/services/content-service";
import type { Review } from "@/core/domain/orders";
import { formatShortDate } from "@/core/utils/format";
import { cn } from "@/shared/lib/cn";
import { Rating } from "@/shared/ui";

interface ReviewsPageProps {
  reviews: Review[];
  page: PageContent;
}

/* Avis clients : note globale + répartition cliquable, puis liste vérifiée.
 *  Refonte : le panneau de synthèse n'est plus une carte mais un bloc de
 *  chiffres posé sur le lin ; chaque avis est un filet, pas une boîte — la
 *  lecture d'une longue liste reste fluide. */
export function ReviewsPage({ reviews, page }: ReviewsPageProps) {
  const [filter, setFilter] = React.useState<number | null>(null);

  const all = reviews;
  const average = all.length ? all.reduce((sum, review) => sum + review.rating, 0) / all.length : 0;
  const visible = filter ? all.filter((review) => Math.round(review.rating) === filter) : all;
  const distribution = [5, 4, 3, 2, 1].map((stars) => ({
    stars,
    count: all.filter((review) => Math.round(review.rating) === stars).length,
  }));

  return (
    <div className="shell-wide py-10 lg:py-14">
      <header className="max-w-2xl">
        <p className="overline text-bordeaux-700">{page.overline}</p>
        <h1 className="mt-2 font-serif text-h1 leading-tight text-ardoise-900">{page.title}</h1>
        <p className="measure mt-3 text-lead leading-relaxed text-ardoise-600">{page.intro}</p>
      </header>

      <div className="mt-10 grid gap-10 lg:grid-cols-[17rem_minmax(0,1fr)] lg:gap-14 lg:items-start">
        {/* Synthèse */}
        <div className="zone-block p-6 lg:sticky lg:top-28">
          <div className="flex items-baseline gap-2">
            <p className="font-serif text-[2.75rem] leading-none tabular-nums text-ardoise-900">
              {average.toFixed(1).replace(".", ",")}
            </p>
            <p className="text-small text-ardoise-500">/ 5</p>
          </div>
          <Rating average={average} count={all.length} className="mt-2.5" />

          <ul className="mt-6 space-y-1">
            {distribution.map(({ stars, count }) => {
              const share = all.length ? Math.round((count / all.length) * 100) : 0;
              const active = filter === stars;
              return (
                <li key={stars}>
                  <button
                    type="button"
                    onClick={() => setFilter(active ? null : stars)}
                    aria-pressed={active}
                    className={cn(
                      "flex w-full items-center gap-2.5 rounded-xs px-2 py-1.5 text-left transition-colors",
                      active ? "bg-white shadow-[var(--shadow-card)]" : "hover:bg-white/60",
                    )}
                  >
                    {/* Nom accessible construit sur le contenu : les mots
                      * (« étoiles », « avis ») sont en texte invisible. Avant,
                      * un `aria-label` disait « 5 étoiles — 5 avis » quand
                      * l'écran affiche « 5 ★ 5 » : le symbole et le tiret
                      * suffisaient à faire échouer le critère 2.5.3 sur les
                      * cinq filtres. */}
                    <span className="w-9 shrink-0 text-caption tabular-nums text-ardoise-600">
                      {stars} <span aria-hidden="true">★</span>
                      <span className="sr-only"> étoile{stars > 1 ? "s" : ""}</span>
                    </span>
                    <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-lin-200">
                      <span
                        className={cn("block h-full rounded-full transition-colors", active ? "bg-ardoise-900" : "bg-laiton-500")}
                        style={{ width: `${share}%` }}
                      />
                    </span>
                    <span className="w-7 shrink-0 text-right text-caption tabular-nums text-ardoise-500">
                      {count}
                      <span className="sr-only"> avis</span>
                    </span>
                    {active && <span className="sr-only"> (filtre actif)</span>}
                  </button>
                </li>
              );
            })}
          </ul>

          {filter && (
            <button
              type="button"
              onClick={() => setFilter(null)}
              className="mt-3 inline-flex min-h-11 items-center text-caption font-semibold text-bordeaux-700 underline underline-offset-2"
            >
              Retirer le filtre
            </button>
          )}
          {/* CNT-02 : la page DÉMONTRE déjà la règle (collecte après retrait,
           * non modifiables, date de mise à jour). Ce qu'elle ne disait pas,
           * c'est ce qui distingue un « achat vérifié » d'un avis libre — la
           * marque est posée sur chaque avis concerné, la définition manquait.
           * La précision est ajoutée ici, une fois, plutôt que répétée. */}
          <p className="mt-5 border-t border-lin-200 pt-3 text-caption leading-relaxed text-ardoise-500">
            Avis collectés après retrait ou livraison, non modifiables. La mention « achat vérifié » signale un avis
            rattaché à une commande payée et remise par la Maison. Mis à jour le {formatShortDate(page.updatedAt)}.
          </p>
          {/* La page parle d'avis vérifiés ; elle ne disait pas comment en
            * déposer un. Le lien suit la règle de session du reste du site. */}
          <AccountAwareLink
            guestHref="/account/login?suite=/avis"
            memberHref="/account/reviews"
            guestLabel="Donner mon avis"
            memberLabel="Donner mon avis"
            className="mt-4 inline-flex min-h-11 items-center gap-1.5 rounded-md border border-ardoise-900 px-4 text-small font-semibold text-ardoise-900 transition-colors hover:bg-ardoise-900 hover:text-lin-50"
          />
        </div>

        {/* Liste */}
        <div>
          <div className="flex items-center justify-between gap-4 border-b border-lin-200 pb-3">
            <p aria-live="polite" className="text-caption tabular-nums text-ardoise-500">
              {visible.length} avis{filter ? ` · ${filter} étoile${filter > 1 ? "s" : ""}` : ""}
            </p>
            <p className="text-caption text-ardoise-400">Les plus récents d'abord</p>
          </div>

          {visible.length === 0 && (
            <div className="mt-10 zone-block px-6 py-10 text-center">
              <p className="text-h3 text-ardoise-900">Aucun avis pour ce filtre</p>
              <p className="measure-tight mx-auto mt-2 text-small text-ardoise-600">
                Essayez une autre note : les avis sont publiés sans sélection.
              </p>
            </div>
          )}

          <ul>
            {visible.map((review) => (
              <li key={review.id} className="border-b border-lin-200 py-6 first:pt-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-h4 leading-snug text-ardoise-900">{review.title}</p>
                    <p className="mt-1 text-caption text-ardoise-500">
                      {review.author}
                      <span className="px-1.5 text-ardoise-300" aria-hidden="true">·</span>
                      {formatShortDate(review.createdAt)}
                      <span className="px-1.5 text-ardoise-300" aria-hidden="true">·</span>
                      {review.productName}
                      {review.verified && (
                        <>
                          <span className="px-1.5 text-ardoise-300" aria-hidden="true">·</span>
                          <span className="text-sauge-700">Achat vérifié</span>
                        </>
                      )}
                    </p>
                  </div>
                  <Rating average={review.rating} count={0} compact />
                </div>
                <p className="measure mt-3 text-small leading-relaxed text-ardoise-700">{review.body}</p>
                {review.staffReply && (
                  <p className="measure mt-3 border-l-2 border-laiton-400 pl-3 text-caption leading-relaxed text-ardoise-600">
                    <span className="font-semibold text-ardoise-800">Réponse de la Maison — </span>
                    {review.staffReply}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </div>
      </div>

      {page.sections[0] && (
        <section className="mt-14 border-t border-lin-200 pt-8">
          <p className="text-small font-semibold tracking-[0.02em] text-ardoise-400">Méthode</p>
          <h2 className="mt-2 text-h3 text-ardoise-900">{page.sections[0].title}</h2>
          <p className="measure mt-2.5 text-small leading-relaxed text-ardoise-600">{page.sections[0].paragraphs[0]}</p>
        </section>
      )}
    </div>
  );
}
