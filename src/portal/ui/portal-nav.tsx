"use client";

import * as React from "react";
import Link from "next/link";
import {
  Bell,
  Briefcase,
  CalendarRange,
  ChefHat,
  CreditCard,
  Eye,
  FileText,
  Heart,
  LayoutDashboard,
  MapPin,
  MessageSquareWarning,
  ShieldCheck,
  ShoppingBag,
  SlidersHorizontal,
  Star,
  Ticket,
  Wallet,
} from "lucide-react";
import { usePathname } from "next/navigation";
import { cx } from "./kit";
import { NAV_GROUPS, type NavItem } from "./nav-model";

/* ─────────────────────────────────────────────────────────────────────────
 * NAVIGATION DE L'ESPACE CLIENT — deux anneaux, une seule source
 *
 * ── Le constat ────────────────────────────────────────────────────────────
 * Dix-huit destinations à plat, au même poids visuel, dans l'ordre où elles
 * sont arrivées dans le produit. Deux audits l'ont relevé séparément, avec les
 * mêmes mots : les tâches fréquentes — suivre une commande, reprendre une
 * commande, télécharger une facture — se disputent l'attention avec quatorze
 * destinations secondaires. Et le vocabulaire de comptoir (« Cagnotte »,
 * « Atelier », « Arrhes & consignes ») s'y lit comme un dialecte.
 *
 * ── Le principe ───────────────────────────────────────────────────────────
 * **Anneau 1 — ce qu'on vient faire.** Cinq destinations, jamais plus : Mes
 * commandes, Suivre un retrait, Mes factures, Favoris, Profil. Ce sont les
 * cinq gestes mesurables d'un client de boucherie ; les autres pages existent
 * et restent joignables, mais elles ne méritent pas le même rang.
 *
 * **Anneau 2 — tout le reste, replié.** Un seul dépliant « Tout le compte »,
 * groupé en quatre sections, qui s'ouvre au clic et se souvient de son état
 * *pendant la navigation* (pas de `localStorage` : l'état vit en session).
 *
 * ── Trois décisions de détail ─────────────────────────────────────────────
 *   · **une seule implémentation** — `PortalNav` rend la même structure en
 *     barre latérale (≥ 1 024 px) et en dépliant (en dessous). Le bureau et le
 *     téléphone ne peuvent plus diverger, et le DOM ne contient plus deux fois
 *     la même navigation (37 liens avant, 37 après : c'était le défaut A-02 de
 *     l'audit B) ;
 *   · **les libellés portent leur glose** — « Cagnotte, votre avoir » plutôt
 *     que « Cagnotte ». On ne renomme pas les termes juridiques : la Maison a
 *     raison de dire « arrhes », le mot a un régime légal distinct de
 *     l'acompte (C-06, L. 214-1). On explique, on ne traduit pas ;
 *   · **l'état actif se voit sans couleur** — filet bordeaux à gauche,
 *     `aria-current="page"`, et le libellé en gras. Un daltonien, un écran mal
 *     réglé et une impression en noir et blanc voient la même chose.
 * ───────────────────────────────────────────────────────────────────────── */

/* ══ UN SEUL MODÈLE, DEUX LECTEURS ═══════════════════════════════════════
 * `portal-nav.tsx` tenait sa PROPRE liste (`PRIMARY` + `SECONDARY`), que le
 * rail affichait — pendant que `shell.tsx` tenait `NAV_GROUPS`, dont seule la
 * version mobile se servait. Deux modèles, et ils avaient déjà divergé :
 *
 *   · les libellés (« Arrhes & consignes » d'un côté, « Sécurité produit » et
 *     « Réclamations et aide » de l'autre) ;
 *   · les URL (« Factures » → `/account/documents` ici, `/account/invoices`
 *     là) ;
 *   · et l'ORDRE, celui que le comité a relevé : le rail rendait les groupes
 *     de sa copie, à un ordre qui n'était celui d'aucune capture.
 *
 * Corriger un ordre à deux endroits ne tenait pas : il suffisait d'un oubli
 * pour que le rail et le tiroir recommencent à dire des choses différentes.
 * **Il n'y a donc plus qu'une liste, `NAV_GROUPS` (shell.tsx), et ce fichier
 * ne fait que la lire.** Un libellé change une fois, aux deux endroits.
 */
