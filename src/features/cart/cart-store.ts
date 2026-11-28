"use client";

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import type { CartLine, CartLineOption } from "@/core/domain/orders";
import type { FulfilmentSelection } from "@/core/domain/fulfilment";
import type { Product } from "@/core/domain/catalog";
import { estimateWeight, type WeightInput } from "@/core/rules/portioning";

export type AddToCartPayload = {
  product: Product;
  input: WeightInput;
  options: CartLineOption[];
  note?: string;
  tolerancePercent: number;
  silent?: boolean;
};

type CartState = {
  lines: CartLine[];
  fulfilment: FulfilmentSelection;
  lastGuests: number;
  drawerOpen: boolean;
  fulfilmentDrawerOpen: boolean;
  fulfilmentDrawerTab: "all" | "slots";
  fulfilmentPromptSeen: boolean;
  addLine: (payload: AddToCartPayload) => void;
  addBundle: (payload: { product: Product; variantId: string }) => void;
  updateLineWeight: (lineId: string, grams: number) => void;
  updateLineGuests: (lineId: string, guests: number) => void;
  updateLineQuantity: (lineId: string, quantity: number) => void;
  updateLineOptions: (lineId: string, options: CartLineOption[]) => void;
  removeLine: (lineId: string) => void;
  restoreLine: (line: CartLine, index?: number) => void;
  clear: () => void;
  setFulfilment: (patch: Partial<FulfilmentSelection>) => void;
  confirmFulfilment: () => void;
  openDrawer: () => void;
  closeDrawer: () => void;
  openFulfilmentDrawer: (options?: { tab?: "all" | "slots" }) => void;
  closeFulfilmentDrawer: () => void;
  setLastGuests: (guests: number) => void;
};

const lineSignature = (slug: string, input: WeightInput, options: CartLineOption[]): string =>
  [slug, input.inputMode, input.grams ?? input.guests ?? input.pieces, options.map((o) => o.valueId).join("-")].join("|");

const priceFor = (product: Product, grams: number, quantity: number): number =>
  product.saleMode === "weight"
    ? Math.round((product.pricePerKgCents * grams) / 1000) * quantity
    : (product.unitPriceCents ?? 0) * quantity;

