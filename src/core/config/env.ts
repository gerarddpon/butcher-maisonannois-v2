/**
 * Configuration système — lue exclusivement depuis les variables d'environnement.
 * Aucune URL, aucun identifiant, aucune valeur commerciale n'est écrite en dur
 * dans les composants.
 *
 * ═══════════════════════════════════════════════════════════════════════════
 * RÈGLE ABSOLUE — POURQUOI CHAQUE ACCÈS EST ÉCRIT EN LITTÉRAL
 * ═══════════════════════════════════════════════════════════════════════════
 * Ce module est importé par des composants **serveur ET client** (l'en-tête,
 * le pied de page, les cartes produit, les drapeaux d'affichage).
 *
 * Next ne remplace, dans le bundle navigateur, que les accès **littéraux** du
 * type `process.env.NEXT_PUBLIC_X`. Toute autre forme — `process.env[key]`,
 * `process.env.X` sans préfixe `NEXT_PUBLIC_` — traverse la compilation et
 * s'exécute dans un navigateur où `process.env` est un objet vide.
 *
 * Conséquence mesurée, et c'est le défaut n° 12 (`#418`) : la fonction
 * `read("NEXT_PUBLIC_DATA_SOURCE", "mock")` ci-dessous lisait `undefined` côté
 * client, retombait sur « mock », et le drapeau `useServerApi` valait `false`
 * au navigateur … pour toute valeur autre que le défaut. Vérification faite
 * dans le bundle livré (`chunks/21-…js`, `6882-…js`, `7587-…js`) : les trois
 * accès `r.env.NEXT_PUBLIC_USE_SERVER_API_INSTEAD_LOCAL_SERVER`,
 * `r.env.USE_SERVER_API_INSTEAD_LOCAL_SERVER` et `a("NEXT_PUBLIC_DATA_SOURCE")`
 * s'y trouvaient **non substitués**. Serveur et client ne lisaient donc pas la
 * même configuration, et React refusait le document (`#418`).
 *
 * D'où la forme de ce fichier : une entrée littérale par variable, regroupées
 * dans `RAW` — le seul endroit du module où `process.env` soit nommé. Les
 * deux échappatoires historiques (`read` par clé calculée, `readNumber` par
 * clé calculée) sont supprimées : elles ne pouvaient pas fonctionner côté
 * navigateur, et leur disponibilité invitait à réintroduire le défaut.
 */

/** Tout ce que ce module sait de l'environnement, lu EN LITTÉRAL.
 *  `undefined` = variable absente ; la valeur par défaut est décidée plus bas,
 *  au même endroit que la règle qui l'explique. */
type RawEnv = {
  NEXT_PUBLIC_DATA_SOURCE: string | undefined;
  NEXT_PUBLIC_API_BASE_URL: string | undefined;
  NEXT_PUBLIC_API_TIMEOUT_MS: string | undefined;
  NEXT_PUBLIC_ENV_NAME: string | undefined;
  NEXT_PUBLIC_BRAND_NAME: string | undefined;
  NEXT_PUBLIC_BRAND_SIGNATURE: string | undefined;
  NEXT_PUBLIC_BRAND_SINCE: string | undefined;
  NEXT_PUBLIC_BRAND_PHONE: string | undefined;
  NEXT_PUBLIC_BRAND_EMAIL: string | undefined;
  NEXT_PUBLIC_BRAND_DEPARTMENT: string | undefined;
  NEXT_PUBLIC_PAYMENT_PROVIDER: string | undefined;
  NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: string | undefined;
  NEXT_PUBLIC_AUTH_HOLD_DAYS: string | undefined;
  NEXT_PUBLIC_MAP_STYLE_URL: string | undefined;
  NEXT_PUBLIC_FACET_RAIL_FROM: string | undefined;
  NEXT_PUBLIC_FACET_BAR_FROM: string | undefined;
  NEXT_PUBLIC_CATEGORY_MIN_COLUMNS_1200: string | undefined;
  NEXT_PUBLIC_CATEGORY_GAP_PX: string | undefined;
  NEXT_PUBLIC_PDP_REVIEWS_MAX: string | undefined;
  NEXT_PUBLIC_WEIGHT_TOLERANCE_PERCENT: string | undefined;
  NEXT_PUBLIC_FICHE_COLLAPSE_PX: string | undefined;
  NEXT_PUBLIC_FEATURED_PRODUCTS_MAX: string | undefined;
  NEXT_PUBLIC_ANALYTICS_ID: string | undefined;
};