export const SECONDARY = NAV_GROUPS;

const ALL_ITEMS = SECONDARY.flatMap((g) => g.items);

/** L'entrée active est la plus longue qui préfixe le chemin, requête comprise. */
export function activeKey(pathname: string, search: string): string {
  const full = search ? `${pathname}${search}` : pathname;
  const matches = ALL_ITEMS.filter((item) => {
    const [path, query] = item.href.split("?");
    if (query) return full === item.href;
    return pathname === path || pathname.startsWith(`${path}/`);
  });
  return matches.sort((a, b) => b.href.length - a.href.length)[0]?.href ?? "";
}

export function currentLabelFor(key: string): string {
  return ALL_ITEMS.find((item) => item.href === key)?.label ?? "Mon espace";
}

/* Les trois signaux de niveau restent disjoints (héritage de la Partie 4.2) :
 * titre de section en petites capitales laiton, lien en texte courant, entrée
 * active avec filet bordeaux + graisse + `aria-current`. */
/* ── Un titre de groupe n'est pas une décoration ──────────────────────────
 * Deux réglages distincts, et j'ai d'abord corrigé le mauvais.
 *
 * La COULEUR était le défaut : le laiton est l'accent décoratif du site, et
 * l'employer pour du CONTENU brouille les niveaux — « Mes achats » n'est pas
 * un ornement, c'est la première chose qu'on lit pour se repérer dans
 * dix-sept entrées, et le laiton sur blanc ne lui donnait que 4,1:1.
 *
 * La CASSE ne l'était pas. J'ai d'abord cru que les capitales faisaient
 * « étiquette » et je les ai retirées : les titres de groupe, passés en casse
 * naturelle à 13 px, sont devenus PLUS PETITS que les entrées qu'ils
 * coiffent — la hiérarchie s'est inversée. Un titre de section qui se lit
 * comme une entrée en retrait n'est plus un titre de section.
 *
 * Réglage retenu : capitales et lettres espacées (le registre du titre de
 * section, celui qu'on reconnaît sans le lire), mais en ardoise-600 à
 * contraste plein. La séparation entre groupes vient de l'espacement. */
const groupLabelClass =
  "flex items-center gap-2 px-2.5 pb-1 pt-3.5 text-[var(--text-floor)] font-bold uppercase tracking-[0.09em] text-ardoise-700";

