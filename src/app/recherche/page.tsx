import type { Metadata } from "next";
import Link from "next/link";
import { catalogueService } from "@/services/catalogue-service";
import { ProductCard } from "@/shared/components/product-card";
import { Breadcrumbs } from "@/shared/components/breadcrumbs";
import { SectionHeader } from "@/shared/ui";
import { availabilityForProducts } from "@/portal/services/availability";

/* ─────────────────────────────────────────────────────────────────────────
 * RECHERCHE — page de résultats
 *
 * L'audit relève un vrai manque : la recherche existait dans l'en-tête, dans
 * les filtres et dans le pied de page, mais elle n'avait pas d'URL. Un client
 * qui cherchait « côte » voyait une liste qui disparaissait dès qu'il fermait
 * la fenêtre : impossible de partager un résultat, de le mettre en favori, de
 * revenir dessus, ni d'être trouvé par un moteur de recherche.
 *
 * Cette page rend les résultats côté serveur : l'URL `/recherche?q=cote` est
 * partageable, indexable (`robots: noindex` sur les pages de résultats pour
 * ne pas concurrencer les fiches produit), et sans JavaScript on obtient
 * quand même la liste.
 * ───────────────────────────────────────────────────────────────────────── */

type Params = { q?: string };

export async function generateMetadata({ searchParams }: { searchParams: Promise<Params> }): Promise<Metadata> {
  const { q } = await searchParams;
  const term = (q ?? "").trim();
  return {
    title: term ? `Recherche : ${term}` : "Rechercher un produit",
    description: term
      ? `Les pièces de la Maison Annois qui correspondent à « ${term} » : prix au kilo, poids conseillé, disponibilité.`
      : "Cherchez une pièce, une race ou une recette dans le comptoir de la Maison Annois.",
    robots: { index: false, follow: true },
  };
}

export default async function SearchPage({ searchParams }: { searchParams: Promise<Params> }) {
  const { q } = await searchParams;
  const term = (q ?? "").trim();
  const results = term.length >= 2 ? await catalogueService.search(term) : [];

  /* Suggestions quand la recherche ne donne rien : ce sont les deux erreurs
   * de frappe les plus fréquentes au comptoir (« cote » pour « côte »,
   * « saucisse » pour « saucisses »). */
  const fallback = results.length === 0
    ? (await catalogueService.getProducts({ pageSize: 4 })).items
    : [];
  const availabilityBySlug = await availabilityForProducts([...results, ...fallback].map((product) => product.slug));

  return (
    <div className="shell py-10 lg:py-14">
      <Breadcrumbs items={[{ label: "Accueil", href: "/" }, { label: "Recherche" }]} />

      <header className="mt-5 max-w-[46rem]">
        <p className="overline text-bordeaux-700">Le comptoir</p>
        <h1 className="mt-2 font-serif text-h1 leading-tight text-ardoise-900">
          {term ? <>Résultats pour «&nbsp;{term}&nbsp;»</> : "Que cherchez-vous ?"}
        </h1>
        {term && (
          <p className="mt-2 text-small text-ardoise-600" aria-live="polite">
            {results.length === 0
              ? "Aucune pièce ne correspond exactement à cette recherche."
              : `${results.length} pièce${results.length > 1 ? "s" : ""} trouvée${results.length > 1 ? "s" : ""}.`}
          </p>
        )}
      </header>

      {/* Le formulaire reste sur la page : on affine sans repasser par l'en-tête. */}
      <form action="/recherche" method="get" role="search" className="mt-6 flex max-w-[36rem] gap-2">
        <label htmlFor="search-page-input" className="sr-only">
          Rechercher une pièce, une race ou une recette
        </label>
        <input
          id="search-page-input"
          name="q"
          type="search"
          defaultValue={term}
          placeholder="Côte de bœuf, agneau, merguez…"
          className="min-h-12 w-full rounded-md border border-lin-400 bg-white px-4 text-body text-ardoise-900 placeholder:text-ardoise-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700"
        />
        <button
          type="submit"
          className="min-h-12 shrink-0 rounded-pill bg-ardoise-900 px-6 text-small font-semibold text-lin-50 transition-colors hover:bg-ardoise-800"
        >
          Chercher
        </button>
      </form>

      {results.length > 0 && (
        /* Passe 15 : même conteneur de requête que la page rayon — la grille
         * décide de ses colonnes sur la place réelle, pas sur la fenêtre. */
        <div className="product-grid-scope">
        <ul className="card-grid mt-9 grid grid-cols-[minmax(0,1fr)] gap-x-4 gap-y-8 min-[360px]:grid-cols-2 @min-[800px]:grid-cols-3 @min-[1120px]:grid-cols-4 sm:gap-x-6">
          {results.map((product) => (
            <li key={product.slug}>
              <ProductCard product={product} priority={false} availability={availabilityBySlug[product.slug]} />
            </li>
          ))}
        </ul>
        </div>
      )}

      {term && results.length === 0 && (
        <div className="mt-10 grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="zone-block p-6">
            <h2 className="text-h4 text-ardoise-900">Rien trouvé ? Deux choses à essayer</h2>
            <ul className="mt-3 space-y-2.5 text-small leading-relaxed text-ardoise-700">
              <li className="flex gap-2.5">
                <span aria-hidden="true" className="mt-0.5 text-ardoise-400">·</span>
                <span>
                  Le nom de la <strong className="font-semibold">pièce</strong> plutôt que du plat : « épaule » plutôt que
                  « couscous ».
                </span>
              </li>
              <li className="flex gap-2.5">
                <span aria-hidden="true" className="mt-0.5 text-ardoise-400">·</span>
                <span>
                  Ou parcourez le rayon :{" "}
                  <Link href="/boutique" className="link-action font-medium text-ardoise-900 underline underline-offset-4">
                    tout le comptoir
                  </Link>
                  .
                </span>
              </li>
            </ul>
            <p className="mt-4 border-t border-lin-200 pt-3.5 text-small leading-relaxed text-ardoise-600">
              Si la pièce n&apos;est pas sur le site, elle est souvent au comptoir : appelez, nous préparons la découpe.
            </p>
          </div>

          {fallback.length > 0 && (
            <div>
              <SectionHeader overline="À défaut" title="Ce que les clients prennent en ce moment" size="compact" />
              {/* Colonne étroite : le conteneur décide, pas la fenêtre. À
               * 1 280 px de page, ce bloc fait ~430 px et reste à 2 colonnes ;
               * la fenêtre, elle, en proposait 4. */}
              <div className="product-grid-scope">
              <ul className="card-grid mt-4 grid grid-cols-[minmax(0,1fr)] gap-x-4 gap-y-6 min-[360px]:grid-cols-2 @min-[520px]:grid-cols-3">
                {fallback.map((product) => (
                  <li key={product.slug}>
                    <ProductCard product={product} availability={availabilityBySlug[product.slug]} />
                  </li>
                ))}
              </ul>
              </div>
            </div>
          )}
        </div>
      )}

      {!term && (
        <div className="mt-10">
          <SectionHeader overline="Repères" title="Les recherches les plus fréquentes" size="compact" />
          <ul className="mt-4 flex flex-wrap gap-2">
            {["Côte de bœuf", "Agneau", "Merguez", "Volaille", "Rôti", "Charcuterie"].map((suggestion) => (
              <li key={suggestion}>
                <Link
                  href={`/recherche?q=${encodeURIComponent(suggestion)}`}
                  className="inline-flex min-h-11 items-center rounded-pill border border-lin-400 bg-white px-4 text-small font-medium text-ardoise-800 transition-colors hover:border-ardoise-900"
                >
                  {suggestion}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