export const useCartStore = create<CartState>()(
  persist(
    (set, get) => ({
      lines: [],
      lastGuests: 4,
      drawerOpen: false,
      fulfilmentDrawerOpen: false,
      fulfilmentDrawerTab: "all",
      fulfilmentPromptSeen: false,
      fulfilment: { mode: "pickup", storeId: "store-sannois", confirmed: false },

      addLine: ({ product, input, options, note, tolerancePercent, silent }) => {
        const estimate = estimateWeight(input, { product, tolerancePercent });
        const signature = lineSignature(product.slug, input, options);
        const existing = get().lines.find((l) => l.id === signature);
        if (existing) {
          set({
            lines: get().lines.map((l) =>
              l.id === signature
                ? {
                    ...l,
                    quantity: l.quantity + estimate.quantity,
                    estimatedTotalCents: priceFor(product, l.estimatedGrams, l.quantity + estimate.quantity),
                  }
                : l,
            ),
            lastGuests: input.guests ?? get().lastGuests,
            drawerOpen: silent ? get().drawerOpen : true,
          });
          return;
        }
        const line: CartLine = {
          id: signature,
          productId: product.id,
          slug: product.slug,
          categorySlug: product.categorySlug,
          name: product.name,
          image: product.media[0]?.src ?? "",
          saleMode: product.saleMode,
          inputMode: input.inputMode,
          guests: input.guests,
          appetite: input.appetite,
          estimatedGrams: estimate.grams,
          quantity: estimate.quantity,
          pricePerKgCents: product.pricePerKgCents,
          unitPriceCents: product.unitPriceCents,
          variantId: product.variants.find((v) => v.grams === estimate.grams)?.id,
          options,
          note,
          depositClass: product.depositClass,
          leadTimeHours: product.leadTimeHours,
          badges: product.badges,
          estimatedTotalCents: priceFor(product, estimate.grams, estimate.quantity),
        };
        set({
          lines: [...get().lines, line],
          lastGuests: input.guests ?? get().lastGuests,
          drawerOpen: silent ? get().drawerOpen : true,
        });
      },

      addBundle: ({ product, variantId }) => {
        const variant = product.variants.find((v) => v.id === variantId) ?? product.variants[0];
        const line: CartLine = {
          id: `${product.slug}|${variant?.id}`,
          productId: product.id,
          slug: product.slug,
          categorySlug: product.categorySlug,
          name: product.name,
          image: product.media[0]?.src ?? "",
          saleMode: "bundle",
          inputMode: "piece",
          estimatedGrams: variant?.grams ?? 0,
          quantity: 1,
          pricePerKgCents: 0,
          unitPriceCents: variant?.priceCents ?? 0,
          variantId: variant?.id,
          variantLabel: variant?.label,
          options: [],
          depositClass: product.depositClass,
          leadTimeHours: product.leadTimeHours,
          badges: product.badges,
          estimatedTotalCents: variant?.priceCents ?? 0,
        };
        set({ lines: [...get().lines, line], drawerOpen: true });
      },

      updateLineWeight: (lineId, grams) =>
        set({
          lines: get().lines.map((l) =>
            l.id === lineId
              ? {
                  ...l,
                  estimatedGrams: grams,
                  estimatedTotalCents:
                    l.saleMode === "weight"
                      ? Math.round((l.pricePerKgCents * grams) / 1000) * l.quantity
                      : l.estimatedTotalCents,
                }
              : l,
          ),
        }),

      updateLineGuests: (lineId, guests) =>
        set({
          lines: get().lines.map((l) => (l.id === lineId ? { ...l, guests } : l)),
          lastGuests: guests,
        }),

      updateLineQuantity: (lineId, quantity) =>
        set({
          lines: get().lines.map((l) =>
            l.id === lineId
              ? {
                  ...l,
                  quantity: Math.max(1, quantity),
                  estimatedTotalCents:
                    l.saleMode === "weight"
                      ? Math.round((l.pricePerKgCents * l.estimatedGrams) / 1000) * Math.max(1, quantity)
                      : (l.unitPriceCents ?? 0) * Math.max(1, quantity),
                }
              : l,
          ),
        }),

      updateLineOptions: (lineId, options) =>
        set({ lines: get().lines.map((l) => (l.id === lineId ? { ...l, options } : l)) }),

      removeLine: (lineId) => set({ lines: get().lines.filter((l) => l.id !== lineId) }),

      restoreLine: (line, index) =>
        set((state) => {
          if (state.lines.some((existing) => existing.id === line.id)) return state;
          const next = [...state.lines];
          if (typeof index === "number" && index >= 0 && index <= next.length) {
            next.splice(index, 0, line);
          } else {
            next.push(line);
          }
          return { lines: next };
        }),

      clear: () => set({ lines: [], drawerOpen: false }),

      setFulfilment: (patch) =>
        set({ fulfilment: { ...get().fulfilment, ...patch, confirmed: patch.confirmed ?? get().fulfilment.confirmed } }),

      confirmFulfilment: () =>
        set({ fulfilment: { ...get().fulfilment, confirmed: true }, fulfilmentPromptSeen: true }),

      openDrawer: () => set({ drawerOpen: true }),
      closeDrawer: () => set({ drawerOpen: false }),
      openFulfilmentDrawer: (options) =>
        set({ fulfilmentDrawerOpen: true, fulfilmentDrawerTab: options?.tab ?? "all" }),
      closeFulfilmentDrawer: () => set({ fulfilmentDrawerOpen: false, fulfilmentDrawerTab: "all" }),
      setLastGuests: (guests) => set({ lastGuests: guests }),
    }),
    {
      name: "ma-cart-v1",
      version: 2,
      migrate: (persisted) => persisted as Partial<CartState>,
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        lines: state.lines,
        lastGuests: state.lastGuests,
        fulfilment: state.fulfilment,
        fulfilmentPromptSeen: state.fulfilmentPromptSeen,
      }),
    },
  ),
);

export const cartSubtotalCents = (lines: CartLine[]): number =>
  lines.reduce((total, line) => total + line.estimatedTotalCents, 0);

export const cartTotalGrams = (lines: CartLine[]): number =>
  lines.reduce((total, line) => total + line.estimatedGrams * line.quantity, 0);

export const cartItemCount = (lines: CartLine[]): number =>
  lines.reduce((total, line) => total + line.quantity, 0);

export const cartLeadTimeHours = (lines: CartLine[], defaultLead: number): number =>
  lines.length === 0 ? defaultLead : lines.reduce((max, line) => Math.max(max, line.leadTimeHours), 0);

export const slowestLine = (lines: CartLine[]): CartLine | undefined =>
  [...lines].sort((a, b) => b.leadTimeHours - a.leadTimeHours)[0];

export const lineWeightLabel = (line: CartLine): string =>
  line.saleMode === "weight"
    ? `${((line.estimatedGrams * line.quantity) / 1000).toFixed(2).replace(".", ",")} kg`
    : line.variantLabel ?? `${line.quantity} ×`;