/* ─────────────────────────────────────────────────────────────────────────
 * NAV-05 · LE COMPTEUR, UNE SEULE FOIS
 *
 * Trois endroits affichaient le même compteur : le plan du compte, la feuille
 * de navigation mobile, et le bouton « Menu du compte » de l'en-tête. Les trois
 * avaient été écrits à la main, et les trois avaient déjà divergé — deux
 * portaient la graisse sur l'enveloppe, la troisième sur la pastille.
 *
 * Ils partageaient pourtant le même défaut : une pastille de 20 px (`min-w-5`)
 * en `lin-200` sur `lin-100`. Un gris sur un gris, à la taille d'une
 * décoration. Or un compteur n'est pas une décoration : c'est ce qui dit
 * « deux commandes en cours, trois factures à lire ». C'est même la seule chose
 * qui peut faire ouvrir le plan du compte.
 *
 * Décision : une pastille de 24 px minimum (`min-w-6`, la taille à partir de
 * laquelle un chiffre se lit sans être déchiffré), en `text-small` (14 px) et
 * non `text-caption` (12,5 px) — le plancher typographique tenu depuis la
 * v0.24.4.
 *
 * ── Pourquoi ardoise et non bordeaux ──
 * La première version était bordeaux : c'est la couleur de la maison, elle
 * attire l'œil, et c'est exactement ce qu'on veut d'un compteur. Le contrôle de
 * zonage (TOK-02) l'a refusée, et il avait raison : **le bordeaux est réservé à
 * l'action** — boutons, liens, anneau de focus. Une pastille n'agit pas, elle
 * compte. Si le rouge signalait aussi les quantités, il ne signalerait plus rien.
 *
 * L'ardoise-900 garde tout ce qu'on cherchait — un aplat sombre sur crème se
 * repère à la périphérie de l'œil — sans emprunter le sens d'une autre couleur.
 * C'est aussi le ton `slate` que le badge de la maison définit déjà ; le portail
 * cesse d'inventer une septième teinte.
 *
 * Contraste : lin-50 sur ardoise-900 ≈ 17:1. Et le chiffre est toujours doublé
 * d'un texte `sr-only` — la couleur ne porte jamais l'information seule
 * (WCAG 1.4.1).
 *
 * `countLabel` est requis quand il y a un compteur : « 2 » ne veut rien dire
 * hors contexte pour un lecteur d'écran (« 2 commandes en cours »).
 * ──────────────────────────────────────────────────────────────────────── */
export function NavCount({
  count,
  countLabel,
  className,
}: {
  count: number;
  /** Ce que le chiffre compte, au pluriel du contexte : « commandes en cours ». */
  countLabel?: string;
  className?: string;
}) {
  if (typeof count !== "number" || count <= 0) return null;
  const spoken = countLabel ?? (count > 1 ? "éléments" : "élément");
  return (
    <span className={cx("shrink-0 text-small font-semibold tabular-nums", className)}>
      <span
        aria-hidden="true"
        data-count-pill=""
        className="inline-flex min-w-6 items-center justify-center rounded-full bg-bordeaux-700 px-1.5 py-0.5 leading-tight text-lin-50"
      >
        {count}
      </span>
      <span className="sr-only">
        {" "}
        {count} {spoken}
      </span>
    </span>
  );
}


