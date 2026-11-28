import localFont from "next/font/local";

/**
 * Chargement optimisé des polices auto-hébergées via `next/font/local`.
 * Remplace les règles `@font-face` CSS manuelles pour garantir :
 *   - le préchargement automatique des polices critiques (LCP/CLS zéro décalage)
 *   - la séparation des rôles vitrine (Fraunces + Inter) et portail (Plus Jakarta + DejaVu).
 */
export const fraunces = localFont({
  src: "../../public/fonts/fraunces-variable.woff2",
  weight: "400 700",
  style: "normal",
  display: "swap",
  variable: "--font-fraunces",
});

export const inter = localFont({
  src: "../../public/fonts/inter-normal-400700.woff2",
  weight: "400 700",
  style: "normal",
  display: "swap",
  variable: "--font-inter",
});

export const plusJakartaSans = localFont({
  src: [
    { path: "../../public/fonts/plus-jakarta-sans-latin-wght-normal.woff2", weight: "200 800", style: "normal" },
    { path: "../../public/fonts/plus-jakarta-sans-latin-ext-wght-normal.woff2", weight: "200 800", style: "normal" },
  ],
  display: "swap",
  variable: "--font-plus-jakarta",
  preload: false,
});

export const dejavuSans = localFont({
  src: [
    { path: "../../public/fonts/dejavu-sans-latin-400.ttf", weight: "400", style: "normal" },
    { path: "../../public/fonts/dejavu-sans-latin-700.ttf", weight: "700", style: "normal" },
  ],
  display: "swap",
  variable: "--font-dejavu",
  preload: false,
});

export const fontVariablesClassName = [
  fraunces.variable,
  inter.variable,
  plusJakartaSans.variable,
  dejavuSans.variable,
].join(" ");
