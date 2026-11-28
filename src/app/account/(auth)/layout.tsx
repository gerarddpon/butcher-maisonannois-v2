import type { Metadata } from "next";
import * as React from "react";
import { ensureSeeded } from "@/portal/data/seed";

/**
 * Pages d'authentification — hors navigation du compte (on n'y est pas encore).
 * `noindex` : ces pages n'ont rien à faire dans un moteur de recherche, et
 * l'en-tête `X-Robots-Tag` est posé en plus par `next.config.mjs`.
 */
export const metadata: Metadata = {
  title: "Votre compte",
  robots: { index: false, follow: false, nocache: true },
};

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  ensureSeeded();
  return <div data-portal="auth">{children}</div>;
}
