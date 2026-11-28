import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { requireCustomer } from "@/portal/auth/guard";
import { removeFavouriteAction } from "@/portal/actions/favourites";
import { AVAILABILITY_LABEL } from "@/core/domain/availability";
import { ownerOf, viewsFor } from "@/portal/services/favourite";
import { frequentPurchaseSlugsForCustomer } from "@/portal/services/orders";
import { Block, Callout, LegalNote, PortalLink, PortalPage, StatusPill } from "@/portal/ui/kit";
import { Feedback } from "@/portal/ui/feedback";
import { BasketBridge } from "@/portal/ui/basket-bridge";
import { FavouritesImporter } from "@/portal/ui/favourites-importer";
import { Button } from "@/shared/ui/button";

export const metadata: Metadata = { title: "Favoris" };
export const dynamic = "force-dynamic";

const STATE_TONE = { in_stock: "success", low: "warning", out: "slate", unknown: "outline" } as const;
const FAVOURITE_CATEGORY_LABEL: Record<string, string> = {
  boeuf: "Viandes maturées",
  volailles: "Volailles",
  canard: "Charcuterie",
};
const REFERENCE_CATEGORY_ORDER = ["boeuf", "volailles", "canard"];
const FILTER_LINK_BASE =
  "inline-flex min-h-11 items-center justify-center rounded-pill border px-4 text-small font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700";
const FILTER_LINK_ACTIVE = "border-bordeaux-900 bg-bordeaux-900 text-white shadow-[var(--shadow-card)]";
const FILTER_LINK_INACTIVE = "border-lin-400 bg-white text-ardoise-800 hover:border-ardoise-900 hover:bg-lin-100";

