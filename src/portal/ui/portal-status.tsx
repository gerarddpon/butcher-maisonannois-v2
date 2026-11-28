import * as React from "react";
import { cn } from "@/shared/lib/cn";

/* Indicateurs de statut spécifiques au portail.
 *
 * Le portail ne doit pas importer `Badge` de `@/shared/ui/badge` (ISS-008,
 * C-1) : les badges de la vitrine portent la typographie et les couleurs de
 * la vitrine (ardoise, lin, laiton, bordeaux, sauge…). Le portail a besoin
 * de ses propres indicateurs, cohérents avec sa direction visuelle (zone-150,
 * portal-cream, ardoise pour le texte).
 *
 * Chaque tonalité associe toujours une couleur ET un libellé (jamais la
 * couleur seule, exigence WCAG 1.4.1).
 */

export type PortalStatusTone =
  | "outline"
  | "success"
  | "warning"
  | "danger"
  | "info"
  | "brass"
  | "slate";

const tones: Record<PortalStatusTone, string> = {
  outline: "bg-transparent text-ardoise-600 border-lin-400",
  success: "bg-sauge-100 text-sauge-700 border-transparent",
  warning: "bg-ocre-100 text-ocre-700 border-transparent",
  danger: "bg-danger-100 text-danger-700 border-transparent",
  info: "bg-info-100 text-info-700 border-transparent",
  brass: "bg-[var(--color-zone-150)] text-ardoise-900 border-transparent",
  slate: "bg-ardoise-900 text-lin-50 border-transparent",
};

/* `orderStatusInfo` type sa tonalité sur une union qui contient `bordeaux`,
 * héritée de la vitrine. Aucun libellé réel ne l'emploie, mais le TYPE
 * l'autorise : tout appelant qui passe `view.status.tone` se heurte donc à
 * l'absence de ce ton ici. On le rabat sur `brass` — le fond beige du
 * portail, celui d'un état neutre — plutôt que d'imposer un cast dans chaque
 * écran qui affiche un statut de commande. */
const normalizeTone = (tone: PortalStatusTone | "bordeaux"): PortalStatusTone =>
  tone === "bordeaux" ? "brass" : tone;

export function PortalStatus({
  children,
  tone = "outline",
  size = "md",
  className,
  icon,
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & {
  tone?: PortalStatusTone | "bordeaux";
  size?: "sm" | "md";
  icon?: React.ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-pill border font-semibold uppercase leading-none tracking-[0.08em]",
        size === "md" ? "px-2.5 py-1 text-caption" : "px-2 py-0.5 text-[0.75rem]",
        tones[normalizeTone(tone)],
        className,
      )}
      {...props}
    >
      {icon}
      {children}
    </span>
  );
}
