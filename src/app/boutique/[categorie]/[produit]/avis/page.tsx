import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { catalogueService } from "@/services/catalogue-service";
import { reviewService, MAX_PAGE_SIZE } from "@/services/review-service";
import { RatingSummary, Stars } from "@/features/catalogue/components/rating-summary";
import { Breadcrumbs } from "@/shared/components/breadcrumbs";
import { cn } from "@/shared/lib/cn";
import { AvisAddToCart } from "@/features/catalogue/components/avis-add-to-cart";

/* ─────────────────────────────────────────────────────────────────────────
 * TOUS LES AVIS D'UNE PIÈCE — PRD-05
 *
 * Page dédiée, pas une fenêtre de dialogue. Trois raisons, dans l'ordre de
 * poids :
 *
 *   1. **L'adressabilité.** Un client qui veut montrer un avis à quelqu'un,
 *      ou y revenir, a besoin d'une URL. Un dialogue n'en a pas. Et le filtre
 *      par note doit survivre à un rechargement — c'est le geste le plus
 *      fréquent de la page (« montrez-moi les 3 étoiles »).
 *   2. **L'accessibilité.** Une liste paginée de vingt avis dans un dialogue
 *      impose une gestion manuelle du piège de focus, du retour au
 *      déclencheur et du défilement. Une page fait tout cela nativement, et
 *      le bouton « retour » du navigateur fonctionne.
 *   3. **Le référencement.** Les avis sont le contenu le plus recherché de la
 *      fiche ; les enfermer dans un dialogue les rend invisibles.
 *
 * Le dialogue reste une bonne réponse sur une application mobile, où la page
 * coûterait une navigation complète. Ici, le site est une vitrine : la page
 * est le bon objet.
 *
 * ── Sécurité ─────────────────────────────────────────────────────────────
 * Tout ce qui vient de l'URL (`page`, `etoiles`, `tri`) est validé et borné
 * avant d'atteindre le service : `page` est plafonné par `totalPages`,
 * `etoiles` doit valoir 1 à 5, `tri` doit appartenir à la liste. Aucune valeur
 * d'URL n'est interpolée dans une requête ni dans du HTML — React échappe le
 * texte des avis, et il n'y a pas de `dangerouslySetInnerHTML`.
 * ───────────────────────────────────────────────────────────────────────── */

type Params = { categorie: string; produit: string };
type Search = { page?: string; etoiles?: string; tri?: string };

const TRIS = [
  { key: "recent", label: "Les plus récents" },
  { key: "useful", label: "Les plus détaillés" },
  { key: "highest", label: "Les mieux notés" },
  { key: "lowest", label: "Les moins bien notés" },
] as const;

const ETOILES = [5, 4, 3, 2, 1] as const;

export async function generateMetadata({
  params,
}: {
  params: Promise<Params>;
}): Promise<Metadata> {
  const { produit } = await params;
  const product = await catalogueService.getProduct(produit);
  if (!product) return { title: "Avis · Maison Annois" };
  return {
    title: `Avis sur ${product.name} · Maison Annois`,
    description: `Les avis vérifiés sur ${product.name}, publiés après une commande retirée ou livrée. Notre maison ne supprime pas les critiques.`,
    alternates: { canonical: `/boutique/${product.categorySlug}/${product.slug}/avis` },
  };
}

/** Un paramètre d'URL n'est jamais cru : on le ramène dans son domaine. */
function entierOu(value: string | undefined, min: number, max: number, defaut: number): number {
  const n = Number.parseInt(value ?? "", 10);
  if (!Number.isFinite(n)) return defaut;
  return Math.min(max, Math.max(min, n));
}

function triOu(value: string | undefined) {
  return TRIS.some((t) => t.key === value) ? (value as (typeof TRIS)[number]["key"]) : "recent";
}

function dateLongue(iso: string) {
  return new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
}

