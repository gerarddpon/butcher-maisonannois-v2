/**
 * Le plan du compte — **la seule liste**.
 * ────────────────────────────────────────────────────────────────────────────
 * Le rail (bureau) et le tiroir (téléphone) sont deux rendus de ce fichier.
 *
 * Il vivait dans `shell.tsx`, et `portal-nav.tsx` en tenait une copie : deux
 * modèles qui avaient fini par diverger — libellés, URL et surtout ORDRE. Le
 * remettre dans la coque créait un cycle d'imports (`shell` → `portal-nav` →
 * `shell`), qui casse à l'exécution et non à la compilation. D'où ce module :
 * ni rendu, ni JSX, seulement des données et deux fonctions pures. Il n'importe
 * rien du portail, donc rien ne peut le faire dépendre de son lecteur.
 */
/* ACC-02 — la glose accompagne le terme du métier, elle ne le remplace
 * jamais. Trois entrées seulement portent un mot que tout le monde ne
 * comprend pas d'emblée ; « Arrhes », en revanche, n'est pas du jargon :
 * c'est le mot juste, celui du contrat. On ne le renomme pas en
 * « acompte » — C-06, la qualification juridique est une règle de la
 * maison. Les trois gloses sont celles déjà validées dans
 * `portal-nav.tsx` ; les deux listes doivent dire la même chose. */
import { Bell, Briefcase, CalendarRange, ChefHat, CreditCard, Eye, FileText, Heart,
  LayoutDashboard, MapPin, MessageSquareWarning, ShieldCheck, ShoppingBag, SlidersHorizontal, Star, Ticket, Wallet } from "lucide-react";

export type NavItem = {
  href: string;
  label: string;
  /** Ce que compte la pastille, au pluriel du contexte : « commandes en cours ». */
  countLabel?: string;
  /** Glose en langage courant — seulement pour les termes de métier. */
  gloss?: string;
  /** Repère visuel de l'entrée. Un plan de dix-sept lignes sans icônes est un
   *  mur de mots où l'œil ne retrouve pas deux fois la même ligne. */
  icon: typeof LayoutDashboard;
};

export type NavGroup = { id: string; label: string; items: NavItem[] };

/* La liste est exportée : `portal-nav.tsx` n'en tient plus de copie. Une
 * navigation, une source — le rail et le tiroir ne peuvent plus diverger. */
export const NAV_GROUPS: NavGroup[] = [
  /* ══ L'ORDRE DES CAPTURES, À LA LETTRE ═════════════════════════════════
   * Relevé sur `2.Mes-Commandes`, `12.Mes-Favoris`, `1.Tableau-de-bord`,
   * `9.Securite-et-acces`, `10.Vie-privee`, `8.Preferences-Atelier` — six
   * captures, un seul ordre, aucune exception :
   *
   *   VOS COMMANDES        Vue d'ensemble · Commandes · Abonnements · Mes avis
   *   PAIEMENTS ET DOCUMENTS  Factures · Paiements · Avoirs & consignes · Cagnotte
   *   VOS PRÉFÉRENCES      Préférences · Atelier · Favoris · Adresses · Notifications
   *   COMPTE ET AIDE       Sécurité & accès · Réclamations · Professionnel · Vie privée
   *
   * « Avoirs & consignes » et non « Arrhes & consignes » : c'est le libellé
   * des six captures. Les arrhes sont un cas particulier d'avoir, et la page
   * traite bien les deux.
   *
   * Ce que cet ordre NE contient pas, et qui était pourtant dans le rail :
   *   · « Compte et sécurité » figurait DEUX fois — en tête (anneau 1) et
   *     dans « Compte et aide ». La capture ne le montre qu'une fois, et à
   *     sa place logique : dans COMPTE ET AIDE.
   *   · « Suivre un retrait » — destination utile, mais ABSENTE de toutes les
   *     captures. Elle redevient ce qu'elle doit être : un lien depuis la
   *     page Commandes, pas une entrée de rail.
   *   · « Sécurité produit » (rappels) — même cas. Il est atteint par
   *     `/account/notifications` et par l'avis de rappel de la vue
   *     d'ensemble.
   */
  {
    id: "commandes",
    label: "Vos commandes",
    items: [
      { href: "/account", label: "Vue d'ensemble", icon: LayoutDashboard },
      { href: "/account/orders", label: "Commandes", countLabel: "en cours", icon: ShoppingBag },
      { href: "/account/subscriptions", label: "Abonnements", countLabel: "actifs", icon: CalendarRange },
      { href: "/account/reviews", label: "Mes avis", icon: Star },
    ],
  },
  {
    id: "argent",
    label: "Paiements et documents",
    items: [
      { href: "/account/documents", label: "Factures", countLabel: "disponibles", icon: FileText },
      { href: "/account/payments", label: "Paiements", icon: CreditCard },
      { href: "/account/deposits", label: "Avoirs & consignes", gloss: "avances et emballages", icon: Ticket },
      { href: "/account/wallet", label: "Cagnotte", gloss: "votre avoir", icon: Wallet },
    ],
  },
  {
    id: "preferences",
    label: "Vos préférences",
    items: [
      { href: "/account/preferences", label: "Préférences", icon: SlidersHorizontal },
      { href: "/account/butchery", label: "Atelier", gloss: "vos découpes habituelles", icon: ChefHat },
      { href: "/account/favourites", label: "Favoris", icon: Heart },
      { href: "/account/addresses", label: "Adresses", icon: MapPin },
      /* `countLabel` : la pastille dit « 3 non lus » par la voix des lecteurs
       * d'écran, le chiffre seul ne dit rien quand on l'entend. */
      { href: "/account/notifications", label: "Notifications", countLabel: "non lu", icon: Bell },
    ],
  },
  {
    id: "compte",
    label: "Compte et aide",
    items: [
      /* « Sécurité & accès » est le titre de la capture 9 ; le bandeau de la
       * page affiche le libellé du rail, les deux doivent coïncider. */
      { href: "/account/settings", label: "Sécurité & accès", icon: ShieldCheck },
      { href: "/account/support", label: "Réclamations", countLabel: "ouvertes", icon: MessageSquareWarning },
      { href: "/account/business", label: "Professionnel", icon: Briefcase },
      { href: "/account/privacy", label: "Vie privée", icon: Eye },
    ],
  },
];

/** Toutes les entrées, groupes confondus — l'ordre du document. */
export const ALL_ITEMS: NavItem[] = NAV_GROUPS.flatMap((group) => group.items);

/** L'entrée active est la plus longue qui préfixe le chemin (sous-pages incluses). */
export const activeHref = (pathname: string): string => {
  const matches = ALL_ITEMS.filter((item) => pathname === item.href || pathname.startsWith(`${item.href}/`));
  return matches.sort((a, b) => b.href.length - a.href.length)[0]?.href ?? "";
};
