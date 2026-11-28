import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/shared/lib/cn";

/* Variantes déclaratives via cva : toutes les cibles respectent le minimum de 44 px.
 * La pilule est réservée aux ACTIONS ; un choix se rend en segments au trait. */
export const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 font-semibold transition-[background-color,border-color,color,box-shadow,transform] duration-200 ease-[var(--ease-artisan)] active:translate-y-px disabled:cursor-not-allowed disabled:pointer-events-none focus-visible:outline-2 focus-visible:outline-offset-2 select-none",
  {
    variants: {
      variant: {
        primary:
          "bg-bordeaux-700 text-lin-50 hover:bg-bordeaux-800 active:bg-bordeaux-900 shadow-[var(--shadow-minded)] hover:shadow-[var(--shadow-minded-hover)] active:shadow-[var(--shadow-card)] focus-visible:outline-bordeaux-700 disabled:bg-ardoise-900/10 disabled:text-ardoise-400 disabled:shadow-none",
        secondary:
          "bg-white text-ardoise-900 border border-lin-400 hover:border-ardoise-900 hover:bg-lin-50 focus-visible:outline-bordeaux-700 disabled:border-lin-200 disabled:bg-lin-50 disabled:text-ardoise-400",
        ghost:
          "bg-transparent text-ardoise-800 hover:bg-lin-100 hover:text-ardoise-900 border border-transparent focus-visible:outline-bordeaux-700 disabled:text-ardoise-400",
        brass:
          "bg-laiton-500 text-ardoise-900 hover:bg-laiton-400 active:bg-laiton-600 focus-visible:outline-laiton-700 font-bold disabled:bg-lin-200 disabled:text-ardoise-400",
        destructive:
          "bg-danger-600 text-white hover:bg-danger-700 focus-visible:outline-danger-700 disabled:bg-danger-100 disabled:text-danger-700",
        link: "bg-transparent text-bordeaux-700 underline underline-offset-4 decoration-lin-400 hover:decoration-bordeaux-700 px-0 min-h-11 py-1",
      },
      size: {
        sm: "h-11 px-4 text-small rounded-pill",
        md: "h-12 px-5 text-[0.9375rem] rounded-pill",
        lg: "h-14 px-7 text-base rounded-pill",
        xl: "h-14 px-8 text-base rounded-pill",
      },
      fullWidth: {
        true: "w-full",
        false: "",
      },
    },
    compoundVariants: [
      { variant: "link", size: "sm", class: "h-auto min-h-11 px-0 py-1 rounded-none" },
      { variant: "link", size: "md", class: "h-auto min-h-11 px-0 py-1 rounded-none" },
      { variant: "link", size: "lg", class: "h-auto min-h-11 px-0 py-1 rounded-none" },
      { variant: "link", size: "xl", class: "h-auto min-h-11 px-0 py-1 rounded-none" },
    ],
    defaultVariants: {
      variant: "primary",
      size: "md",
      fullWidth: false,
    },
  },
);

export type ButtonVariant = NonNullable<VariantProps<typeof buttonVariants>["variant"]>;
export type ButtonSize = NonNullable<VariantProps<typeof buttonVariants>["size"]>;

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  loading?: boolean;
  iconLeft?: React.ReactNode;
  iconRight?: React.ReactNode;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { className, variant = "primary", size = "md", fullWidth = false, loading, iconLeft, iconRight, children, disabled, ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      className={cn(buttonVariants({ variant, size, fullWidth }), className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading ? (
        <span
          aria-hidden="true"
          className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent"
        />
      ) : (
        iconLeft
      )}
      {children}
      {!loading && iconRight}
    </button>
  );
});

/** Lien stylé comme un bouton — pour la navigation, jamais pour une action. */
export const buttonClasses = (
  variant: ButtonVariant = "primary",
  size: ButtonSize = "md",
  className?: string,
) => cn(buttonVariants({ variant, size }), className);