export default async function AvisPage({
  params,
  searchParams,
}: {
  params: Promise<Params>;
  searchParams: Promise<Search>;
}) {
  const { categorie, produit } = await params;
  const query = await searchParams;

  const product = await catalogueService.getProduct(produit);
  if (!product) notFound();
  if (categorie !== product.categorySlug) notFound();

  const etoilesBrut = entierOu(query.etoiles, 0, 5, 0);
  const etoiles = etoilesBrut >= 1 ? (etoilesBrut as 1 | 2 | 3 | 4 | 5) : undefined;
  const tri = triOu(query.tri);
  const page = entierOu(query.page, 1, 999, 1);

  const resultat = await reviewService.getProductReviews(produit, {
    page,
    pageSize: MAX_PAGE_SIZE,
    sort: tri,
    stars: etoiles,
  });
  const { summary, reviews, totalPages, complete } = resultat;

  /* Construction d'URL : on repart des paramètres courants, on remplace un
   * seul d'entre eux. Écrire chaque lien à la main ferait perdre le filtre
   * en changeant de page — le défaut classique de ce genre d'écran. */
  const lien = (over: Partial<Search>) => {
    const p = new URLSearchParams();
    const page2 = over.page ?? (over.etoiles || over.tri ? undefined : query.page);
    const e = over.etoiles !== undefined ? over.etoiles : query.etoiles;
    const t = over.tri !== undefined ? over.tri : query.tri;
    if (e) p.set("etoiles", e);
    if (t && t !== "recent") p.set("tri", t);
    if (page2) p.set("page", page2);
    const q = p.toString();
    return `/boutique/${product.categorySlug}/${product.slug}/avis${q ? `?${q}` : ""}#avis-liste`;
  };

  return (
    <div className="shell py-8 lg:py-12">
      <Breadcrumbs
        items={[
          { label: "Le comptoir", href: "/boutique" },
          { label: product.name, href: `/boutique/${product.categorySlug}/${product.slug}` },
          { label: "Avis" },
        ]}
      />

      <header className="mt-4 border-b border-lin-200 pb-6">
        <p className="overline">Avis vérifiés</p>
        <h1 className="mt-2 font-serif text-h1 leading-tight text-ardoise-900">
          Ce qu&apos;on dit de {product.name}
        </h1>

        {/* ══ LES DEUX OPTIONS, JUSTE SOUS LE TITRE ═════════════════════════
          * Elles étaient rendues APRÈS le résumé des notes. Mesuré sur mobile
          * (390 px) : le titre tombait à 272 px du haut, la barre d'actions à
          * 1 017 px — c'est-à-dire sous la ligne de flottaison, après tout le
          * bloc de notes et de répartition par étoiles. Le client devait donc
          * faire défiler tout l'historique des notes pour trouver comment
          * revenir au produit ou l'acheter.
          *
          * La référence (Walmart, « voir tous les avis ») tient le titre du
          * produit et ses deux options ensemble, en tête : on sait de quoi on
          * lit les avis, et on peut repartir vers la fiche ou vers le panier
          * sans chercher. C'est cette structure qui est reprise ici.
          *
          * La phrase d'introduction et le résumé des notes passent dessous :
          * ils expliquent la page, ils ne la commandent pas. */}
        <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center">
          <Link
            href={`/boutique/${product.categorySlug}/${product.slug}`}
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-pill border border-ardoise-900/25 bg-white px-5 text-small font-semibold text-ardoise-900 transition-colors hover:border-ardoise-900 hover:bg-lin-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700"
          >
            <span aria-hidden="true">←</span>
            Revenir aux détails du produit
          </Link>
          <AvisAddToCart product={product} />
        </div>

        <p className="measure mt-5 text-small leading-relaxed text-ardoise-600">
          Avis publiés uniquement après une commande retirée ou livrée. Nous ne supprimons pas les
          critiques : les notes les plus basses sont aussi visibles que les meilleures.
        </p>
        <div className="mt-6">
          <RatingSummary
            summary={summary}
            productCount={product.ratings.count}
            href={`/boutique/${product.categorySlug}/${product.slug}/avis`}
          />
        </div>
      </header>

      {/* ── Filtres ─────────────────────────────────────────────────────── */}
      <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3 border-b border-lin-200 pb-4">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-caption font-semibold uppercase tracking-[0.1em] text-ardoise-500">Note</span>
          {ETOILES.map((n) => (
            <Link
              key={n}
              href={lien({ etoiles: etoiles === n ? undefined : String(n) })}
              aria-current={etoiles === n ? "true" : undefined}
              className={cn(
                "inline-flex min-h-11 items-center gap-1 rounded-pill border px-2.5 text-caption tabular-nums transition-colors",
                etoiles === n
                  ? "border-ardoise-900 bg-ardoise-900 font-semibold text-lin-50"
                  : "border-lin-400 bg-white text-ardoise-700 hover:border-ardoise-900",
              )}
            >
              {n} <span aria-hidden="true">★</span>
            </Link>
          ))}
          {etoiles && (
            <Link href={lien({ etoiles: "" })} className="text-caption font-semibold text-bordeaux-700 underline underline-offset-2">
              Toutes
            </Link>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-caption font-semibold uppercase tracking-[0.1em] text-ardoise-500">Trier</span>
          {TRIS.map((option) => (
            <Link
              key={option.key}
              href={lien({ tri: option.key })}
              aria-current={tri === option.key ? "true" : undefined}
              className={cn(
                "inline-flex min-h-11 items-center rounded-pill px-2.5 text-caption transition-colors",
                tri === option.key
                  ? "bg-lin-200 font-semibold text-ardoise-900"
                  : "text-ardoise-700 hover:bg-lin-100",
              )}
            >
              {option.label}
            </Link>
          ))}
        </div>
      </div>

      {/* ── Liste ───────────────────────────────────────────────────────── */}
      <section id="avis-liste" className="mt-8 scroll-mt-28" aria-live="polite" aria-label="Liste des avis">
        <p className="text-caption tabular-nums text-ardoise-500">
          {reviews.length === 0
            ? "Aucun avis ne correspond à ce filtre."
            : `${reviews.length} avis affiché${reviews.length > 1 ? "s" : ""}${etoiles ? ` sur ${summary.distribution.stars[etoiles - 1]} à ${etoiles} étoile${etoiles > 1 ? "s" : ""}` : ` sur ${summary.count}`}`}
        </p>

        <ul className="mt-4 grid gap-4 md:grid-cols-2">
          {reviews.map((review) => (
            <li key={review.id}>
              <article className="card-surface flex h-full flex-col p-5 sm:p-6">
                {/* Même règle que la fiche produit : une date ne rétrécit
                  * pas, c'est la rangée qui se replie (confort 150 % à 320 px). */}
                <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                  <Stars average={review.rating} />
                  <time dateTime={review.createdAt} className="shrink-0 text-caption text-ardoise-400">
                    {dateLongue(review.createdAt)}
                  </time>
                </div>
                <h2 className="mt-2.5 text-h4 leading-snug text-ardoise-900">{review.title}</h2>
                <p className="mt-1.5 text-small leading-relaxed text-ardoise-600">{review.body}</p>
                {review.staffReply && (
                  <p className="mt-3 border-l-2 border-laiton-300 pl-3 text-caption leading-relaxed text-ardoise-600">
                    <span className="font-semibold text-ardoise-800">Réponse de la Maison :</span>{" "}
                    {review.staffReply}
                  </p>
                )}
                <footer className="mt-auto flex flex-wrap items-center gap-2 pt-4 text-caption text-ardoise-500">
                  <span className="font-medium text-ardoise-700">{review.author}</span>
                  <span aria-hidden="true" className="text-ardoise-300">·</span>
                  <span>
                    {review.source === "maison"
                      ? "Avis de la Maison"
                      : review.source === "google"
                        ? "Achat vérifié · Google"
                        : "Achat vérifié"}
                  </span>
                </footer>
              </article>
            </li>
          ))}
        </ul>

        {reviews.length === 0 && (
          <div className="mt-4 rounded-md border border-dashed border-lin-400 bg-white/60 px-6 py-10 text-center">
            <p className="text-small text-ardoise-600">
              Aucun commentaire pour cette note.{" "}
              <Link href={lien({ etoiles: "" })} className="font-semibold text-bordeaux-700 underline underline-offset-2">
                Voir tous les avis
              </Link>
            </p>
          </div>
        )}

        {/* ── Pagination ───────────────────────────────────────────────── */}
        {totalPages > 1 && (
          <nav className="mt-8 flex items-center justify-between gap-4 border-t border-lin-200 pt-5" aria-label="Pagination des avis">
            {resultat.page > 1 ? (
              <Link href={lien({ page: String(resultat.page - 1) })} className="link-action min-h-11 text-small font-medium text-ardoise-900">
                <span aria-hidden="true">←</span> Précédents
              </Link>
            ) : (
              <span />
            )}
            <p className="text-caption tabular-nums text-ardoise-500">
              Page {resultat.page} sur {totalPages}
              {complete ? " · tous les avis tiennent sur cette page" : ""}
            </p>
            {resultat.page < totalPages ? (
              <Link href={lien({ page: String(resultat.page + 1) })} className="link-action min-h-11 text-small font-medium text-ardoise-900">
                Suivants <span aria-hidden="true">→</span>
              </Link>
            ) : (
              <span />
            )}
          </nav>
        )}
      </section>

      <p className="mt-10 text-small text-ardoise-600">
        <Link href={`/boutique/${product.categorySlug}/${product.slug}`} className="link-action font-medium text-ardoise-900">
          <span aria-hidden="true">←</span> Revenir à {product.name}
        </Link>
      </p>
    </div>
  );
}
