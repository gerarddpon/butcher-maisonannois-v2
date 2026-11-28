import * as React from "react";

/* Jeu d'icônes maison — trait de 1,5 px, angles francs, accent laiton possible.
 * Chaque icône est décorative (aria-hidden) : le sens est porté par le texte. */

type IconProps = React.SVGProps<SVGSVGElement> & { size?: number };

const base = (size: number): React.SVGProps<SVGSVGElement> => ({
  width: size,
  height: size,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.5,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
  focusable: false,
});

export const IconOrigin = ({ size = 20, ...p }: IconProps) => (
  <svg {...base(size)} {...p}><path d="M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11Z" /><circle cx="12" cy="10" r="2.5" /></svg>
);

export const IconBreed = ({ size = 20, ...p }: IconProps) => (
  <svg {...base(size)} {...p}><path d="M4 12c0-3 2.2-5.5 5-5.5h6c2.8 0 5 2.5 5 5.5s-2.2 5.5-5 5.5H9c-2.8 0-5-2.5-5-5.5Z" /><path d="M8 6.5C7 5 5.5 4.5 4 5m16 1c-1-1.5-2.5-2-4-1.5" /><circle cx="16" cy="11" r="1" fill="currentColor" stroke="none" /></svg>
);

export const IconAging = ({ size = 20, ...p }: IconProps) => (
  <svg {...base(size)} {...p}><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></svg>
);

export const IconMarbling = ({ size = 20, ...p }: IconProps) => (
  <svg {...base(size)} {...p}><path d="M3.5 8.5c3-2 5 2 8.5 0s5 2 8.5 0M3.5 12.5c3-2 5 2 8.5 0s5 2 8.5 0M3.5 16.5c3-2 5 2 8.5 0s5 2 8.5 0" /></svg>
);

/** Téléchargement — flèche vers un bac ouvert. Une action qui produit un
 *  fichier se reconnaît à ce trait avant de lire son libellé (« (PDF) » à la
 *  fin d'un bouton se lit après le geste). */
export const IconDownload = ({ size = 20, ...p }: IconProps) => (
  <svg {...base(size)} {...p}><path d="M12 3.5v10.5m0 0 3.5-3.5M12 14l-3.5-3.5" /><path d="M4.5 16.5v2A2 2 0 0 0 6.5 20.5h11a2 2 0 0 0 2-2v-2" /></svg>
);

export const IconGrill = ({ size = 20, ...p }: IconProps) => (
  <svg {...base(size)} {...p}><rect x="3.5" y="9" width="17" height="11" rx="1.5" /><path d="M8 9V4.5M12 9V4.5M16 9V4.5M6 14.5h12" /></svg>
);

export const IconGuests = ({ size = 20, ...p }: IconProps) => (
  <svg {...base(size)} {...p}><circle cx="9" cy="8" r="3" /><path d="M3.5 20c0-3 2.5-5.5 5.5-5.5s5.5 2.5 5.5 5.5" /><circle cx="17" cy="9" r="2.2" /><path d="M15.5 14.6c2.6-.2 5 1.9 5 4.4" /></svg>
);

export const IconColdChain = ({ size = 20, ...p }: IconProps) => (
  <svg {...base(size)} {...p}><path d="M12 3v18M5 6.5l14 11M19 6.5l-14 11" /><path d="M12 6.5 9.5 4.5M12 6.5l2.5-2M12 17.5 9.5 19.5M12 17.5l2.5 2" /></svg>
);

export const IconPickup = ({ size = 20, ...p }: IconProps) => (
  <svg {...base(size)} {...p}><path d="M4 9.5 12 4l8 5.5V20H4V9.5Z" /><path d="M9.5 20v-5.5h5V20" /></svg>
);

export const IconDelivery = ({ size = 20, ...p }: IconProps) => (
  <svg {...base(size)} {...p}><path d="M2.5 7.5h10v9h-10z" /><path d="M12.5 11h4l3 3v2.5h-7z" /><circle cx="6.5" cy="18" r="1.8" /><circle cx="16.5" cy="18" r="1.8" /></svg>
);

/**
 * Balance à fléau — le symbole du **pesage**, pas celui d'une balance de
 * cuisine électronique.
 *
 * La version précédente dessinait un boîtier rectangulaire avec un cadran :
 * lue à 20 px, elle ressemblait à une caisse ou à un écran. Une balance à
 * fléau est reconnaissable à trois traits — le pied, le bras, les deux
 * plateaux — et c'est exactement la promesse de la maison : « ±5 %, la Maison
 * absorbe l'écart », c'est-à-dire l'équilibre entre le poids annoncé et le
 * poids réel.
 *
 * Trait 1,5 px, 24 × 24, `currentColor` : le jeu maison, inchangé.
 */
export const IconScale = ({ size = 20, ...p }: IconProps) => (
  <svg {...base(size)} {...p}>
    <path d="M12 4.5v13.5" />
    <path d="M6.5 20h11" />
    <path d="M12 6.5 4.5 9M12 6.5 19.5 9" />
    <path d="M2 14.5a3 3 0 0 0 5 0L4.5 9Z" />
    <path d="M17 14.5a3 3 0 0 0 5 0L19.5 9Z" />
  </svg>
);

