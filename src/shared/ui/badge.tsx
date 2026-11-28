import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/shared/lib/cn";

/* Badges produit & statut. Toujours couleur + libellé (WCAG 1.4.1). */
export const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-pill border font-semibold uppercase leading-none tracking-[0.08em]",
  {
    variants: {
      tone: {
        brass: "bg-laiton-100 text-laiton-700 border-transparent",
        bordeaux: "bg-bordeaux-100 text-bordeaux-800 border-transparent",
        success: "bg-sauge-100 text-sauge-700 border-transparent",
        warning: "bg-ocre-100 text-ocre-700 border-transparent",
        danger: "bg-danger-100 text-danger-700 border-transparent",
        info: "bg-info-100 text-info-700 border-transparent",
        slate: "bg-ardoise-900 text-lin-50 border-transparent",
        outline: "bg-transparent text-ardoise-600 border-lin-400",
      },
      size: {
        sm: "px-2 py-0.5 text-[0.75rem]",
        md: "px-2.5 py-1 text-caption",
      },
    },
    defaultVariants: {
      tone: "outline",
      size: "md",
    },
  },
);

export type BadgeTone = NonNullable<VariantProps<typeof badgeVariants>["tone"]>;

export function Badge({
  children,
  tone = "outline",
  size = "md",
  className,
  icon,
  ...props
}: React.HTMLAttributes<HTMLSpanElement> &
  VariantProps<typeof badgeVariants> & {
    icon?: React.ReactNode;
  }) {
  return (
    <span className={cn(badgeVariants({ tone, size }), className)} {...props}>
      {icon}
      {children}
    </span>
  );
}

const dotToneVariants = cva("size-2 shrink-0 rounded-full", {
  variants: {
    tone: {
      brass: "bg-laiton-600",
      bordeaux: "bg-bordeaux-700",
      success: "bg-sauge-600",
      warning: "bg-ocre-600",
      danger: "bg-danger-600",
      info: "bg-info-600",
      slate: "bg-ardoise-900",
      outline: "bg-ardoise-400",
    },
  },
  defaultVariants: {
    tone: "outline",
  },
});

/** Pastille de disponibilité (« Ouvert », « Fermé ») : point + texte. */
export function StatusDot({
  tone,
  children,
  className,
}: {
  tone: BadgeTone;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span className={cn("inline-flex max-w-full items-center gap-1.5 text-caption font-medium leading-snug text-ardoise-600", className)}>
      <span className={dotToneVariants({ tone })} aria-hidden="true" />
      <span className="min-w-0 break-words">{children}</span>
    </span>
  );
}