const RAW: RawEnv = {
  NEXT_PUBLIC_DATA_SOURCE: process.env.NEXT_PUBLIC_DATA_SOURCE,
  NEXT_PUBLIC_API_BASE_URL: process.env.NEXT_PUBLIC_API_BASE_URL,
  NEXT_PUBLIC_API_TIMEOUT_MS: process.env.NEXT_PUBLIC_API_TIMEOUT_MS,
  NEXT_PUBLIC_ENV_NAME: process.env.NEXT_PUBLIC_ENV_NAME,
  NEXT_PUBLIC_BRAND_NAME: process.env.NEXT_PUBLIC_BRAND_NAME,
  NEXT_PUBLIC_BRAND_SIGNATURE: process.env.NEXT_PUBLIC_BRAND_SIGNATURE,
  NEXT_PUBLIC_BRAND_SINCE: process.env.NEXT_PUBLIC_BRAND_SINCE,
  NEXT_PUBLIC_BRAND_PHONE: process.env.NEXT_PUBLIC_BRAND_PHONE,
  NEXT_PUBLIC_BRAND_EMAIL: process.env.NEXT_PUBLIC_BRAND_EMAIL,
  NEXT_PUBLIC_BRAND_DEPARTMENT: process.env.NEXT_PUBLIC_BRAND_DEPARTMENT,
  NEXT_PUBLIC_PAYMENT_PROVIDER: process.env.NEXT_PUBLIC_PAYMENT_PROVIDER,
  NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY,
  NEXT_PUBLIC_AUTH_HOLD_DAYS: process.env.NEXT_PUBLIC_AUTH_HOLD_DAYS,
  NEXT_PUBLIC_MAP_STYLE_URL: process.env.NEXT_PUBLIC_MAP_STYLE_URL,
  NEXT_PUBLIC_FACET_RAIL_FROM: process.env.NEXT_PUBLIC_FACET_RAIL_FROM,
  NEXT_PUBLIC_FACET_BAR_FROM: process.env.NEXT_PUBLIC_FACET_BAR_FROM,
  NEXT_PUBLIC_CATEGORY_MIN_COLUMNS_1200: process.env.NEXT_PUBLIC_CATEGORY_MIN_COLUMNS_1200,
  NEXT_PUBLIC_CATEGORY_GAP_PX: process.env.NEXT_PUBLIC_CATEGORY_GAP_PX,
  NEXT_PUBLIC_PDP_REVIEWS_MAX: process.env.NEXT_PUBLIC_PDP_REVIEWS_MAX,
  NEXT_PUBLIC_WEIGHT_TOLERANCE_PERCENT: process.env.NEXT_PUBLIC_WEIGHT_TOLERANCE_PERCENT,
  NEXT_PUBLIC_FICHE_COLLAPSE_PX: process.env.NEXT_PUBLIC_FICHE_COLLAPSE_PX,
  NEXT_PUBLIC_FEATURED_PRODUCTS_MAX: process.env.NEXT_PUBLIC_FEATURED_PRODUCTS_MAX,
  NEXT_PUBLIC_ANALYTICS_ID: process.env.NEXT_PUBLIC_ANALYTICS_ID,
};

/** Valeur, ou repli si absente/vide. Lit la table, jamais `process.env`. */
const value = (raw: string | undefined, fallback = ""): string =>
  raw === undefined || raw === "" ? fallback : raw;

/** Ramène une valeur dans une bande fermée. Une valeur hors bande n'est pas
 *  une erreur (personne ne doit voir la page tomber pour un 9 là où 8 est la
 *  borne) : elle est ramenée à la borne, et le défaut reste le défaut. */
const clampNumber = (value: number, min: number, max: number): number =>
  Math.min(Math.max(value, min), max);

const numberOf = (raw: string | undefined, fallback: number): number => {
  const parsed = raw ? Number(raw) : NaN;
  return Number.isFinite(parsed) ? parsed : fallback;
};

/* Drapeaux d'interface. Lus par des composants serveur ET client (la carte
 * produit est un composant client) : `next.config.mjs` les recopie donc dans
 * `env`, qui est la seule table que Next remplace aussi côté navigateur.
 *
 *   · une variable absente  → la valeur par défaut de la maison ;
 *   · « false », « 0 », « off », « no » (insensible à la casse) → false ;
 *   · toute autre valeur non vide → true.
 * Toute la logique est ici, pour que les deux drapeaux se lisent pareil. */
