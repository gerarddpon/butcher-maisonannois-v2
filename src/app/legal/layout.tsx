import type { Metadata } from "next";
import * as React from "react";

export const metadata: Metadata = {
  title: { default: "Informations légales", template: "%s — Maison Annois" },
};

export default function LegalLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="section-y">
      <div className="shell-narrow">
        <div className="measure space-y-6 text-body leading-relaxed text-ardoise-700">
          {children}
        </div>
      </div>
    </div>
  );
}
