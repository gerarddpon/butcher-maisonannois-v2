/** Structure de navigation — configuration, pas de contenu métier.
 *  Les rayons, eux, viennent du service catalogue (donc du back-office). */

export type NavLink = {
  /** Libellé réduit, pour les largeurs où la bande de navigation est étroite. */
  shortLabel?: string; label: string; href: string; description?: string };

export const MAIN_NAV: NavLink[] = [
  /* Deux entrées, deux choses. Avant, « La Boutique » (le catalogue) et
   * « Nos Boutiques » (les trois comptoirs) différaient d'un article : personne
   * ne pouvait deviner laquelle menait aux horaires. Le libellé garde le mot de
   * la maison, mais chaque entrée annonce ce qu'elle contient. */
  {
    label: "Le comptoir",
    shortLabel: "Comptoir",
    href: "/boutique",
    description: "Les pièces, les prix au kilo et la commande.",
  },
  /* Partie 3.1 — « Suivre ma commande » entre dans la navigation principale.
   * Le lien existait déjà dans le pied de page, le menu ☰ et la page de
   * confirmation ; il manquait là où on le cherche quand on a une commande en
   * cours. Libellé réduit à « Suivre » là où la bande est étroite, comme
   * « Méchoui » : le libellé complet reste en `title` et dans le menu ☰. */
  { label: "Suivre ma commande", shortLabel: "Suivre", href: "/track", description: "Où en est ma commande, et son créneau." },
  /* ── « Devis » n'est pas un RAYON ────────────────────────────────────────
   * L'entrée s'appelait « Méchoui & Réceptions » et menait à
   * `/boutique/mechoui`, c'est-à-dire à un rayon : une liste de pièces à
   * parcourir. Or ce qu'on vient y chercher n'est pas une pièce, c'est un
   * DEVIS — une date, un nombre de convives, un rappel. Un rayon ne sait pas
   * faire cela.
   *
   * L'entrée mène donc à `/devis`, la page de demande. Elle garde sa place
   * dans la bande (c'est une demande fréquente, et sa visibilité est un
   * argument commercial), mais elle est traitée visuellement comme une
   * ACTION et non comme une catégorie — voir `MainNavLink` dans
   * `site-header.tsx` : même cible, ton bordeaux, et un chevron de sortie.
   *
   * Le rayon `/boutique/mechoui` continue d'exister : ses pièces sont
   * commandables, il est référencé, et des liens pointent vers lui. */
  {
    label: "Devis",
    shortLabel: "Devis",
    href: "/devis",
    description: "Méchouis et grandes tables : rappel sous 2 h ouvrées.",
  },
  { label: "Aide pour les quantités", shortLabel: "Les quantités", href: "/conseiller-repas" },
  /* Le libellé demandé est « A propos », sans accent — on l'emploie tel quel.
   * La forme accentuée serait plus correcte en français ; la consigne
   * explicite prime, et un libellé de navigation n'est pas une phrase.
   * `Suggestion:` si la Maison préfère « À propos », c'est une ligne à
   * changer ici et nulle part ailleurs — le reste du site lit `MAIN_NAV`. */
  { label: "A propos", shortLabel: "A propos", href: "/notre-maison" },
  {
    label: "Ma boutique",
    shortLabel: "Ma boutique",
    href: "/boutiques",
    description: "L'adresse, les horaires et le retrait.",
  },
  { label: "Livraison & Retrait", href: "/livraison-retrait" },
];

export const SECONDARY_NAV: NavLink[] = [
  { label: "Avis clients", href: "/avis" },
  { label: "FAQ", href: "/faq" },
  { label: "Allergènes & Origines", href: "/allergenes-origines" },
];

export const LEGAL_NAV: NavLink[] = [
  { label: "Mentions légales", href: "/mentions-legales" },
  { label: "Conditions générales de vente", href: "/cgv" },
  { label: "Politique de confidentialité", href: "/confidentialite" },
  { label: "Cookies", href: "/cookies" },
];

/* `ACCOUNT_NAV` a été retiré (Vague 4). Il listait cinq adresses sous
 * `/compte`, dont **trois n'ont jamais eu de page** (`/profil`, `/adresses`,
 * `/preferences`) : un lien mort qui traînait depuis l'origine. Aucun composant
 * ne le lisait — vérifié : zéro consommateur. Les cinq destinations vivent
 * désormais dans la barre latérale de `/account` (`portal/ui/shell.tsx`), qui
 * est la seule source de navigation de l'espace client. */

/** Suggestions de recherche par découpe et par recette — la recherche
 *  « intelligente » du cahier des charges (« bourguignon » → paleron, joue). */
export const SEARCH_SUGGESTIONS: { term: string; suggestion: string; slugs: string[] }[] = [
  { term: "bourguignon", suggestion: "Pour un bœuf bourguignon, demandez du paleron ou de la joue : ce sont les morceaux qui fondent.", slugs: ["cote-de-boeuf-maturee-28-jours", "filet-de-boeuf-charolais"] },
  { term: "barbecue", suggestion: "Pour le barbecue : entrecôte, magret, merguez de canard et brochettes de volaille.", slugs: ["colis-barbecue-6-personnes", "merguez-canard"] },
  { term: "mechoui", suggestion: "Méchoui : agneau entier, demi ou quart, préparé 72 h à l'avance.", slugs: ["agneau-entier-mechoui"] },
  { term: "rote", suggestion: "Pour un rôti : filet de bœuf, rôti de veau ficelé, gigot raccourci.", slugs: ["filet-de-boeuf-charolais", "roti-de-veau-fermier"] },
  { term: "wagyu", suggestion: "Wagyu BMS 11 : à réserver, très peu de pièces par semaine.", slugs: ["entrecote-wagyu-bms-11"] },
  { term: "canard", suggestion: "Canard : magret levé main, confit de la maison, gésiers et rillettes.", slugs: ["magret-canard-sud-ouest", "confit-canard-du-sud-ouest"] },
  { term: "confit", suggestion: "Confit de canard : cuisses confites 8 h, prêtes à réchauffer.", slugs: ["confit-canard-du-sud-ouest", "gesiers-canard-confits"] },
  { term: "magret", suggestion: "Magret : IGP du Gers, gras de couverture conservé ou paré.", slugs: ["magret-canard-sud-ouest"] },
];
