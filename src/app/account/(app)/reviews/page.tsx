import type { Metadata } from "next";
import { requireCustomer } from "@/portal/auth/guard";
import { submitReviewAction } from "@/portal/actions/reviews";
import { COLLECTION_METHOD, RATING_LABELS, publishedViewsFor, reviewableItems, reviewsFor, summaryFor } from "@/portal/services/reviews";
import { Block, Callout, LegalNote, PortalLink, PortalPage, StatusPill, shortDate } from "@/portal/ui/kit";
import { ProductRow, Stars } from "@/portal/ui/pieces";
import { ReviewComposer } from "./review-composer";
import { REVIEW_POINTS } from "@/portal/services/reviews-tags";
import { Feedback } from "@/portal/ui/feedback";
import { Button } from "@/shared/ui/button";
import { FieldShell, Input, Textarea } from "@/shared/ui/field";

export const metadata: Metadata = { title: "Mes avis" };
export const dynamic = "force-dynamic";

const STATUS_LABEL = { pending: "En relecture", published: "Publié", rejected: "Non publié" } as const;
const STATUS_TONE = { pending: "info", published: "success", rejected: "slate" } as const;

export default async function ReviewsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams;
  const customer = await requireCustomer("/account/reviews");

  const reviewable = (await reviewableItems(customer.id, customer.email)).filter((item) => !item.alreadyReviewed);
  const mine = reviewsFor(customer.id);
  /* La liste publiée vient du service enrichi : photo du produit et date de
   * remise, comme la référence 6.2. `mine` reste la liste brute du magasin
   * pour le bloc « vos avis déposés », qui doit montrer aussi les attentes. */
  const published = await publishedViewsFor(customer.id, customer.email);
  const summaries = new Map(published.map((review) => [review.slug, summaryFor(review.slug)]));
  const preselected = params.produit;

  const average = published.length > 0 ? published.reduce((sum, review) => sum + review.rating, 0) / published.length : 0;

  return (
    <PortalPage
      title="Mes avis"
      lead={
        <>
          Un avis vérifié donne droit à {REVIEW_POINTS} points uniquement s&apos;il est publié après relecture humaine, quel que soit le nombre
          d&apos;étoiles. Un avis en attente ou non publié n&apos;est pas crédité. Vous ne pouvez noter qu&apos;un produit réellement remis ou livré.
        </>
      }
    >
      {/* ── La bande de tête, comme la référence ───────────────────────────
       * Trois chiffres d'un coup, sur une seule ligne : ce qui reste à
       * évaluer, ce qui est publié, la moyenne donnée. La référence les
       * écrit en phrase ; je les garde en phrase également, mais dans un
       * encart qui les sépare du reste — ce sont des compteurs, pas du
       * propos. */}
      <div className="portal-zone-key flex flex-wrap items-center gap-x-6 gap-y-1 px-4 py-3 text-small text-ardoise-800">
        <span>
          <strong className="font-semibold text-ardoise-900">{reviewable.length}</strong> article
          {reviewable.length > 1 ? "s" : ""} à évaluer
        </span>
        <span>
          <strong className="font-semibold text-ardoise-900">{published.length}</strong> avis publié{published.length > 1 ? "s" : ""}
        </span>
        {published.length > 0 ? (
          <span className="flex items-center gap-1.5">
            Note moyenne donnée :{" "}
            <strong className="font-semibold text-ardoise-900">{average.toFixed(1).replace(".", ",")}/5</strong>
            <Stars value={Math.round(average)} size={14} />
          </span>
        ) : null}
      </div>

      {/* Les deux codes, pas seulement l'erreur : « avis-enregistre »,
        * « avis-modifie » et « avis-supprime » sont des accusés de réception,
        * et une action sans retour visible laisse croire qu'elle a échoué. */}
      <Feedback erreur={params.erreur} ok={params.ok} />

      <ReviewComposer
        items={reviewable}
        preselected={preselected}
        published={published}
        firstName={customer.firstName}
        lastName={customer.lastName}
      />

      <Block title="Vos avis déposés" description="Chaque dépôt reste visible ici avec son statut. Une publication donne droit aux points annoncés; un refus est motivé.">
        {mine.length === 0 ? (
          <p className="text-small leading-relaxed text-ardoise-700">Aucun avis déposé pour l'instant.</p>
        ) : (
          <ul className="divide-y divide-lin-200">
            {mine.map((review) => {
              const summary = summaries.get(review.slug);
              const item = reviewable.find((r) => r.slug === review.slug);
              return (
                <li key={review.id} className="py-4 first:pt-0 last:pb-0">
                  <ProductRow
                    image={item?.image ?? null}
                    title={review.productName}
                    reference={
                      <>
                        {review.orderRef} · déposé le {shortDate(review.submittedAt)}
                      </>
                    }
                    note={
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <Stars value={review.rating} size={16} />
                        {review.title ? <strong className="text-small font-semibold text-ardoise-900">« {review.title} »</strong> : null}
                      </div>
                    }
                    aside={<StatusPill label={STATUS_LABEL[review.status]} tone={STATUS_TONE[review.status]} />}
                  />
                  <p className="mt-2 pl-0 text-small leading-relaxed text-ardoise-700 sm:pl-[80px]">{review.body}</p>
                  {review.rejectionReason ? (
                    <p className="mt-1 text-small text-ardoise-700 sm:pl-[80px]">Motif du refus : {review.rejectionReason}</p>
                  ) : null}
                  <p className="mt-1 text-small text-ardoise-600 sm:pl-[80px]">
                    {review.verifiedPurchase ? "Achat vérifié" : "Achat non vérifié"}
                    {review.status === "published" && summary ? (
                      <>
                        {" · "}Moyenne du produit : {summary.average.toFixed(1).replace(".", ",")}/5 sur {summary.count} avis ·{" "}
                        <PortalLink href={`/boutique/${review.slug}`} variant="quiet">
                          Voir la fiche
                        </PortalLink>
                      </>
                    ) : null}
                  </p>
                </li>
              );
            })}
          </ul>
        )}
      </Block>

      <Callout tone="info" title="Comment nous recueillons les avis">
        <p>{COLLECTION_METHOD}</p>
      </Callout>

      <Block title="Ce qui encadre les avis" description="Achat vérifié, récompense uniforme et relecture motivée.">
        <ul className="space-y-2.5 text-small leading-relaxed text-ardoise-700">
          <li>
            · <strong className="font-semibold text-ardoise-900">Un achat réellement remis.</strong> Le service refuse une ligne qui
            n'appartient pas à une commande remise du client connecté. Un formulaire posté à la main ne passe pas.
          </li>
          <li>
            · <strong className="font-semibold text-ardoise-900">Une récompense transparente.</strong> Chaque avis vérifié publié donne
            {" "}{REVIEW_POINTS} points, quel que soit son nombre d&apos;étoiles. Aucun point n&apos;est crédité avant publication, et un avis
            non publié n&apos;est pas récompensé.
          </li>
          <li>
            · <strong className="font-semibold text-ardoise-900">Pas de tri selon la note.</strong> La relecture humaine ne peut écarter
            un avis que pour un motif légal (donnée personnelle, propos illicite, hors sujet), jamais parce qu&apos;il est négatif; le motif
            d&apos;un refus est communiqué.
          </li>
        </ul>
        <div className="mt-3">
          <LegalNote spec="F-21" reference="art. L. 111-7-2 C. conso. (avis en ligne)">
            Les avis publiés sont datés, rattachés à un achat vérifié et accompagnés de la méthode de collecte. La méthode indique aussi
            quand les points sont attribués; les modalités de contrôle sont publiées ici, en clair.
          </LegalNote>
        </div>
      </Block>
    </PortalPage>
  );
}
