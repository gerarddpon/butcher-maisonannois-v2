import * as React from "react";
import { cn } from "@/shared/lib/cn";

/* Variantes : primary (bordeaux), secondary (blanc bordé), ghost, brass,
 * destructive. Toutes les cibles font au moins 44 px de haut.
 *  · rayons pilule : geste contemporain, jamais « bouton de formulaire »
 *  · la pilule est réservée aux ACTIONS ; un choix (appétit, mode de saisie)
 *    se rend en segments au trait — voir `Segmented` et `Stepper`
 *  · primaire en aplat bordeaux, secondaire en filet : une seule couleur
 *    d'action par écran
 *  · enfoncement d'1 px au clic (.press) */

export type ButtonVariant = "primary" | "secondary" | "ghost" | "brass" | "destructive" | "link";
export type ButtonSize = "sm" | "md" | "lg" | "xl";

const base =
  "inline-flex items-center justify-center gap-2 font-semibold transition-[background-color,border-color,color,box-shadow,transform] duration-200 ease-[var(--ease-artisan)] active:translate-y-px disabled:cursor-not-allowed disabled:pointer-events-none focus-visible:outline-2 focus-visible:outline-offset-2 select-none";

const variants: Record<ButtonVariant, string> = {
  primary:
    /* Partie 4.4 — l'ombre du bouton primaire était `--shadow-card`
     * (1 px / 2 px, opacité 0,04) : à l'écran, elle ne se voyait pas, et un
     * bouton bordeaux sur crème se posait « à plat ». La Maison demande une
     * ombre franchement perceptible sur les éléments interactifs : le bouton
     * passe à `--shadow-minded`, une ombre colorée (teinte du bordeaux, pas du
     * noir) qui décolle le bouton sans faire de halo gris. Au survol elle
     * s'ouvre d'un cran, à l'appui elle se referme — l'ombre sert aussi de
     * retour d'état. */
    "bg-bordeaux-700 text-lin-50 hover:bg-bordeaux-800 active:bg-bordeaux-900 shadow-[var(--shadow-minded)] hover:shadow-[var(--shadow-minded-hover)] active:shadow-[var(--shadow-card)] focus-visible:outline-bordeaux-700 disabled:bg-ardoise-900/10 disabled:text-ardoise-400 disabled:shadow-none",
  secondary:
    "bg-white text-ardoise-900 border border-lin-400 hover:border-ardoise-900 hover:bg-lin-50 focus-visible:outline-bordeaux-700 disabled:border-lin-200 disabled:bg-lin-50 disabled:text-ardoise-400",
  ghost:
    "bg-transparent text-ardoise-800 hover:bg-lin-100 hover:text-ardoise-900 border border-transparent focus-visible:outline-bordeaux-700 disabled:text-ardoise-400",
  brass:
    "bg-laiton-500 text-ardoise-900 hover:bg-laiton-400 active:bg-laiton-600 focus-visible:outline-laiton-700 font-bold disabled:bg-lin-200 disabled:text-ardoise-400",
  destructive:
    "bg-danger-600 text-white hover:bg-danger-700 focus-visible:outline-danger-700",
  link: "bg-transparent text-bordeaux-700 underline underline-offset-4 decoration-lin-400 hover:decoration-bordeaux-700 px-0 h-auto",
};

const sizes: Record<ButtonSize, string> = {
  sm: "h-11 px-4 text-small rounded-pill",
  md: "h-12 px-5 text-[0.9375rem] rounded-pill",
  lg: "h-14 px-7 text-base rounded-pill",
  xl: "h-14 px-8 text-base rounded-pill",
};

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  fullWidth?: boolean;
  iconLeft?: React.ReactNode;
  iconRight?: React.ReactNode;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { className, variant = "primary", size = "md", loading, fullWidth, iconLeft, iconRight, children, disabled, ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      className={cn(base, variants[variant], variant !== "link" && sizes[size], fullWidth && "w-full", className)}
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
) => cn(base, variants[variant], variant !== "link" && sizes[size], className);