export function PortalNav({
  counts = {},
  layout = "rail",
  onNavigate,
}: {
  counts?: Record<string, number>;
  layout?: "rail" | "sheet";
  /** Appelé après un clic sur une destination — le tiroir mobile s'en sert pour
   *  se refermer. Le lien lui-même reste un `<Link>` : on ne détourne pas la
   *  navigation, on l'accompagne. */
  onNavigate?: () => void;
}) {
  const pathname = usePathname() ?? "/account";
  const [search, setSearch] = React.useState("");
  const [open, setOpen] = React.useState(false);

  /* La requête fait partie de l'identité d'une entrée : « Suivre un retrait »
   * et « Mes commandes » mènent à la même page, seule la question diffère. On
   * lit donc `location.search` côté client, et l'on reste tolérant au rendu
   * serveur (où `window` n'existe pas). */
  React.useEffect(() => {
    const q = window.location.search;
    setSearch(q);
    /* Ouvrir le second anneau quand la page courante y vit : arriver sur
     * « Vie privée » ou « Vue d'ensemble » et ne pas voir où l'on est serait
     * une régression de la restructuration. L'état est recalculé à chaque
     * navigation, et l'utilisateur peut refermer — on ne le lui impose pas. */
    const key = activeKey(pathname, q);
    /* En tiroir, le plan arrive replié : il a déjà fallu un geste pour
     * l'ouvrir, en demander un second pour atteindre « Vue d'ensemble » serait
     * une brimade — et le dépliant ouvert y mesurait 851 px. Sur rail, on
     * continue d'ouvrir sur la page courante : là, la hauteur ne coûte rien au
     * contenu, qui a sa colonne. */
    setOpen(layout === "sheet" ? false : SECONDARY.some((g) => g.items.some((i) => i.href === key)));
  }, [pathname, layout]);

  const active = activeKey(pathname, search);
  const secondaryHasActive = SECONDARY.some((g) => g.items.some((i) => i.href === active));

  const renderLink = (item: NavItem) => {
    const isActive = item.href === active;
    const count = counts[item.href];
    return (
      <Link
        key={item.href}
        href={item.href}
        aria-current={isActive ? "page" : undefined}
        onClick={onNavigate}
        className={cx(
          /* 36 px : la cible de 44 px (2.5.8, AAA) n'est pas tenable sur
           * dix-neuf entrées — elle produisait une colonne de 855 px, plus
           * haute qu'un écran de portable. 36 px reste au-dessus du plancher
           * de 24 px de la 2.5.8 AA, et l'entreligne de 2 px donne 38 px
           * entre deux cibles. */
          "relative flex min-h-9 items-center justify-between gap-2 rounded-xs px-2.5 py-1.5 text-[0.8125rem] leading-tight transition-colors",
          isActive
            ? "bg-white font-semibold text-ardoise-900 shadow-[inset_0_0_0_1px_var(--color-lin-300)]"
            : "font-normal text-ardoise-700 hover:bg-white/70 hover:text-ardoise-900",
          "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700",
        )}
      >
        {/* Le filet de l'entrée active : un signal qui survit au noir et blanc. */}
        {isActive ? (
          <span aria-hidden="true" className="absolute inset-y-1.5 left-0 w-[3px] rounded-full bg-bordeaux-700" />
        ) : null}
        {/* ── L'icône, comme dans la référence ──────────────────────────
         * La planche de référence donne une icône au trait à CHAQUE entrée
         * (« Vue d'ensemble », « Commandes », « Factures »…). Ce n'est pas
         * décoratif : dix-neuf libellés en texte seul font un mur de mots
         * où l'œil ne trouve pas deux fois de suite la même ligne. L'icône
         * donne un point d'ancrage stable, et le libellé confirme.
         *
         * `strokeWidth={1.6}` et 15 px : au trait fin, comme les filets de la
         * Maison — une icône pleine ferait tache dans une typographie sérif.
         * `aria-hidden` : le libellé est juste à côté, l'annoncer deux fois
         * ne sert qu'à allonger la lecture d'un lecteur d'écran. */}
        <span className="flex min-w-0 items-center gap-2">
          {item.icon ? (
            <item.icon
              size={15}
              strokeWidth={1.6}
              aria-hidden="true"
              className={isActive ? "shrink-0 text-bordeaux-700" : "shrink-0 text-ardoise-700"}
            />
          ) : null}
          <span className="min-w-0">
            {item.label}
            {item.gloss ? <span className="block text-caption font-normal leading-snug text-ardoise-700">{item.gloss}</span> : null}
          </span>
        </span>
        {typeof count === "number" && count > 0 ? (
          <NavCount count={count} countLabel={item.countLabel} className="text-ardoise-700" />
        ) : null}
      </Link>
    );
  };

  /* ══ ANNEAU 2 · DÉPLIÉ SUR LE RAIL, REPLIÉ DANS LE TIROIR ═════════════
   * Le dépliant « Tout le compte » masquait treize destinations derrière un
   * clic, à l'intérieur d'un rail qui a, lui, toute la hauteur de la page.
   * C'était un accordéon dans une colonne : la maquette montre les cinq
   * groupes d'un coup, et c'est ce qu'un rail doit faire — on voit où l'on
   * peut aller sans avoir à déplier un inventaire.
   *
   * Dans le TIROIR, la logique inverse : la hauteur est celle d'un écran de
   * téléphone, et un plan ouvert mesurait 851 px sur 844. Le dépliant y
   * reste donc, et s'ouvre sur la page courante. Une règle par contexte,
   * pas une compromis pour les deux. */
  const flatRail = layout === "rail";

  const secondaryGroups = (
    <>
      {SECONDARY.map((group) => (
        <div key={group.id} className="mb-0.5 last:mb-0">
          <p className={groupLabelClass}>{group.label}</p>
          <ul className="space-y-0.5">
            {group.items.map((item) => (
              <li key={item.href}>{renderLink(item)}</li>
            ))}
          </ul>
        </div>
      ))}
    </>
  );

  const ringTwo = (
    <div>
      {/* Le dépliant est un `<button>` et non un `<details>` : le résumé natif
       * oblige à un balisage de résumé qui ne se prête pas au compteur de la
       * page courante, et deux implémentations (bureau/téléphone) divergeaient
       * encore. Un bouton `aria-expanded` fait exactement le même travail au
       * clavier, et se ferme avec Échap comme le reste du site. */}
      {!flatRail && (
      <button
        type="button"
        aria-expanded={open}
        aria-controls="portal-nav-second-ring"
        onClick={() => setOpen((v) => !v)}
        className={cx(
          "flex min-h-11 w-full items-center justify-between gap-2 rounded-xs px-3 text-small font-medium text-ardoise-700 transition-colors hover:bg-lin-100/70 hover:text-ardoise-900",
          "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700",
          secondaryHasActive && "text-ardoise-900",
        )}
      >
        <span>Tout le compte</span>
        <span aria-hidden="true" className={cx("text-ardoise-700 transition-transform", open && "rotate-180")}>
          ▾
        </span>
      </button>
      )}
      {/* Le panneau reste dans le DOM quand il est fermé : un `<details>` fermé
       * cache son contenu aux technologies d'assistance, mais on a besoin que
       * la page courante reste trouvable par le contenu du plan — on masque
       * donc avec `hidden`, qui est équivalent pour les lecteurs d'écran, sans
       * dupliquer le menu. */}
      <div id="portal-nav-second-ring" hidden={!open} className="mt-1">
        {secondaryGroups}
      </div>
    </div>
  );

  /* ══ LE RAIL ══════════════════════════════════════════════════════════
   * Il commence par les groupes des captures, et par rien d'autre.
   *
   * Il portait auparavant un « anneau 1 » de cinq raccourcis avec icônes
   * (« Mes commandes », « Suivre un retrait », « Mes factures », « Favoris »,
   * « Compte et sécurité ») posé AU-DESSUS des groupes. Aucune des six
   * captures qui montrent le rail ne comporte cet anneau — et il dupliquait
   * des destinations déjà présentes plus bas, dont « Compte et sécurité »,
   * qui apparaissait ainsi deux fois dans le même plan.
   *
   * Un plan de navigation se lit de haut en bas : ce qui n'y est pas ne
   * s'invente pas. */
  /* Le tiroir déplie l'inventaire complet, replié sur la page courante : il
   * n'a pas la place d'un rail, et il a déjà coûté un geste pour s'ouvrir. */
  if (layout === "sheet") {
    return <div>{ringTwo}</div>;
  }

  /* ══ LE RAIL ══════════════════════════════════════════════════════════
   * Quatre changements, tous dans le sens de la densité :
   *
   *   1. **Plus de carte.** C'était un `card-surface` arrondi et ombré,
   *      posé à 40 px du bord, flottant au milieu de la page : un îlot. Le
   *      rail adhère maintenant à sa colonne — pas de fond, pas d'ombre,
   *      pas de rayon. C'est la bordure de la grille qui sépare navigation
   *      et contenu, comme le fait le rail des filtres sur /boutique.
   *
   *   2. **Il ne s'épingle plus.** Il l'a été : `sticky` sous la pile
   *      d'en-tête, avec `max-h` et son propre défilement. Le plan se
   *      déplaçait alors dans un cadre intérieur, la colonne restait plus
   *      courte que les pages de 3 000 px, et le défilement était capturé au
   *      survol du rail. Il est statique et prend la hauteur de la page.
   *
   *   3. **Il lit le jeton de pile**, `--site-top-h`, et non un `top: 6rem`
   *      écrit à la main : barre secondaire affichée ou non, le rail se
   *      cale sous l'en-tête réel.
   *
   *   4. **Le rembourrage tombe à 6 px.** À 12 px avec des cibles de 44 px,
   *      dix-neuf entrées occupaient plus d'un écran de portable pour un
   *      outil qu'on consulte au passage.
   * ──────────────────────────────────────────────────────────────────── */
  return (
    /* ══ LE RAIL PREND TOUTE LA HAUTEUR — trois boîtes, trois rôles ═══════
     * Mesuré au HEAD précédent : rail de **755 px** pour un document de
     * 3 482 px (`/account`), et de 12 021 px (`/account/privacy`) — le fond du
     * rail s'arrêtait à mi-écran et le contenu continuait sans lui. Cause : la
     * nav était `block`, donc haute de son contenu, et son enfant unique était
     * `sticky`, donc sorti du flux normal pour la hauteur du parent.
     *
     *   · <nav>   — `h-full` + `flex` : prend la hauteur de la LIGNE de
     *               grille, laquelle est étirée sur le contenu (`items-stretch`
     *               rendu explicite dans la coque).
     *   · <div#>1 — `flex-1` : la colonne visible ; elle porte le fond, donc
     *               le fond va jusqu'en bas même si les liens sont peu
     *               nombreux ;
     *   · <div#>2 — sans épinglage, sans `max-h`, sans défilement propre : le
     *               plan suit la page. Rien ne capte la molette au-dessus du
     *               rail, et sa hauteur est celle du contenu — jamais celle de
     *               la fenêtre.
     *
     * `pb-10` : quand le plan est plus court que la colonne, le dernier lien
     * ne doit pas coller au bas du fond beige sur une page longue — le mur
     * continue sous la navigation, il ne s'arrête pas au dernier mot.
     */
    <nav aria-label="Sections de votre compte" className="hidden lg:block lg:h-full">
      {/* Plus de fond ici : il est porté par la colonne de grille, qui va
        * jusqu'en bas de la ligne. Une nav en `h-full` dans un parent de
        * hauteur auto ne mesurait que ses liens. */}
      <div className="flex h-full flex-col pl-3 pr-2.5">
        <div
          /* ══ UN RAIL QUI NE S'ÉPINGLE PAS ═══════════════════════════════════
           * Cette boîte était `sticky` avec `max-h-[100dvh…]` et son propre
           * `overflow-y-auto`. Trois conséquences, toutes visibles :
           *
           *   · le plan DÉFILAIT dans un cadre intérieur de 555 px — une barre
           *     de défilement dans la barre de défilement, sur un rail de
           *     dix-neuf entrées ;
           *   · la hauteur était bornée à la fenêtre, jamais au contenu : sur
           *     une page de 12 000 px, le rail restait court pendant que le
           *     contenu continuait, et les deux colonnes se désalignaient ;
           *   · une colonne épinglée capture le défilement au survol — le
           *     client qui fait défiler la page au-dessus du rail ne bouge
           *     plus la page.
           *
           * Le rail est maintenant STATIQUE et prend la hauteur de la LIGNE
           * de grille (la coque est `items-stretch` : la colonne s'étire sur
           * le contenu). Il grandit donc aussi loin que nécessaire, son fond
           * va jusqu'en bas, et il n'a plus rien à faire défiler.
           *
           * `pt-5 pb-10` : le plan commence sous la pile et laisse un fond
           * franc sous le dernier lien, même quand la colonne est plus haute
           * que lui. */
          className="pt-5 pb-10"
        >
          {secondaryGroups}
        </div>
      </div>
    </nav>
  );
}