export default async function PortalFavouritesPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams;
  const customer = await requireCustomer("/account/favourites");
  const favourites = await viewsFor(ownerOf.customer(customer.id));
  const categories = [...new Map(
    favourites.map((favourite) => [
      favourite.categorySlug,
      {
        slug: favourite.categorySlug,
        label: FAVOURITE_CATEGORY_LABEL[favourite.categorySlug] ?? favourite.categoryLabel,
      },
    ] as const),
  ).values()].sort((a, b) => {
    const aOrder = REFERENCE_CATEGORY_ORDER.indexOf(a.slug);
    const bOrder = REFERENCE_CATEGORY_ORDER.indexOf(b.slug);
    if (aOrder !== -1 || bOrder !== -1) {
      if (aOrder === -1) return 1;
      if (bOrder === -1) return -1;
      return aOrder - bOrder;
    }
    return a.label.localeCompare(b.label, "fr");
  });
  const isFrequentSelected = params.frequents === "1";
  const frequentSlugs = isFrequentSelected
    ? await frequentPurchaseSlugsForCustomer(customer.email)
    : new Set<string>();
  const requestedCategory = typeof params.categorie === "string" ? params.categorie : null;
  const selectedCategory = isFrequentSelected
    ? null
    : categories.find((category) => category.slug === requestedCategory) ?? null;
  const displayedFavourites = isFrequentSelected
    ? favourites.filter((favourite) => frequentSlugs.has(favourite.slug))
    : selectedCategory
      ? favourites.filter((favourite) => favourite.categorySlug === selectedCategory.slug)
      : favourites;
  const displayedTitle = isFrequentSelected
    ? `${displayedFavourites.length} produit${displayedFavourites.length > 1 ? "s" : ""} acheté${displayedFavourites.length > 1 ? "s" : ""} fréquemment`
    : `${displayedFavourites.length} produit${displayedFavourites.length > 1 ? "s" : ""} mis de côté`;
  const displayedDescription = isFrequentSelected
    ? "Un achat fréquent correspond à un produit présent dans au moins deux commandes terminées distinctes de votre compte."
    : "Un favori n'est pas une réservation : il ne bloque ni le stock, ni le prix.";

  return (
    <PortalPage
      title="Vos favoris"
      lead={
        <>
          Les favoris se créent d'un cœur, dans la boutique, et vous suivent d'un appareil à l'autre. Le prix est relu au
          catalogue ; la disponibilité est indicative, par boutique. Si sa donnée manque, elle apparaît comme non vérifiée,
          jamais comme épuisée.
        </>
      }
    >
      <div className="space-y-6">
        <Feedback erreur={params.erreur} ok={params.ok} />

        {favourites.length > 0 ? (
          <nav
            aria-label="Filtrer les favoris par catégorie ou fréquence d'achat"
            data-favourite-filters
            className="flex flex-wrap gap-2"
          >
            <Link
              href="/account/favourites"
              aria-current={selectedCategory || isFrequentSelected ? undefined : "page"}
              data-favourite-filter="all"
              className={`${FILTER_LINK_BASE} ${selectedCategory || isFrequentSelected ? FILTER_LINK_INACTIVE : FILTER_LINK_ACTIVE}`}
            >
              Tous
            </Link>
            {categories.map((category) => {
              const active = selectedCategory?.slug === category.slug;
              return (
                <Link
                  key={category.slug}
                  href={`/account/favourites?categorie=${encodeURIComponent(category.slug)}`}
                  aria-current={active ? "page" : undefined}
                  data-favourite-filter={category.slug}
                  className={`${FILTER_LINK_BASE} ${active ? FILTER_LINK_ACTIVE : FILTER_LINK_INACTIVE}`}
                >
                  {category.label}
                </Link>
              );
            })}
            <Link
              href="/account/favourites?frequents=1"
              aria-current={isFrequentSelected ? "page" : undefined}
              data-favourite-filter="frequent"
              className={`${FILTER_LINK_BASE} ${isFrequentSelected ? FILTER_LINK_ACTIVE : FILTER_LINK_INACTIVE}`}
            >
              Mes achats fréquents
            </Link>
          </nav>
        ) : null}

        <Block
          title={favourites.length > 0 ? displayedTitle : "Aucun favori dans le compte"}
          description={favourites.length > 0
            ? displayedDescription
            : "Un favori n'est pas une réservation : il ne bloque ni le stock, ni le prix."}
        >
          {favourites.length === 0 ? (
            <div className="space-y-4">
              <p className="text-small leading-relaxed text-ardoise-700">
                Rien pour l'instant. Posez un cœur sur une fiche produit de la boutique : il vous suivra sur tous vos appareils.
              </p>
              <PortalLink href="/boutique">Parcourir la boutique</PortalLink>
            </div>
          ) : displayedFavourites.length === 0 ? (
            <p data-favourite-filter-empty role="status" className="text-small leading-relaxed text-ardoise-700">
              Aucun de vos favoris n'apparaît dans au moins deux commandes terminées distinctes.
            </p>
          ) : (
            /* La référence présente les favoris en lignes : visuel compact,
             * nom et prix au même niveau, disponibilités lisibles, puis les
             * deux gestes conservés. Noms, prix et états viennent du catalogue;
             * seuls les libellés des puces sont adaptés à cette vue. */
            <ul aria-label="Produits favoris" data-favourite-list className="space-y-3">
              {displayedFavourites.map((favourite) => (
                <li
                  key={favourite.slug}
                  data-favourite-item
                  data-favourite-slug={favourite.slug}
                  data-favourite-category={favourite.categorySlug}
                  className="grid grid-cols-[4rem_minmax(0,1fr)] gap-3 rounded-lg border border-lin-200 bg-white p-3 sm:grid-cols-[5rem_minmax(0,1fr)] sm:gap-4 sm:p-4"
                >
                  <div className="relative h-16 w-16 self-start overflow-hidden rounded-md bg-[var(--color-zone-100)] sm:h-20 sm:w-20">
                    {favourite.image ? (
                      <Image
                        src={favourite.image}
                        alt=""
                        fill
                        sizes="5rem"
                        className="object-cover"
                      />
                    ) : (
                      <span aria-hidden="true" className="absolute inset-0 grid place-items-center font-sans text-[2rem] text-ardoise-700">
                        {favourite.name.charAt(0)}
                      </span>
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex min-w-0 flex-col gap-1 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
                      <p className="min-w-0 break-words font-semibold leading-snug text-ardoise-900">
                        <PortalLink href={`/boutique/${favourite.categorySlug}/${favourite.slug}`} variant="quiet">
                          {favourite.name}
                        </PortalLink>
                      </p>
                      <p data-price={favourite.priceLabel} className="shrink-0 tabular-nums text-small font-semibold text-ardoise-900 sm:text-right">{favourite.priceLabel}</p>
                    </div>
                    <ul className="mt-2 flex flex-wrap gap-1.5">
                      {favourite.availability.map((entry) => (
                        <li key={entry.storeId}>
                          <StatusPill
                            label={`${entry.storeName} · ${AVAILABILITY_LABEL[entry.state]}`}
                            tone={STATE_TONE[entry.state]}
                          />
                        </li>
                      ))}
                    </ul>
                    <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1">
                      <BasketBridge
                        lines={[{ slug: favourite.slug, grams: null, quantity: 1 }]}
                        label="Ajouter au panier"
                        variant="primary"
                        size="sm"
                        note={favourite.availability.length > 0 && favourite.availability.every((entry) => entry.state === "out")
                          ? "Aucune disponibilité n'est indiquée dans ces boutiques ; l'ajout au panier reste possible, sous réserve de confirmation par la boutique."
                          : undefined}
                      />
                      <form action={removeFavouriteAction}>
                        <input type="hidden" name="slug" value={favourite.slug} />
                        <Button type="submit" variant="link" size="sm">
                          Retirer des favoris
                        </Button>
                      </form>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Block>

        <Block
          title="Reprendre les favoris de cet appareil"
          description="L'import est additif et silencieux : aucun e-mail, aucune relance sur un produit consulté."
        >
          <FavouritesImporter />
        </Block>

        <Callout tone="info" title="Ce que le compte ne fait pas">
          <p>
            Aucune notification n'est envoyée quand un favori revient en stock, aucun prix n'est mis en avant « pour vous ». Un
            favori est une mémoire de consultation, pas un signal commercial.
          </p>
        </Callout>

        <LegalNote spec="F-15 · R10">
          Les favoris sont conservés dans votre compte jusqu'à leur retrait ou la suppression du compte. Les prix affichés sont
          ceux du catalogue au moment de l'affichage ; aucun prix antérieur n'est présenté sur une denrée périssable.
        </LegalNote>
      </div>
    </PortalPage>
  );
}
