import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/shared/lib/cn";

export const cardVariants = cva("rounded-lg border transition-[border-color,box-shadow,background-color] duration-200", {
  variants: {
    surface: {
      raised: "border-lin-200 bg-white shadow-[var(--shadow-card)]",
      tinted: "border-lin-200 bg-lin-100",
      flat: "border-lin-200 bg-lin-50",
    },
    padding: {
      none: "",
      sm: "p-3.5",
      md: "p-5",
      lg: "p-6",
    },
    interactive: {
      true: "hover:border-lin-400 hover:shadow-[var(--shadow-minded)]",
      false: "",
    },
  },
  defaultVariants: {
    surface: "raised",
    padding: "none",
    interactive: false,
  },
});

export interface CardProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof cardVariants> {}

/* Surface de contenu unifiée via cva. */
export function Card({ className, surface, padding, interactive, children, ...props }: CardProps) {
  return (
    <div className={cn(cardVariants({ surface, padding, interactive }), className)} {...props}>
      {children}
    </div>
  );
}
