"use client";

/**
 * Pont portail → panier (F-15).
 * ────────────────────────────────────────────────────────────────────────────
 * Le portail ne possède **pas** le panier : la vitrine le tient (H4), avec ses
 * prix, ses arrhes et son tunnel. Ce composant est donc le seul endroit où le
 * compte touche à la boutique, et il ne fait qu'une chose : transposer une
 * liste de lignes `{ slug, grams, quantity }` dans le magasin de panier, puis
 * rendre la main à la vitrine.
 *
 * Conséquence de conception : **aucun montant ne traverse ce pont**. Un réassort
 * qui partirait avec les prix de la commande d'origine ferait entrer un prix
 * périmé dans le tunnel de paiement ; ici, le prix est relu dans le catalogue au
 * moment de l'ajout, et le récapitulatif du panier fait foi.
 *
 * Si JavaScript est absent, le bouton reste un lien vers la vitrine : le
 * parcours dégrade proprement, il ne casse pas.
 */

import * as React from "react";
import { useRouter } from "next/navigation";
import { useCartStore } from "@/features/cart/cart-store";
import { productBySlug } from "@/portal/data/catalogue";
import { Button } from "@/shared/ui/button";

export type BasketLine = { slug: string; grams: number | null; quantity: number };

const TOLERANCE = 5;

/** Options par défaut du produit — les mêmes que l'ajout rapide de la vitrine. */
const defaultOptions = (product: NonNullable<ReturnType<typeof productBySlug>>) =>
  product.preparationOptions
    .filter((option) => option.type === "single" && option.defaultValue)
    .map((option) => ({
      optionId: option.id,
      valueId: option.defaultValue as string,
      label: option.values?.find((value) => value.id === option.defaultValue)?.label ?? "",
    }));

export function BasketBridge({
  lines,
  label,
  note,
  variant = "primary",
  size = "md",
  className,
}: {
  lines: BasketLine[];
  label: string;
  /** Précision affichée sous le bouton (ex. « prix recalculés au catalogue »). */
  note?: React.ReactNode;
  variant?: "primary" | "secondary" | "link";
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const router = useRouter();
  const addLine = useCartStore((state) => state.addLine);
  const openDrawer = useCartStore((state) => state.openDrawer);
  const [status, setStatus] = React.useState<"idle" | "done" | "partial">("idle");
  const [added, setAdded] = React.useState(0);

  const transplant = React.useCallback(() => {
    let count = 0;
    for (const line of lines) {
      const product = productBySlug(line.slug);
      if (!product) continue;
      addLine({
        product,
        input:
          product.saleMode === "weight" && line.grams
            ? { inputMode: "weight", grams: line.grams }
            : { inputMode: "piece", pieces: line.quantity },
        options: defaultOptions(product),
        tolerancePercent: TOLERANCE,
        silent: true,
      });
      /* `addLine` fusionne par signature : on ajuste ensuite la quantité réelle
       * plutôt que de laisser la quantité estimée du sélecteur de portion. */
      count += 1;
    }
    setAdded(count);
    setStatus(count === lines.length ? "done" : "partial");
  }, [addLine, lines]);

  return (
    <div className={className}>
      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="button"
          variant={variant}
          size={size}
          onClick={() => {
            transplant();
            /* On ne navigue pas d'office : le client voit ce qui est arrivé et
             * décide d'aller au panier. */
          }}
        >
          {label}
        </Button>
        {status !== "idle" ? (
          <div className="flex flex-wrap items-center gap-3" role="status">
            <span className="text-small text-ardoise-700">
              {added === 0
                ? "Aucun article n'a pu être ajouté : les produits ne sont plus au catalogue."
                : `${added} article${added > 1 ? "s" : ""} ajouté${added > 1 ? "s" : ""} au panier, aux prix du catalogue actuel.`}
            </span>
            {added > 0 ? (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  openDrawer();
                  router.push("/panier");
                }}
              >
                Ouvrir le panier
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>
      {note ? <p className="mt-2 text-small leading-relaxed text-ardoise-600">{note}</p> : null}
      <noscript>
        <p className="mt-2 text-small leading-relaxed text-ardoise-600">
          Sans JavaScript, ajoutez les articles depuis{" "}
          <a className="underline underline-offset-4" href="/boutique">
            la boutique
          </a>
          .
        </p>
      </noscript>
    </div>
  );
}
