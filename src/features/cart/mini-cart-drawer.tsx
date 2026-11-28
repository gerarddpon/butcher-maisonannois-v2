"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCartStore, cartSubtotalCents, cartItemCount, slowestLine } from "./cart-store";
import { Button, Dialog, ProgressBar, Stepper } from "@/shared/ui";
import { toast } from "@/shared/ui/toast";
import { formatEuros, formatWeight } from "@/core/utils/format";
import { env } from "@/core/config/env";
import type { Product } from "@/core/domain/catalog";
import type { CartLine } from "@/core/domain/orders";
import { catalogueService } from "@/services/catalogue-service";
import { PROVISIONAL_FREE_ABOVE_CENTS } from "@/features/cart/delivery-thresholds";

/* Tiroir panier : lignes éditables, suppression avec annulation (Undo),
 * next/image optimisé, jauge de livraison offerte et avertissement de délai. */
export function MiniCartDrawer() {
  const router = useRouter();
  const { lines, drawerOpen, closeDrawer, removeLine, restoreLine, updateLineQuantity, fulfilment } = useCartStore();
  const [suggestions, setSuggestions] = React.useState<Product[]>([]);

  React.useEffect(() => {
    if (!drawerOpen) return;
    catalogueService
      .getProducts({ pageSize: 3, sort: "best-sellers" })
      .then((result) => setSuggestions(result.items.filter((p) => !lines.some((l) => l.slug === p.slug)).slice(0, 2)))
      .catch(() => setSuggestions([]));
  }, [drawerOpen, lines]);

  const handleRemove = (line: CartLine, index: number) => {
    removeLine(line.id);
    toast({
      tone: "info",
      title: `${line.name} retiré du panier`,
      description: "Vous pouvez annuler ce retrait si c'était une erreur.",
      action: {
        label: "Annuler",
        onClick: () => restoreLine(line, index),
      },
    });
  };

  const subtotal = cartSubtotalCents(lines);
  const count = cartItemCount(lines);
  const slow = slowestLine(lines);
  const grams = lines.reduce((total, line) => total + line.estimatedGrams * line.quantity, 0);
  const remainingForFree = Math.max(0, PROVISIONAL_FREE_ABOVE_CENTS - subtotal);

  return (
    <Dialog
      open={drawerOpen}
      onClose={closeDrawer}
      title={`Votre panier${count > 0 ? ` · ${count} article${count > 1 ? "s" : ""}` : ""}`}
      description={lines.length > 0 ? `Poids estimé : ${formatWeight(grams)}` : undefined}
      side="right"
      footer={
        lines.length > 0 ? (
          <div className="space-y-3">
            <div className="flex items-baseline justify-between">
              <span className="text-small text-ardoise-500">
                Total estimé <span className="text-caption">(TTC)</span>
              </span>
              <span className="text-h3 font-semibold tabular-nums text-bordeaux-700">environ {formatEuros(subtotal)}</span>
            </div>
            <p className="text-caption text-ardoise-500">
              Montant définitif entre {formatEuros(Math.floor(subtotal * 0.95))} et{" "}
              {formatEuros(Math.ceil(subtotal * 1.05))} après pesée (tolérance ±5 %).
            </p>
            <Button
              fullWidth
              size="lg"
              onClick={() => {
                closeDrawer();
                router.push("/panier");
              }}
            >
              Voir mon panier
            </Button>
            <button
              type="button"
              onClick={() => {
                closeDrawer();
                router.push("/boutique");
              }}
              className="min-h-11 w-full text-center text-caption font-medium text-ardoise-600 transition-colors hover:text-ardoise-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700"
            >
              Continuer mes achats
            </button>
          </div>
        ) : undefined
      }
    >
      {lines.length === 0 ? (
        <div className="py-10 text-center">
          <p className="text-h3 text-ardoise-900">Votre panier est encore vide</p>
          <p className="measure-tight mx-auto mt-2 text-small text-ardoise-500">
            Commencez par une côte de bœuf maturée, ou demandez conseil à un boucher au {env.brand.phone}.
          </p>
          <Button
            className="mt-5"
            onClick={() => {
              closeDrawer();
              router.push("/boutique");
            }}
          >
            Découvrir le comptoir
          </Button>
        </div>
      ) : (
        <div className="space-y-4">
          {!fulfilment.confirmed && (
            <div className="rounded-lg bg-laiton-100/70 p-3.5 text-caption text-ardoise-700">
              <p className="font-semibold text-ardoise-900">Où souhaitez-vous être livré ?</p>
              <p className="mt-1 leading-relaxed">
                Choisissez le retrait ou la livraison depuis l&apos;en-tête : les créneaux et les délais s&apos;adaptent
                à votre panier.
              </p>
            </div>
          )}

          <ul className="divide-y divide-lin-200" aria-live="polite">
            {lines.map((line, index) => (
              <li key={line.id} className="flex gap-3 py-3">
                <span className="packshot-flat relative flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-md ring-1 ring-lin-200">
                  {line.image ? (
                    <Image
                      src={line.image}
                      alt=""
                      width={128}
                      height={128}
                      sizes="64px"
                      className="size-full object-contain p-1 mix-blend-multiply"
                    />
                  ) : null}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-small font-semibold leading-snug text-ardoise-900">{line.name}</p>
                    <button
                      type="button"
                      onClick={() => handleRemove(line, index)}
                      aria-label={`Retirer ${line.name} du panier`}
                      className="-mr-1 -mt-1 flex size-9 shrink-0 items-center justify-center rounded-full text-ardoise-500 hover:bg-lin-100 hover:text-danger-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700"
                    >
                      <svg width="14" height="14" viewBox="0 0 14 14" stroke="currentColor" strokeWidth="1.5" fill="none" aria-hidden="true">
                        <path d="M3 3l8 8M11 3l-8 8" />
                      </svg>
                    </button>
                  </div>
                  {line.options.length > 0 && (
                    <p className="mt-0.5 text-caption text-ardoise-500">{line.options.map((o) => o.label).join(" · ")}</p>
                  )}
                  <p className="mt-1 text-caption tnum text-ardoise-500">
                    {line.saleMode === "weight"
                      ? `environ ${((line.estimatedGrams * line.quantity) / 1000).toFixed(2).replace(".", ",")} kg · ${formatEuros(line.pricePerKgCents)}/kg`
                      : line.variantLabel}
                  </p>
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <Stepper
                      value={line.quantity}
                      onChange={(next) => updateLineQuantity(line.id, next)}
                      min={1}
                      max={99}
                      label={`Quantité de ${line.name}`}
                      decrementLabel={`Diminuer la quantité de ${line.name}`}
                      incrementLabel={`Augmenter la quantité de ${line.name}`}
                      inputWidth="w-9"
                    />
                    <span className="text-small font-semibold tabular-nums text-ardoise-900">
                      environ {formatEuros(line.estimatedTotalCents)}
                    </span>
                  </div>
                  {line.saleMode === "weight" && (
                    <p className="mt-1.5 inline-block text-caption text-ardoise-500">Prix ajusté après pesée</p>
                  )}
                </div>
              </li>
            ))}
          </ul>

          {slow && slow.leadTimeHours >= 48 && (
            <div className="rounded-lg bg-ocre-100/70 p-3.5 text-caption text-ocre-700">
              <p className="font-semibold">Délai particulier</p>
              <p className="mt-1 leading-relaxed">
                « {slow.name} » demande {slow.leadTimeHours} h de préparation. Les créneaux affichés en tiennent compte ;
                vous pouvez aussi scinder la commande depuis le panier.
              </p>
            </div>
          )}

          {fulfilment.mode === "delivery" && (
            <ProgressBar
              value={subtotal}
              max={PROVISIONAL_FREE_ABOVE_CENTS}
              label={
                remainingForFree > 0
                  ? `Plus que ${formatEuros(remainingForFree)} pour la livraison offerte`
                  : "Livraison offerte ✓"
              }
              hint={`${formatEuros(subtotal)} / ${formatEuros(PROVISIONAL_FREE_ABOVE_CENTS)}`}
              tone={remainingForFree > 0 ? "bordeaux" : "success"}
            />
          )}

          {suggestions.length > 0 && (
            <div className="border-t border-lin-200 pt-3">
              <p className="text-small font-semibold tracking-[0.02em] text-ardoise-500">On ajoute souvent</p>
              <ul className="mt-2 space-y-2">
                {suggestions.map((product) => (
                  <li key={product.slug}>
                    <Link
                      href={`/boutique/${product.categorySlug}/${product.slug}`}
                      onClick={closeDrawer}
                      className="flex items-center gap-2.5 rounded-md p-1.5 transition-colors hover:bg-lin-100"
                    >
                      <span className="packshot-flat relative flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-xs ring-1 ring-lin-200">
                        {product.media[0]?.src ? (
                          <Image
                            src={product.media[0].src}
                            alt=""
                            width={88}
                            height={88}
                            sizes="44px"
                            className="size-full object-contain p-0.5 mix-blend-multiply"
                          />
                        ) : null}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-caption font-semibold text-ardoise-900">
                        {product.name}
                      </span>
                      <span className="text-caption tabular-nums text-bordeaux-700">
                        {formatEuros(product.fromPriceCents ?? product.pricePerKgCents)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </Dialog>
  );
}
