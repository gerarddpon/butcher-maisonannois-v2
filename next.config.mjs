/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  /* Les drapeaux d'interface sont lus par la carte produit, un composant
   * client : sans cette table, `process.env.DISPLAY_NOTE_ON_PRODUCT_CARD`
   * serait retiré du bundle navigateur. On ne recopie QUE des valeurs
   * d'affichage — aucun secret ne passe par ici. */
  env: {
    DISPLAY_NOTE_ON_PRODUCT_CARD: process.env.DISPLAY_NOTE_ON_PRODUCT_CARD,
    HOME_HERO_ON_FULL_HEIGHT: process.env.HOME_HERO_ON_FULL_HEIGHT,
    NEXT_PUBLIC_DISPLAY_NOTE_ON_PRODUCT_CARD: process.env.NEXT_PUBLIC_DISPLAY_NOTE_ON_PRODUCT_CARD,
    NEXT_PUBLIC_HOME_HERO_ON_FULL_HEIGHT: process.env.NEXT_PUBLIC_HOME_HERO_ON_FULL_HEIGHT,
    /* Seuil du rail de filtres : lu par `env.layout` (client) ET par la
     * génération du palier Tailwind. Un build par défaut donne 1180 px. */
    NEXT_PUBLIC_FACET_RAIL_FROM: process.env.NEXT_PUBLIC_FACET_RAIL_FROM,
    NEXT_PUBLIC_FACET_BAR_FROM: process.env.NEXT_PUBLIC_FACET_BAR_FROM,
    /* Sections de l'accueil : six interrupteurs indépendants (recette §2.2).
     * Tous à `true` par défaut ; une valeur absente ou invalide laisse la
     * section affichée. */
    NEXT_PUBLIC_HOME_SHOW_GRANDES_TABLES: process.env.NEXT_PUBLIC_HOME_SHOW_GRANDES_TABLES,
    NEXT_PUBLIC_HOME_SHOW_RACES_EXCEPTIONS: process.env.NEXT_PUBLIC_HOME_SHOW_RACES_EXCEPTIONS,
    NEXT_PUBLIC_HOME_SHOW_NOTRE_MAISON: process.env.NEXT_PUBLIC_HOME_SHOW_NOTRE_MAISON,
    NEXT_PUBLIC_HOME_SHOW_ILS_REVIENNENT: process.env.NEXT_PUBLIC_HOME_SHOW_ILS_REVIENNENT,
    NEXT_PUBLIC_HOME_SHOW_NOUS_TROUVER: process.env.NEXT_PUBLIC_HOME_SHOW_NOUS_TROUVER,
    NEXT_PUBLIC_HOME_SHOW_RECETTES: process.env.NEXT_PUBLIC_HOME_SHOW_RECETTES,
    /* Section « Par besoin » de la boutique (passe 16) : défaut affiché. */
    NEXT_PUBLIC_SHOP_SHOW_NEEDS: process.env.NEXT_PUBLIC_SHOP_SHOW_NEEDS,

    /* ── Passe de finition — relais des variables lues par un composant
     * CLIENT. Sans cette recopie, Next ne remplace pas l'accès dans le
     * bundle navigateur et le composant retombe sur son défaut, ce qui fait
     * diverger le HTML serveur et l'hydratation. */ 
    NEXT_PUBLIC_SHOW_SECONDARY_TOP_HEADER: process.env.NEXT_PUBLIC_SHOW_SECONDARY_TOP_HEADER,
    NEXT_PUBLIC_SHOW_LE_COMPTOIR_MEGA_MENU: process.env.NEXT_PUBLIC_SHOW_LE_COMPTOIR_MEGA_MENU,
    NEXT_PUBLIC_SHOW_CATEGORY_SUBTITLE: process.env.NEXT_PUBLIC_SHOW_CATEGORY_SUBTITLE,
    NEXT_PUBLIC_SHOW_SHOP_PAGE_TITLE: process.env.NEXT_PUBLIC_SHOW_SHOP_PAGE_TITLE,
    NEXT_PUBLIC_SHOW_FEATURED_COUNTDOWN: process.env.NEXT_PUBLIC_SHOW_FEATURED_COUNTDOWN,
    NEXT_PUBLIC_PDP_REVIEWS_MAX: process.env.NEXT_PUBLIC_PDP_REVIEWS_MAX,
    NEXT_PUBLIC_FEATURED_PRODUCTS_MAX: process.env.NEXT_PUBLIC_FEATURED_PRODUCTS_MAX,
    NEXT_PUBLIC_FICHE_COLLAPSE_PX: process.env.NEXT_PUBLIC_FICHE_COLLAPSE_PX,
    NEXT_PUBLIC_CATEGORY_MIN_COLUMNS_1200: process.env.NEXT_PUBLIC_CATEGORY_MIN_COLUMNS_1200,
    NEXT_PUBLIC_CATEGORY_GAP_PX: process.env.NEXT_PUBLIC_CATEGORY_GAP_PX,
  },
  images: {
    formats: ["image/avif", "image/webp"],
    deviceSizes: [360, 480, 640, 828, 1080, 1200, 1600, 1920],
  },
  async redirects() {
    /* Les libellés de navigation ont changé plus vite que les URL.
     * « Conseiller repas » pointe désormais vers /conseiller-repas : on garde
     * l'ancienne adresse vivante plutôt que de rendre une 404 à ceux qui
     * l'avaient mise en favori. */
    return [
      { source: "/conseiller", destination: "/conseiller-repas", permanent: false },
      /* Expert B, F-24 : « /checkout » répondait 404 alors que /commande
       * existe. Un favori, un lien de campagne ou un test automatisé tombait
       * sur une impasse. Toutes les conventions de paiement convergent. */
      { source: "/checkout", destination: "/commande", permanent: true },
      { source: "/checkout/:path*", destination: "/commande", permanent: true },
      { source: "/paiement", destination: "/commande", permanent: true },
      { source: "/commander", destination: "/commande", permanent: true },
      /* La recherche n'avait pas d'URL jusqu'à la passe 6 : on garde vivants
       * les liens qui pointaient vers l'ancienne query du catalogue. */
      { source: "/rechercher", destination: "/recherche", permanent: true },
      /* Le rayon « Porc » devient « Canard » dans les données de la maison.
       * Les favoris, les liens partagés et les campagnes pointaient vers
       * /boutique/porc : on les redirige vers le rayon qui le remplace, et
       * chaque fiche retirée vers sa remplaçante.
       *
       * ── L'ORDRE COMPTE, ET IL ÉTAIT FAUX ─────────────────────────────
       * Next applique les redirections dans l'ordre du tableau, et s'arrête à
       * la PREMIÈRE qui correspond. Le joker `/boutique/porc/:path*` était
       * déclaré avant les onze règles de fiche : il capturait donc
       * `/boutique/porc/rillettes-porc` et l'envoyait sur le rayon, si bien
       * que ces onze règles n'étaient jamais atteintes.
       *
       * Mesuré, avant correction :
       *   curl -s -o /dev/null -w "%{redirect_url}" /boutique/porc/rillettes-porc
       *   → http://127.0.0.1:3100/boutique/canard        (attendu : .../rillettes-canard)
       *
       * Les fiches passent donc AVANT le joker. Le rayon lui-même reste
       * couvert par `/boutique/porc` exact et par le joker, désormais en
       * dernier recours — un ancien lien de fiche inconnue tombe toujours sur
       * le rayon plutôt que sur une 404, ce qui était l'intention d'origine. */
      { source: "/boutique/porc/presa-iberique-bellota", destination: "/boutique/canard/magret-canard-sud-ouest", permanent: true },
      { source: "/boutique/porc/roti-de-porc-fume", destination: "/boutique/canard/roti-de-canard-farci", permanent: true },
      { source: "/boutique/porc/cote-de-porc-fine", destination: "/boutique/canard/cuisses-canard-fraiches", permanent: true },
      { source: "/boutique/porc/saucisse-toulouse", destination: "/boutique/canard/confit-canard-du-sud-ouest", permanent: true },
      { source: "/boutique/porc/chipolata-herbes", destination: "/boutique/canard/gesiers-canard-confits", permanent: true },
      { source: "/boutique/porc/saucisson-sec-maison", destination: "/boutique/canard/saucisson-sec-canard", permanent: true },
      { source: "/boutique/porc/pate-croute-maison", destination: "/boutique/canard/terrine-canard-pistache", permanent: true },
      { source: "/boutique/porc/rillettes-porc", destination: "/boutique/canard/rillettes-canard", permanent: true },
      { source: "/boutique/porc/secreto-porc-noir", destination: "/boutique/canard/merguez-canard", permanent: true },
      { source: "/boutique/volailles/magret-canard-fume", destination: "/boutique/canard/magret-canard-sud-ouest", permanent: true },
      { source: "/boutique/porc", destination: "/boutique/canard", permanent: true },
      { source: "/boutique/porc/:path*", destination: "/boutique/canard", permanent: true },
      /* ── Décommissionnement de `/compte` (Décision #1, Vague 4) ───────────
       *
       * `/compte` a été absorbé par `/account` : la vue d'ensemble (prochaine
       * commande, solde, laissez-passer, préférences d'atelier), les favoris,
       * les commandes, et l'état invité (revue, « pas connecté », raccourcis).
       * Les trois pages de `/compte` faisaient quinze lignes chacune : un
       * `AccountNav` autour d'un composant, quand `/account` porte en plus la
       * session serveur, le refus d'accès par route et les compteurs.
       *
       * Les redirections sont **permanentes** (301) parce que l'ancienne
       * adresse ne reviendra pas : elles sont dans les favoris, les e-mails de
       * confirmation et les liens partagés depuis des mois.
       *
       *   /compte              → /account           (la vue d'ensemble)
       *   /compte/commandes    → /account/orders
       *   /compte/favoris      → /account/favourites
       *
       * Et les trois adresses du menu mort `ACCOUNT_NAV` — `/compte/profil`,
       * `/compte/adresses`, `/compte/preferences` — qui n'ont **jamais** eu de
       * page : elles répondaient 404. Un lien mort depuis un vieux menu reste
       * un lien mort ; il rejoint maintenant l'espace client.
       *
       * L'ordre compte : `/compte/:path*` ne doit pas avaler les cas
       * spécifiques — Next applique la première règle qui correspond, donc les
       * plus précises viennent avant. */
      { source: "/compte/commandes", destination: "/account/orders", permanent: true },
      { source: "/compte/favoris", destination: "/account/favourites", permanent: true },
      { source: "/compte/profil", destination: "/account", permanent: true },
      { source: "/compte/adresses", destination: "/account/addresses", permanent: true },
      { source: "/compte/preferences", destination: "/account/preferences", permanent: true },
      { source: "/compte", destination: "/account", permanent: true },
      { source: "/compte/:path*", destination: "/account", permanent: true },
    ];
  },
  async headers() {
    /* En-têtes du portail client.
     * Posés ici plutôt que dans un middleware : aucune requête n'est ralentie,
     * et la règle est lisible à côté des redirections qu'elle complète.
     *
     *   · `private, no-store` — une page de compte ne doit jamais être servie
     *     depuis un cache partagé, ni survivre au bouton « précédent » d'un
     *     poste public.
     *   · `X-Robots-Tag: noindex, nofollow` — en plus des métadonnées, pour les
     *     moteurs qui honorent l'en-tête et pour les documents (XML, export).
     *   · `Referrer-Policy: no-referrer` — un numéro de commande dans l'URL ne
     *     doit pas fuiter vers un site tiers. */
    const noStore = [
      { key: "Cache-Control", value: "private, no-store, max-age=0, must-revalidate" },
      { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
      { key: "Referrer-Policy", value: "no-referrer" },
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "X-Frame-Options", value: "SAMEORIGIN" },
    ];

    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
        ],
      },
      { source: "/account/:path*", headers: noStore },
      { source: "/track/:path*", headers: noStore },
      { source: "/legal/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=3600" }] },
    ];
  },
};

export default nextConfig;
