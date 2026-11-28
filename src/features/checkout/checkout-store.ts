"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { DepositDecision, Order } from "@/core/domain/orders";

/* Données temporaires de commande — volontairement séparées du panier pour
 * pouvoir être vidées après confirmation sans toucher au reste.
 * On n'utilise que l'API de base de zustand/middleware (persist) : aucune
 * dépendance à des helpers additionnels, pour garantir la stabilité du build. */

export type CheckoutStep = 1 | 2 | 3;

export type CheckoutDraft = {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  marketingOptIn: boolean;
  smsOptIn: boolean;
  createAccount: boolean;
  addressLine?: string;
  postcode?: string;
  city?: string;
  deliveryNotes?: string;
  acceptTerms: boolean;
  paymentChoice: "deposit" | "online-full" | "counter";
};

type CheckoutState = {
  step: CheckoutStep;
  draft: CheckoutDraft;
  deposit: DepositDecision | null;
  lastOrder: Order | null;
  submitting: boolean;
  setStep: (step: CheckoutStep) => void;
  patchDraft: (patch: Partial<CheckoutDraft>) => void;
  setDeposit: (decision: DepositDecision | null) => void;
  setLastOrder: (order: Order | null) => void;
  setSubmitting: (value: boolean) => void;
  reset: () => void;
};

/* Opt-ins commerciaux par défaut à false (RGPD — consentement libre et explicite). */
const emptyDraft: CheckoutDraft = {
  firstName: "",
  lastName: "",
  email: "",
  phone: "",
  marketingOptIn: false,
  smsOptIn: false,
  createAccount: false,
  acceptTerms: false,
  paymentChoice: "deposit",
};

export const useCheckoutStore = create<CheckoutState>()(
  persist(
    (set, get) => ({
      step: 1,
      draft: emptyDraft,
      deposit: null,
      lastOrder: null,
      submitting: false,
      setStep: (step) => set({ step }),
      patchDraft: (patch) => set({ draft: { ...get().draft, ...patch } }),
      setDeposit: (deposit) => set({ deposit }),
      setLastOrder: (lastOrder) => set({ lastOrder }),
      setSubmitting: (submitting) => set({ submitting }),
      reset: () => set({ step: 1, draft: emptyDraft, deposit: null, submitting: false }),
    }),
    {
      name: "ma-checkout-v1",
      partialize: (state) => ({ step: state.step, draft: state.draft }),
    },
  ),
);