export const IconScissors = ({ size = 20, ...p }: IconProps) => (
  <svg {...base(size)} {...p}><circle cx="6.5" cy="17" r="2.5" /><circle cx="6.5" cy="7" r="2.5" /><path d="M8.4 8.7 20 17M8.4 15.3 20 7" /></svg>
);

export const IconLeaf = ({ size = 20, ...p }: IconProps) => (
  <svg {...base(size)} {...p}><path d="M20 4c-9 0-15 4.5-15 11 0 2 .7 3.7 1.8 5C8 17 12 13 18 10.5c-5 3.5-8 7-9.2 10.4" /></svg>
);

export const IconBag = ({ size = 20, ...p }: IconProps) => (
  <svg {...base(size)} {...p}><path d="M5 7.5h14l-1.2 12.5H6.2L5 7.5Z" /><path d="M9 7.5V6a3 3 0 0 1 6 0v1.5" /></svg>
);

export const IconSearch = ({ size = 20, ...p }: IconProps) => (
  <svg {...base(size)} {...p}><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></svg>
);

export const IconAccount = ({ size = 20, ...p }: IconProps) => (
  <svg {...base(size)} {...p}><circle cx="12" cy="8.5" r="3.5" /><path d="M5 20c0-3.6 3.1-6.5 7-6.5s7 2.9 7 6.5" /></svg>
);

export const IconHeart = ({ size = 20, filled = false, ...p }: IconProps & { filled?: boolean }) => (
  <svg {...base(size)} {...p} fill={filled ? "currentColor" : "none"}>
    <path d="M12 20s-7.5-4.7-7.5-9.6A4.4 4.4 0 0 1 12 7.4a4.4 4.4 0 0 1 7.5 3C19.5 15.3 12 20 12 20Z" />
  </svg>
);

export const IconClock = ({ size = 20, ...p }: IconProps) => (
  <svg {...base(size)} {...p}><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3.2 2" /></svg>
);

export const IconCheck = ({ size = 20, ...p }: IconProps) => (
  <svg {...base(size)} {...p}><path d="m4.5 12.5 5 5 10-11" /></svg>
);

export const IconArrow = ({ size = 20, ...p }: IconProps) => (
  <svg {...base(size)} {...p}><path d="M4 12h16M14 6l6 6-6 6" /></svg>
);

export const IconPhone = ({ size = 20, ...p }: IconProps) => (
  <svg {...base(size)} {...p}><path d="M6.5 3.5h3l1.5 4-2 1.5c.8 2.5 2.5 4.2 5 5l1.5-2 4 1.5v3c0 1.4-1.1 2.5-2.5 2.5C10 19 5 14 4 6a2.5 2.5 0 0 1 2.5-2.5Z" /></svg>
);

export const IconLock = ({ size = 20, ...p }: IconProps) => (
  <svg {...base(size)} {...p}><rect x="5" y="10.5" width="14" height="9.5" rx="1.5" /><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" /></svg>
);

export const IconAlert = ({ size = 20, ...p }: IconProps) => (
  <svg {...base(size)} {...p}><path d="M12 4 21 20H3L12 4Z" /><path d="M12 10v4.5M12 17.2v.1" /></svg>
);

export const IconInfo = ({ size = 20, ...p }: IconProps) => (
  <svg {...base(size)} {...p}><circle cx="12" cy="12" r="8.5" /><path d="M12 11v5.5M12 7.8v.1" /></svg>
);

export const IconChevron = ({ size = 20, ...p }: IconProps) => (
  <svg {...base(size)} {...p}><path d="m8 5 7 7-7 7" /></svg>
);

export const IconStar = ({ size = 20, ...p }: IconProps & { filled?: boolean }) => (
  <svg {...base(size)} {...p}><path d="m12 3.5 2.7 5.6 6.1.8-4.5 4.2 1.2 6-5.5-3-5.5 3 1.2-6L3.2 9.9l6.1-.8L12 3.5Z" /></svg>
);

/** Règle graduée — sert de repère d'échelle sur les photos de pièces. */
export const IconRuler = ({ size = 20, ...p }: IconProps) => (
  <svg {...base(size)} {...p}>
    <rect x="2.5" y="8" width="19" height="8" rx="1.5" />
    <path d="M6.5 8v3M10 8v4M13.5 8v3M17 8v4" />
  </svg>
);

/**
 * Cadre de visée — le « scanner » du champ numéro de commande (capture 17).
 *
 * La capture place, **dans** le champ, un petit carré à coins de repérage :
 * c'est le signal qu'on peut viser le QR du ticket au lieu de recopier un
 * numéro. On dessine le repère, pas un appareil photo : quatre coins et une
 * trame de points, lisibles à 16 px.
 */
export const IconScan = ({ size = 20, ...p }: IconProps) => (
  <svg {...base(size)} {...p}>
    <path d="M3.5 8V5a1.5 1.5 0 0 1 1.5-1.5h3M16 3.5h3A1.5 1.5 0 0 1 20.5 5v3M20.5 16v3a1.5 1.5 0 0 1-1.5 1.5h-3M8 20.5H5A1.5 1.5 0 0 1 3.5 19v-3" />
    <path d="M9 9h1.5v1.5H9zM13.5 9H15v1.5h-1.5zM9 13.5h1.5V15H9zM13.5 13.5H15V15h-1.5z" strokeWidth={1.2} />
  </svg>
);
