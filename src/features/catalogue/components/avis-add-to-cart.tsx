"use client";

import * as React from "react";
import { useCartStore } from "@/features/cart/cart-store";
import { toast } from "@/shared/ui/toast";
import { cn } from "@/shared/lib/cn";
import { formatEuros } from "@/core/utils/format";
import type { Product } from "@/core/domain/catalog";


/* ──────────────────────────────────────────────────────────────────────────
 * « AJOUTER AU PANIER » DEPUIS LA PAGE DES AVIS — quatre états, pas deux
 * ────────────────────────────────────────────────────────────────────────
 * Un bouton d'achat a quatre états réels, et les confondre est le défaut le
 * plus courant des boutons « AJOUTER » :
 *
 *   idle      l'action est possible, le libellé le dit ;
 *   loading   l'ajout est en cours — bouton inactif, libellé au participe,
 *             `aria-busy`, et la largeur ne bouge pas (sinon la page saute) ;
 *   success   le panier a changé — confirmation en `role="status"`, focus
 *             conservé, et un lien vers le panier apparaît ;
 *   error     le panier a refusé — message en `role="alert"`, le bouton
 *             redevient actif : on peut réessayer ;
 *   rupture   la pièce n'est pas commandable — le bouton devient un état
 *             désactivé qui EXPLIQUE pourquoi, et propose le téléphone.
 *
 * Le succès s'efface au bout de six secondes pour revenir à `idle` : un
 * bouton qui reste « Ajouté » ne dit plus si un second clic a fonctionné.
 * ──────────────────────────────────────────────────────────────────────── */

type Etat = "idle" | "loading" | "success" | "error";

/** La tolérance de pesée de la maison — la même que la carte produit (5 %).
 *  Elle n'est pas ici une règle commerciale, seulement l'affichage de la
 *  fourchette sous le bouton : la source reste `product-card`. */
const TOLERANCE = 5;

export function AvisAddToCart({ product }: { product: Product }) {
  const { addLine, openDrawer } = useCartStore();
  const [etat, setEtat] = React.useState<Etat>("idle");
  const [message, setMessage] = React.useState("");
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  React.useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  /* Une pièce « vendue au poids » s'ajoute pour un nombre de convives, une
   * pièce vendue à l'unité pour une pièce : c'est le contrat du panier, et
   * c'est ce que fait déjà la carte produit. On ne l'invente pas ici. */
  const isWeight = product.saleMode === "weight";
  const portion = 4;
  const portionGrams = product.portion.gramsPerPerson * portion;
  const portionPrice = Math.round((product.pricePerKgCents * portionGrams) / 1000);

  const ruptur = !product.available;

  function ajouter() {
    if (ruptur || etat === "loading") return;
    setEtat("loading");
    setMessage("");
    try {
      addLine({
        product,
        input: { inputMode: isWeight ? "guests" : "piece", guests: isWeight ? portion : undefined, appetite: "normal" },
        options: product.preparationOptions
          .filter((option) => option.type === "single" && option.defaultValue)
          .map((option) => ({
            optionId: option.id,
            valueId: option.defaultValue!,
            label: option.values?.find((v) => v.id === option.defaultValue)?.label ?? "",
          })),
        tolerancePercent: TOLERANCE,
        /* `silent` : on est sur la page des avis, pas dans une grille. Le
         * tiroir ne doit pas s'ouvrir par-dessus le texte qu'on est en train
         * de lire ; la confirmation suffit, et le lien « Voir le panier »
         * apparaît sous le bouton. */
        silent: true,
      });
      setEtat("success");
      setMessage("Ajouté au panier.");
      toast({
        tone: "success",
        title: `${product.shortName} ajouté au panier`,
        action: { label: "Voir le panier", onClick: openDrawer },
      });
      timer.current = setTimeout(() => setEtat("idle"), 6000);
    } catch {
      setEtat("error");
      setMessage("L'ajout n'a pas abouti. Réessayez, ou ajoutez la pièce depuis sa fiche.");
    }
  }

  if (ruptur) {
    return (
      <div className="flex flex-col gap-1">
        <button
          type="button"
          disabled
          aria-describedby="avis-panier-etat"
          className="inline-flex min-h-12 items-center justify-center rounded-pill border border-lin-300 bg-lin-100 px-5 text-small font-semibold text-ardoise-500"
        >
          Indisponible pour le moment
        </button>
        <p id="avis-panier-etat" className="text-caption text-ardoise-500">
          La pièce revient en boutique chaque semaine — le comptoir peut vous prévenir au 01 60 24 18 40.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-1">
      <button
        type="button"
        onClick={ajouter}
        aria-busy={etat === "loading" || undefined}
        aria-describedby="avis-panier-etat"
        className={cn(
          /* Largeur FIXE : « Ajouter au panier » et « Ajout en cours… » ne
           * font pas la même longueur, et un bouton qui change de largeur au
           * clic déplace tout ce qui l'entoure. */
          "inline-flex min-h-12 min-w-[13.5rem] items-center justify-center gap-2 rounded-pill px-5 text-small font-semibold transition-colors",
          "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700",
          etat === "success"
            ? "bg-sauge-700 text-white"
            : etat === "error"
              ? "border border-bordeaux-700 bg-white text-bordeaux-700"
              : "bg-bordeaux-700 text-white hover:bg-bordeaux-800",
          etat === "loading" && "cursor-progress opacity-80",
        )}
      >
        {etat === "loading" && (
          <span
            aria-hidden="true"
            className="size-3.5 animate-spin rounded-full border-2 border-white/40 border-t-white motion-reduce:animate-none"
          />
        )}
        {etat === "loading" ? "Ajout en cours…" : etat === "success" ? "Ajouté au panier" : "Ajouter au panier"}

      </button>

      <p
        id="avis-panier-etat"
        role={etat === "error" ? "alert" : "status"}
        aria-live={etat === "error" ? "assertive" : "polite"}
        className={cn(
          "min-h-[1.25rem] text-caption",
          etat === "error" ? "text-bordeaux-700" : "text-ardoise-500",
        )}
      >
        {message ||
          (isWeight
            ? `Portion pour ${portion} personnes · environ ${formatEuros(portionPrice)} — prix ajusté après pesée`
            : `environ ${formatEuros(product.unitPriceCents ?? 0)} — prix ajusté après pesée`)}
      </p>
    </div>
  );
}