/* ⚠ On lui passe des VALEURS, jamais des clés.
 *
 * Next ne remplace, dans le bundle navigateur, que les accès **littéraux** du
 * type `process.env.NEXT_PUBLIC_X`. Une lecture calculée (`process.env[key]`)
 * n'est pas remplacée : le composant client lit alors une table vide et
 * retombe sur la valeur par défaut. Mesuré en recette : le HTML serveur
 * masquait la note, l'hydratation la réaffichait. D'où la règle : l'appelant
 * écrit les littéraux, cette fonction ne fait que les interpréter.
 *
 * Première valeur non vide gagne (l'écriture publique est prioritaire). */
const readFlag = (values: (string | undefined)[], fallback: boolean): boolean => {
  const raw = values.find((value) => value !== undefined && value.trim() !== "");
  if (raw === undefined) return fallback;
  return !["false", "0", "off", "no", "non"].includes(raw.trim().toLowerCase());
};

/* ──────────────────────────────────────────────────────────────────────────
 * LE COMMUTATEUR UNIQUE — Règle A de la Maison
 * ────────────────────────────────────────────────────────────────────────────
 * Un seul drapeau décide si les services lisent le **serveur simulé local**
 * (JSON de démonstration) ou la **véritable API**. C'est le seul point
 * d'intégration entre les deux : aucun composant, aucune page, aucun hook ne
 * connaît la valeur du drapeau.
 *
 *   USE_SERVER_API_INSTEAD_LOCAL_SERVER = false  → serveur simulé (défaut)
 *   USE_SERVER_API_INSTEAD_LOCAL_SERVER = true   → API réelle
 *
 * Le nom de la variable est celui de l'énoncé, en littéral : Next ne remplace
 * dans le bundle navigateur que les accès littéraux `process.env.X`. Une
 * lecture calculée laisserait le drapeau à `undefined` côté client, et le
 * serveur et le navigateur ne liraient pas la même source — exactement le
 * défaut qui a produit un écart d'hydratation sur la note produit.
 *
 * `NEXT_PUBLIC_DATA_SOURCE` reste honoré : il est l'écriture historique, et
 * des environnements enregistrés l'utilisent. Les deux disent la même chose ;
 * le drapeau explicite gagne s'il est posé.
 * ──────────────────────────────────────────────────────────────────────── */
/* ── DEUX LECTURES, DEUX MONDES — ET C'EST VOULU ─────────────────────────
 * `USE_SERVER_API_INSTEAD_LOCAL_SERVER` n'est PAS préfixée `NEXT_PUBLIC_` :
 * Next ne la remplace jamais dans le bundle navigateur. La lire depuis un
 * module importé par des composants client produisait exactement le défaut
 * n° 12 — le navigateur recevait `process.env.X` tel quel, lisait `undefined`,
 * et retombait sur un drapeau différent de celui du serveur.
 *
 * La règle est donc portée par le CODE et non par la discipline :
 *
 *   · `useServerApi` — SERVEUR SEULEMENT (`typeof window === "undefined"`).
 *     C'est le seul drapeau qui décide de la source de données, et seul le
 *     serveur en a besoin : les services s'exécutent côté serveur.
 *   · côté NAVIGATEUR, `useServerApi` vaut **toujours `false`** : le client ne
 *     lit jamais l'API directement, il passe par les routes du serveur. Cette
 *     valeur est donc juste par construction, pas par convention.
 *
 * Repli historique conservé côté serveur : `NEXT_PUBLIC_DATA_SOURCE=api` veut
 * dire « API réelle ». Absent → serveur simulé, le défaut de la démonstration.
 * ----------------------------------------------------------------------- */
const onServer = typeof window === "undefined";
const useServerApi = onServer
  ? readFlag(
      [process.env.NEXT_PUBLIC_USE_SERVER_API_INSTEAD_LOCAL_SERVER, process.env.USE_SERVER_API_INSTEAD_LOCAL_SERVER],
      value(RAW.NEXT_PUBLIC_DATA_SOURCE, "mock") === "api",
    )
  : false;

export const env = {
  /**
   * `false` = serveur simulé local (JSON) · `true` = API réelle.
   * À lire par la **fabrique de services** uniquement, jamais par un écran.
   */
  useServerApi,
  /** Source lisible dans les diagnostics et l'écran de santé. */
  dataSource: (useServerApi ? "api" : "mock") as "mock" | "api",
  apiBaseUrl: value(RAW.NEXT_PUBLIC_API_BASE_URL, "https://api.invalid/v1"),
  apiTimeoutMs: numberOf(RAW.NEXT_PUBLIC_API_TIMEOUT_MS, 8000),
  envName: value(RAW.NEXT_PUBLIC_ENV_NAME, "demonstration"),
  brand: {
    name: value(RAW.NEXT_PUBLIC_BRAND_NAME, "Maison Annois"),
    /* Signature sous le nom : deux familles, pas trois (recette §1.1). La
     * volaille reste un rayon du comptoir, elle n'a pas besoin d'être dans la
     * signature — c'est le titre qui doit tenir sur une ligne, pas la liste
     * complète des métiers. Surchargeable par `NEXT_PUBLIC_BRAND_SIGNATURE`. */
    signature: value(RAW.NEXT_PUBLIC_BRAND_SIGNATURE, "Boucherie · Charcuterie"),
    since: value(RAW.NEXT_PUBLIC_BRAND_SINCE, "1922"),
    phone: value(RAW.NEXT_PUBLIC_BRAND_PHONE, "01 39 47 12 12"),
    email: value(RAW.NEXT_PUBLIC_BRAND_EMAIL, "bonjour@maison-annois.fr"),
    department: value(RAW.NEXT_PUBLIC_BRAND_DEPARTMENT, "Val-d'Oise"),
  },
  payment: {
    provider: value(RAW.NEXT_PUBLIC_PAYMENT_PROVIDER, "stripe"),
    publishableKey: value(RAW.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY),
    authHoldDays: numberOf(RAW.NEXT_PUBLIC_AUTH_HOLD_DAYS, 7),
  },
  /* ── Drapeaux d'affichage (revue pré-comité) ──────────────────────────
   * `noteOnProductCard`   : la mention de pesée sur les CARTES produit.
   *                          La fiche produit n'est jamais concernée — la
   *                          règle de pesée y reste obligatoire.
   * `homeHeroFullHeight`  : false → hero compact (défaut) ; true → l'ancien
   *                          hero pleine hauteur, conservé en variante. */
  features: {
    /* Pourquoi DEUX noms ? Parce qu'un composant CLIENT ne voit pas la table
     * `env` de `next.config.mjs` : il ne reçoit que les variables préfixées
     * `NEXT_PUBLIC_`, seules remplacées littéralement dans le bundle
     * navigateur. Mesuré en recette : avec la seule variable non publique, le
     * HTML serveur masquait bien la note, puis l'hydratation la RÉAFFICHAIT —
     * divergence serveur/client sur un simple drapeau d'affichage.
     * On accepte donc les deux écritures, la publique prioritaire. */
    noteOnProductCard: readFlag(
      [process.env.NEXT_PUBLIC_DISPLAY_NOTE_ON_PRODUCT_CARD, process.env.DISPLAY_NOTE_ON_PRODUCT_CARD],
      true,
    ),
    homeHeroFullHeight: readFlag(
      [process.env.NEXT_PUBLIC_HOME_HERO_ON_FULL_HEIGHT, process.env.HOME_HERO_ON_FULL_HEIGHT],
      false,
    ),
  },
  /* Seuil (en pixels de fenêtre) à partir duquel la page rayon passe au rail
   * vertical de filtres — « la classe des laptops de plus de 13 pouces », dit
   * la recette. C'est un seuil de VIEWPORT, jamais une détection de matériel.
   * Il est écrit des deux côtés : ici pour que le code le lise, et dans
   * `globals.css` (`--breakpoint-facet-rail`) pour que Tailwind génère la
   * variante. Les deux valeurs doivent rester égales ; c'est le seul endroit
   * à modifier pour déplacer le palier.
   * En dessous de ce seuil (et jusqu'à `facetBarFrom`), la barre horizontale
   * de critères prend le relais, collée sous la navigation de rayons. */
  layout: {
    facetRailFrom: numberOf(RAW.NEXT_PUBLIC_FACET_RAIL_FROM, 1180),
    facetBarFrom: numberOf(RAW.NEXT_PUBLIC_FACET_BAR_FROM, 768),
  },
  /* ── Sections de la page d'accueil : six interrupteurs indépendants ──────
   * Recette §2.2. Un modèle TYPÉ, lu à l'initialisation, plutôt que six
   * variables d'environnement éparpillées dans les composants : la page
   * d'accueil ne connaît que ce contrat.
   *
   * Règle de lecture : `readFlag` ci-dessus — une valeur absente, vide ou
   * invalide retombe sur `true`. Autrement dit, **tout est visible par
   * défaut**, et une faute de frappe dans une variable ne peut pas faire
   * disparaître une section en production : elle la laisse affichée.
   *
   * Désactiver une section ne touche à rien d'autre : chaque bloc est rendu
   * conditionnellement à la racine de la page, donc pas de conteneur vide,
   * pas d'interligne orphelin, pas de filet de séparation esseulé. */
  /* ── Sections de la BOUTIQUE (passe 16, Task 3.1) ─────────────────────────
   * Même motif que `homepageSections` ci-dessus, même interprétation par
   * `readFlag` : valeur absente, vide ou invalide → `true`. Une configuration
   * enregistrée avant l'existence de la clé n'a donc rien à migrer : elle est
   * lue comme « affichée », exactement comme le défaut.
   *
   * `showShopNeeds` : la bande « Par besoin » de `/boutique`. La masquer
   * n'enlève QUE le raccourci : le filtrage par sous-rayon reste entier —
   * `?sous-rayon=grillades` est lu par `CategoryListing`, pas par cette
   * bande. Un client qui arrive par un lien direct ou un favori est donc
   * filtré normalement, même section masquée. */
  shopSections: {
    showNeeds: readFlag([process.env.NEXT_PUBLIC_SHOP_SHOW_NEEDS], true),
  },
  homepageSections: {
    showGrandesTables: readFlag([process.env.NEXT_PUBLIC_HOME_SHOW_GRANDES_TABLES], true),
    showRacesExceptions: readFlag([process.env.NEXT_PUBLIC_HOME_SHOW_RACES_EXCEPTIONS], true),
    showNotreMaison: readFlag([process.env.NEXT_PUBLIC_HOME_SHOW_NOTRE_MAISON], true),
    showIlsReviennent: readFlag([process.env.NEXT_PUBLIC_HOME_SHOW_ILS_REVIENNENT], true),
    showNousTrouver: readFlag([process.env.NEXT_PUBLIC_HOME_SHOW_NOUS_TROUVER], true),
    showRecettesComptoir: readFlag([process.env.NEXT_PUBLIC_HOME_SHOW_RECETTES], true),
  },
  /* ══ Passe de finition — réglages d'affichage ═════════════════════════════
   * Chaque clé ci-dessous suit la convention maison (readFlag / readNumber,
   * préfixe `NEXT_PUBLIC_`) et une variable ABSENTE OU INVALIDE retombe sur le
   * comportement actuellement livré. Une configuration enregistrée n'a donc
   * rien à migrer, et une faute de frappe ne peut pas faire disparaître une
   * zone en production.
   *
   * `chrome` : les bandes qui entourent le contenu, sur TOUT le site.
   * `listings` : ce que montre une page de rayon.
   * `product` : la fiche produit (avis, fiche du boucher).
   * `home` : les blocs de l'accueil qui dépendent d'un volume de données. */
  chrome: {
    /* Barre noire de réassurance au-dessus du menu. Défaut : visible, c'est
     * l'état livré. La masquer retire ses 36 px de la pile de l'en-tête —
     * voir `--site-top-h` dans `globals.css`, qui est le seul jeton que le
     * reste du site consulte pour se caler sous l'en-tête. */
    showSecondaryTopHeader: readFlag([process.env.NEXT_PUBLIC_SHOW_SECONDARY_TOP_HEADER], true),
    /* Panneau de rayons sous « Le comptoir ». Défaut : ouvert au survol, comme
     * livré. À `false`, l'entrée reste un lien qui navigue ; le chevron et les
     * attributs ARIA du panneau disparaissent avec lui. */
    showComptoirMegaMenu: readFlag([process.env.NEXT_PUBLIC_SHOW_LE_COMPTOIR_MEGA_MENU], true),
  },
  listings: {
    /* Sous-titre d'une tuile de rayon (« 9 pièces »). Défaut : visible. */
    showCategorySubtitle: readFlag([process.env.NEXT_PUBLIC_SHOW_CATEGORY_SUBTITLE], true),
    /* Titre de la page Boutique GÉNÉRALE uniquement — jamais sur un rayon. */
    showShopPageTitle: readFlag([process.env.NEXT_PUBLIC_SHOW_SHOP_PAGE_TITLE], true),
    /* Nombre minimal de tuiles de rayon sur une seule ligne à ~1 200 px.
     * Contraint la largeur minimale d'une tuile ; la mesure réelle reste
     * faite par `ResizeObserver` (voir `RabbitRow`). */
    categoryMinColumns1200: clampNumber(numberOf(RAW.NEXT_PUBLIC_CATEGORY_MIN_COLUMNS_1200, 9), 1, 24),
    /* Espacement horizontal entre deux tuiles de rayon, en px. Sert à dériver
     * la largeur minimale : (1200 − (n − 1) × gap) / n. */
    categoryGapPx: clampNumber(numberOf(RAW.NEXT_PUBLIC_CATEGORY_GAP_PX, 12), 0, 48),
  },
  product: {
    /* Avis affichés en aperçu sur la fiche produit. Borné à 0..8 : au-delà de
     * huit, une « aperçu » n'en est plus un. Une valeur négative ou absente
     * retombe sur le défaut. */
    pdpReviewsMax: clampNumber(numberOf(RAW.NEXT_PUBLIC_PDP_REVIEWS_MAX, 4), 0, 8),
    /* Hauteur au-delà de laquelle « La fiche du boucher » se replie. Un seul
     * seuil, dans la bande 500–600 px recommandée. */
    ficheCollapsePx: clampNumber(numberOf(RAW.NEXT_PUBLIC_FICHE_COLLAPSE_PX, 560), 500, 600),
    /* ── Disponibilité par boutique sur la FICHE produit ────────────────
     * FERMÉ PAR DÉFAUT (`false`) : la fiche n'affiche pas la disponibilité
     * par point de vente. C'est la consigne, et c'est aussi le choix qui
     * tient : la liste grandit d'une ligne à chaque boutique ouverte au
     * back-office, et elle n'apprend rien que le sélecteur de créneau ne
     * dise déjà au moment de commander.
     *
     * Elle n'est PAS sur la carte produit (retirée, voir `product-card.tsx`) :
     * une carte ne doit pas changer de hauteur selon le nombre de boutiques
     * de l'enseigne.
     *
     * Deux noms acceptés, la publique prioritaire — même raison que
     * `noteOnProductCard` : un composant client ne voit que les variables
     * `NEXT_PUBLIC_*`. */
    showAvailability: readFlag(
      [process.env.NEXT_PUBLIC_PRODUCT_SHOW_AVAILABILITY, process.env.PRODUCT_SHOW_AVAILABILITY],
      false,
    ),
    /* ── C-4 de REGLES.md §2.1 : « aucune valeur commerciale en dur » ─────
     * La tolérance de pesée (± 5 %, absorbée par la Maison) était écrite en
     * dur dans DEUX composants — `product-card.tsx` et `product-detail.tsx` —
     * alors que la règle la cite nommément parmi les valeurs qui ne doivent
     * pas l'être. Elle vit désormais ici, bornée à 0–20 % : au-delà, la
     * fourchette affichée au client n'a plus de sens commercial.
     *
     * Défaut inchangé (5) : aucun prix affiché ne bouge. */
    weightTolerancePercent: clampNumber(numberOf(RAW.NEXT_PUBLIC_WEIGHT_TOLERANCE_PERCENT, 5), 0, 20),
  },
  home: {
    /* Nombre maximal de produits dans le rail « Les pièces qu'on nous
     * demande ». Ce n'est plus quatre en dur. */
    featuredProductsMax: clampNumber(numberOf(RAW.NEXT_PUBLIC_FEATURED_PRODUCTS_MAX, 12), 1, 24),
    /* Compte à rebours de la sélection de la semaine. Défaut : visible. */
    showFeaturedCountdown: readFlag([process.env.NEXT_PUBLIC_SHOW_FEATURED_COUNTDOWN], true),
  },
  mapStyleUrl: value(RAW.NEXT_PUBLIC_MAP_STYLE_URL),
  analyticsId: value(RAW.NEXT_PUBLIC_ANALYTICS_ID),
} as const;

/**
 * Le serveur **simulé** est-il actif ? Utilisé par la fabrique de services et
 * par le client HTTP (qui refuse de partir en mode simulé).
 *
 * Le nom est conservé : il est lu par le client HTTP, les services et les
 * tests. Il n'est plus qu'un alias du commutateur, pour qu'il n'existe qu'une
 * seule vérité.
 */
export const isMock = !env.useServerApi;
