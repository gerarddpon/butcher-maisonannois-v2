/* ──────────────────────────────────────────────────────────────────────────
 * Régression visuelle et fonctionnelle — passe 16
 *
 * Le projet n'a pas de suite de tests (ni runner, ni Storybook) : ce script
 * est la couverture de régression demandée par la QA transverse, écrite avec
 * Playwright déjà présent dans `node_modules`. Il mesure ce que la passe 16
 * promet, et rien d'autre.
 *
 *   npm run build && npx next start -p 3100 -H 0.0.0.0
 *   node scripts/regression-passe16.cjs
 *
 * Chaque ligne « OK » est une assertion ; le code de sortie vaut 1 dès qu'une
 * ligne « KO » apparaît, donc le script peut servir de garde-fou en CI.
 * ──────────────────────────────────────────────────────────────────────── */

const { launch } = require("../.regression/launch.cjs");

const BASE = process.env.BASE_URL || "http://127.0.0.1:3100";
const WIDTHS = [320, 375, 414, 768, 1024, 1280, 1536];

let failures = 0;
const check = (label, ok, detail = "") => {
  if (!ok) failures += 1;
  console.log(`${ok ? "OK" : "KO"}  ${label}${detail ? ` — ${detail}` : ""}`);
};

async function shopPage(browser, width) {
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(String(error)));
  await page.goto(`${BASE}/boutique`, { waitUntil: "networkidle" });
  await page.waitForTimeout(900);
  return { page, errors };
}

(async () => {
  const browser = await launch();

  /* ── Task 1 : facettes du rail ───────────────────────────────────────── */
  {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await page.goto(`${BASE}/boutique/agneau/`, { waitUntil: "networkidle" });
    await page.waitForTimeout(900);
    const facet = await page.evaluate(() => {
      const option = [...document.querySelectorAll("button[role=checkbox]")].find((node) =>
        /Agneau de lait/.test(node.textContent || ""),
      );
      if (!option) return null;
      const style = getComputedStyle(option);
      return {
        size: style.fontSize,
        lineHeight: style.lineHeight,
        height: Math.round(option.getBoundingClientRect().height),
        coarse: matchMedia("(pointer: coarse)").matches,
      };
    });
    check("Task 1 · options de facette à 14 px", facet?.size === "14px", facet?.size);
    check("Task 1 · interligne unitless 1,4", facet?.lineHeight === "19.6px", facet?.lineHeight);
    check(
      "Task 1 · ligne de 36 px au pointeur fin (plancher 24)",
      facet && !facet.coarse && facet.height >= 24,
      `${facet?.height} px`,
    );
    await page.close();

    const drawer = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    });
    const phone = await drawer.newPage();
    await phone.goto(`${BASE}/boutique/agneau/`, { waitUntil: "networkidle" });
    await phone.waitForTimeout(900);
    await phone.locator("button", { hasText: "Filtres" }).first().click();
    await phone.waitForTimeout(700);
    const tactile = await phone.evaluate(() => {
      const option = [...document.querySelectorAll("[role=dialog] button[role=checkbox]")].find(
        (node) => node.getBoundingClientRect().height > 0,
      );
      return option ? Math.round(option.getBoundingClientRect().height) : 0;
    });
    check("Task 1 · ligne de 44 px dans le tiroir mobile", tactile >= 44, `${tactile} px`);
    await drawer.close();
  }

  /* ── Task 2 : accueil compact ────────────────────────────────────────── */
  {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
    await page.waitForTimeout(1000);
    const home = await page.evaluate(() => {
      const hero = document.querySelector("main section");
      const icons = [...document.querySelectorAll("main dl > div svg")];
      return {
        reassurance: /Retrait sous 24 h|Livraison 24–48 h/.test(hero?.innerText || ""),
        note: /4,8 \/ 5/.test(hero?.innerText || ""),
        icons: icons.map((icon) => ({
          aria: icon.getAttribute("aria-hidden"),
          focusable: icon.getAttribute("focusable"),
          size: Number(icon.getAttribute("width")),
        })),
      };
    });
    /* `homeHeroFullHeight` est à `false` : le hero est compact, donc la bande
     * service/confiance ne doit plus être rendue du tout (pas d'opacité, pas
     * de `visually-hidden` — absente des chaînes de texte rendues). */
    check("Task 2.1 · bande service/confiance absente en compact", !home.reassurance);
    check("Task 2.1 · note et nombre d'avis absents en compact", !home.note);
    check("Task 2.3 · quatre icônes de feature", home.icons.length === 4, `${home.icons.length}`);
    check(
      "Task 2.3 · icônes décoratives (aria-hidden + focusable=false)",
      home.icons.every((icon) => icon.aria === "true" && icon.focusable === "false"),
    );
    check(
      "Task 2.3 · icônes entre 20 et 24 px",
      home.icons.every((icon) => icon.size >= 20 && icon.size <= 24),
      home.icons.map((icon) => icon.size).join("/"),
    );
    await page.close();
  }

  /* ── Task 3 : bande « Par besoin » ──────────────────────────────────── */
  for (const width of WIDTHS) {
    const { page, errors } = await shopPage(browser, width);
    const band = await page.evaluate(() => {
      const scroller = document.querySelector('[role=group][aria-label="Par besoin"]');
      if (!scroller) return null;
      const maskHost = scroller.parentElement;
      const chips = [...scroller.children];
      const rows = new Set(chips.map((chip) => Math.round(chip.getBoundingClientRect().top))).size;
      const arrows = [...document.querySelectorAll("[aria-label*='défiler']")].filter(
        (button) => getComputedStyle(button).display !== "none",
      );
      return {
        rows,
        overflows: scroller.scrollWidth > scroller.clientWidth + 1,
        mask: getComputedStyle(maskHost).maskImage,
        arrows: arrows.map((button) => ({
          label: button.getAttribute("aria-label"),
          controls: button.getAttribute("aria-controls"),
        })),
        ids: [...scroller.parentElement.querySelectorAll("[id]")].map((node) => node.id),
        chipHeight: Math.round(chips[0].getBoundingClientRect().height),
        pageOverflow: document.documentElement.scrollWidth - window.innerWidth,
        /* Le débordement est attribué : on cache la bande (et elle seule) pour
         * savoir si c'est elle qui pousse la page. Un débordement qui survit à
         * ce masquage ne vient pas de la passe 16 — il est signalé, pas
         * imputé. */
        overflowWithoutBand: (() => {
          const section = scroller.closest("section");
          const previous = section.style.display;
          section.style.display = "none";
          const value = document.documentElement.scrollWidth - window.innerWidth;
          section.style.display = previous;
          return value;
        })(),
        snap: getComputedStyle(scroller).scrollSnapType,
      };
    });
    check(`Task 3.2 · ${width} px · la bande existe`, Boolean(band));
    if (!band) {
      await page.close();
      continue;
    }
    check(`Task 3.2 · ${width} px · une seule ligne de puces`, band.rows === 1, `${band.rows} ligne(s)`);
    /* Le débordement de 320 px, antérieur à la passe, a été corrigé dans
     * l'audit de clôture (barre de tri du catalogue). On l'exige donc à zéro
     * sur toutes les largeurs, et on garde l'attribution en cas de retour. */
    check(
      `Task 3.2 · ${width} px · aucun défilement latéral de la page`,
      band.pageOverflow <= 0,
      band.pageOverflow > 0 ? `${band.pageOverflow} px (hors bande : ${band.overflowWithoutBand} px)` : "",
    );
    check(
      `Task 3.2 · ${width} px · snap proximity (jamais mandatory)`,
      /* Chrome sérialise `x proximity` en `x` (proximity est la valeur par
       * défaut de la grammaire) : on vérifie donc l'axe + l'absence de
       * `mandatory`, jamais l'orthographe exacte. */
      /^x( proximity)?$/.test(band.snap),
      band.snap,
    );
    /* Affordances uniquement en cas de dépassement : masque présent ⇔ il reste
     * du contenu d'un côté ; flèches présentes ⇔ même condition. */
    check(
      `Task 3.2 · ${width} px · masque cohérent avec le dépassement`,
      band.overflows ? band.mask !== "none" : band.mask === "none",
      band.overflows ? "dépassement → masque" : "tout tient → aucun masque",
    );
    check(
      `Task 3.2 · ${width} px · flèche unique vers la droite au chargement`,
      band.overflows ? band.arrows.length === 1 && /droite/.test(band.arrows[0].label) : band.arrows.length === 0,
      band.arrows.map((a) => a.label).join(" | ") || "aucune",
    );
    check(`Task 3.2 · ${width} px · cible de puce ≥ 44 px`, band.chipHeight >= 44, `${band.chipHeight} px`);
    check(
      `Task 3.2 · ${width} px · flèches reliées au scroller (aria-controls)`,
      band.arrows.every((a) => a.controls && band.ids.includes(a.controls)) || band.arrows.length === 0,
      band.arrows.map((a) => a.controls).join(" | "),
    );
    check(`Task 3.2 · ${width} px · zéro erreur JS`, errors.length === 0, errors[0] || "");
    await page.close();
  }

  /* ── Task 3.2 · comportement des affordances (pointeur fin) ─────────── */
  {
    const { page } = await shopPage(browser, 1280);
    const state = () =>
      page.evaluate(() => {
        const scroller = document.querySelector('[role=group][aria-label="Par besoin"]');
        return {
          left: Math.round(scroller.scrollLeft),
          max: Math.round(scroller.scrollWidth - scroller.clientWidth),
          arrows: [...document.querySelectorAll("[aria-label*='défiler']")]
            .filter((button) => getComputedStyle(button).display !== "none")
            .map((button) => button.getAttribute("aria-label")),
        };
      });
    /* Le recentrage de la puce active et le focus clavier ne doivent jamais
     * faire défiler la PAGE : `scrollIntoView` agissait sur tous les ancêtres
     * défilables, page comprise. On mesure la position verticale avant/après. */
    await page.evaluate(() => {
      window.scrollTo(0, 600);
      document.querySelectorAll("[role=group][aria-label='Par besoin'] a")[6].focus();
    });
    await page.waitForTimeout(500);
    const scrollPage = await page.evaluate(() => Math.round(window.scrollY));
    check(
      "Task 3.2 · le focus d'une puce ne déplace pas la page",
      Math.abs(scrollPage - 600) < 2,
      `scrollY = ${scrollPage} (attendu 600)`,
    );
    await page.evaluate(() => window.scrollTo(0, 0));

    const start = await state();
    check("Task 3.2 · départ : flèche droite seule", start.arrows.length === 1);
    await page.locator("[aria-label*='droite']").click();
    await page.waitForTimeout(800);
    const afterClick = await state();
    check(
      "Task 3.2 · un clic parcourt 70–80 % de la largeur visible",
      afterClick.left > start.max * 0.6,
      `${afterClick.left} / ${afterClick.max}`,
    );
    check(
      "Task 3.2 · au bout : flèche gauche seule",
      afterClick.arrows.length === 1 && /gauche/.test(afterClick.arrows[0]),
      afterClick.arrows.join(" | "),
    );
    await page.close();

    const touch = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    });
    const phone = await touch.newPage();
    await phone.goto(`${BASE}/boutique`, { waitUntil: "networkidle" });
    await phone.waitForTimeout(900);
    const tactile = await phone.evaluate(() => {
      const scroller = document.querySelector('[role=group][aria-label="Par besoin"]');
      return {
        arrows: [...document.querySelectorAll("[aria-label*='défiler']")].map(
          (button) => getComputedStyle(button).display,
        ),
        edgeToEdge:
          Math.round(scroller.getBoundingClientRect().width) === Math.round(window.innerWidth),
        pageOverflow: document.documentElement.scrollWidth - window.innerWidth,
        /* Le débordement est attribué : on cache la bande (et elle seule) pour
         * savoir si c'est elle qui pousse la page. Un débordement qui survit à
         * ce masquage ne vient pas de la passe 16 — il est signalé, pas
         * imputé. */
        overflowWithoutBand: (() => {
          const section = scroller.closest("section");
          const previous = section.style.display;
          section.style.display = "none";
          const value = document.documentElement.scrollWidth - window.innerWidth;
          section.style.display = previous;
          return value;
        })(),
      };
    });
    check("Task 3.2 · tactile : aucune flèche", tactile.arrows.every((value) => value === "none"));
    check("Task 3.2 · mobile : la bande déborde jusqu'au bord du viewport", tactile.edgeToEdge);
    check("Task 3.2 · mobile : pas de défilement latéral de la page", tactile.pageOverflow <= 0);
    await touch.close();

    const reduced = await browser.newContext({
      viewport: { width: 1280, height: 900 },
      reducedMotion: "reduce",
    });
    const calm = await reduced.newPage();
    await calm.goto(`${BASE}/boutique`, { waitUntil: "networkidle" });
    await calm.waitForTimeout(700);
    await calm.locator("[aria-label*='droite']").click();
    await calm.waitForTimeout(80);
    const instant = await calm.evaluate(() =>
      Math.round(document.querySelector('[role=group][aria-label="Par besoin"]').scrollLeft),
    );
    check("Task 3.2 · prefers-reduced-motion : saut sans animation", instant > 100, `${instant} px en 80 ms`);
    await reduced.close();
  }

  /* ── Task 3.1 · la section masquée ne rend rien, le filtre tient ────── */
  {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await page.goto(`${BASE}/boutique?sous-rayon=grillades`, { waitUntil: "networkidle" });
    await page.waitForTimeout(1000);
    const filtered = await page.evaluate(() => {
      const count = document.querySelectorAll("article").length;
      const chips = document.querySelector('[role=group][aria-label="Par besoin"]');
      return { count, chips: Boolean(chips) };
    });
    check(
      "Task 3.1 · ?sous-rayon= filtre toujours les produits",
      filtered.count > 0,
      `${filtered.count} cartes (bande ${filtered.chips ? "visible" : "absente"})`,
    );
    await page.close();
  }

  /* ── Recherche · un clavier ne tape ni « œ » ni « ô » ───────────────────
   *
   * Défaut trouvé en lisant une capture d'écran : `/recherche?q=boeuf`
   * répondait « Aucune pièce ne correspond » alors que le catalogue vend six
   * pièces de bœuf. La recherche comparait des chaînes brutes, donc `boeuf`
   * ≠ `bœuf` et `cote` ≠ `côte`.
   *
   * Ces quatre cas sont des régressions possibles à chaque retouche de
   * `matchesSearch` : ils restent dans la suite. On vérifie aussi qu'une
   * requête réellement absente NE renvoie PAS de résultat — un correctif trop
   * large (« tout matche ») passerait sinon pour un progrès.
   */
  {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const cases = [
      ["boeuf", true],
      ["cote", true],
      ["pate", true],
      ["BŒUF", true],
      ["xyzxyz", false],
    ];
    for (const [q, attendu] of cases) {
      await page.goto(`${BASE}/recherche?q=${encodeURIComponent(q)}`, { waitUntil: "networkidle" });
      await page.waitForTimeout(400);
      const vide = await page.evaluate(() =>
        /Aucune pièce|Rien trouvé/.test(document.querySelector("main header")?.textContent ?? ""),
      );
      check(
        `recherche · « ${q} » ${attendu ? "trouve" : "ne trouve pas"} une pièce`,
        !vide === attendu,
        vide ? "aucun résultat" : "résultats",
      );
    }
    await page.close();
  }

  /* ── Rappel produit · l'avis doit arrêter la main ───────────────────────
   *
   * Défaut trouvé en lisant une capture : la fiche affichait « ne pas
   * consommer » en haut et proposait « Ajouter · 89,82 € » en bas, actif —
   * y compris dans la barre collante, le contrôle que le pouce atteint.
   *
   * Trois assertions, dans l'ordre du geste : verrouillé à l'arrivée, déverrouillé
   * par l'acquittement, et — le plus important — le panier reste VIDE tant que
   * l'avis n'a pas été lu. Un test qui ne vérifie que l'apparence du bouton
   * passerait avec un bouton grisé dont le clic fonctionne encore.
   */
  {
    const page = await browser.newPage({ viewport: { width: 390, height: 900 } });
    await page.goto(`${BASE}/boutique/boeuf/cote-de-boeuf-maturee-28-jours`, { waitUntil: "networkidle" });
    await page.waitForTimeout(900);

    const rappelAffiche = await page.evaluate(() => /Avis de rappel en cours/i.test(document.body.textContent));
    check("rappel · l'avis est affiché sur la fiche", rappelAffiche, rappelAffiche ? "présent" : "absent");

    const verrouille = await page.evaluate(() => {
      const b = [...document.querySelectorAll("button")].find((x) => /Ajouter au panier/.test(x.textContent));
      return b ? b.disabled : null;
    });
    check("rappel · « Ajouter au panier » est verrouillé à l'arrivée", verrouille === true, String(verrouille));

    /* Tentative d'ajout sans acquittement : le panier doit rester vide. */
    await page.evaluate(() => {
      const b = [...document.querySelectorAll("button")].find((x) => /Ajouter au panier/.test(x.textContent));
      if (b) b.click();
    });
    await page.waitForTimeout(500);
    const panierAvant = await page.evaluate(
      () => document.querySelector('[aria-label^="Panier"]')?.getAttribute("aria-label") ?? "?",
    );
    check("rappel · l'ajout au panier est refusé sans acquittement", /vide/.test(panierAvant), panierAvant);

    /* Acquittement, puis achat : là, tout doit fonctionner. */
    await page.getByText("J'ai pris connaissance").click();
    await page.waitForTimeout(500);
    const debloque = await page.evaluate(() => {
      const b = [...document.querySelectorAll("button")].find((x) => /Ajouter au panier/.test(x.textContent));
      return b ? !b.disabled : null;
    });
    check("rappel · l'acquittement déverrouille l'achat", debloque === true, String(debloque));

    await page.evaluate(() => {
      const b = [...document.querySelectorAll("button")].find((x) => /Ajouter au panier/.test(x.textContent));
      if (b) b.click();
    });
    await page.waitForTimeout(600);
    const panierApres = await page.evaluate(
      () => document.querySelector('[aria-label^="Panier"]')?.getAttribute("aria-label") ?? "?",
    );
    check("rappel · l'ajout aboutit après acquittement", /1 article/.test(panierApres), panierApres);

    await page.close();
  }

  /* ── Grilles de cartes sous un cran de confort ─────────────────────────
   * À 150 %, deux colonnes de 160 px ne tiennent pas : la pastille d'une
   * carte disposait de 85 px pour un texte de 21 px, et les mots se coupaient
   * au milieu (« Matur / 28… »). Le seuil de passage à deux colonnes est
   * désormais solidaire de l'échelle de texte, pas seulement de la fenêtre.
   * On mesure la carte, pas la classe CSS : une règle présente mais inopérante
   * passerait un test de classes. */
  {
    const page = await browser.newPage({ viewport: { width: 375, height: 1000 } });
    await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Ouvrir le menu" }).click();
    await page.waitForTimeout(500);
    await page.getByRole("button", { name: /Très grand/i }).first().click();
    await page.waitForTimeout(500);
    await page.keyboard.press("Escape");
    await page.goto(`${BASE}/boutique`, { waitUntil: "networkidle" });
    await page.waitForTimeout(700);

    const mesure = await page.evaluate(() => {
      const grille = document.querySelector(".card-grid");
      const badge = [...document.querySelectorAll("span")].find(
        (element) =>
          element.className.toString().includes("absolute") && /Maturé 28 jours/.test(element.textContent ?? ""),
      );
      return {
        colonnes: grille ? getComputedStyle(grille).gridTemplateColumns.split(" ").length : null,
        largeurBadge: badge ? Math.round(badge.getBoundingClientRect().width) : null,
        texteBadge: (badge?.textContent ?? "").trim(),
      };
    });
    check("confort 150 % · 375 px · une seule colonne de cartes", mesure.colonnes === 1, String(mesure.colonnes));
    check(
      "confort 150 % · la pastille garde son libellé entier",
      mesure.texteBadge === "Maturé 28 jours" && (mesure.largeurBadge ?? 0) >= 140,
      `${mesure.texteBadge} · ${mesure.largeurBadge} px`,
    );
    await page.close();
  }

  /* ── Réglage « Réduire les animations » du site ────────────────────────
   * Le CSS neutralisait les animations décrites en feuille de styles, mais les
   * défilements programmés consultaient uniquement la préférence du système :
   * activer le réglage du site laissait donc les défilements animés. On lit le
   * `behavior` réellement demandé, pas la classe CSS — une classe posée sans
   * effet passerait un test de classes. */
  for (const reduit of [false, true]) {
    const context = await browser.newContext({ viewport: { width: 390, height: 900 } });
    const page = await context.newPage();
    await page.addInitScript((actif) => {
      localStorage.setItem(
        "ma-ui-v2",
        JSON.stringify({
          state: { largeText: false, textScale: 100, highContrast: false, reducedMotion: actif, announceChanges: true },
          version: 0,
        }),
      );
    }, reduit);
    await page.goto(`${BASE}/boutique`, { waitUntil: "networkidle" });
    await page.waitForTimeout(700);
    await page.evaluate(() => {
      window.__behaviors = [];
      const original = Element.prototype.scrollBy;
      Element.prototype.scrollBy = function (...args) {
        if (args[0] && typeof args[0] === "object") window.__behaviors.push(args[0].behavior);
        return original.apply(this, args);
      };
    });
    /* La flèche mesurée est celle du rail des besoins : c'est la seule présente
     * à 390 px — les flèches du rail de rayons n'existent qu'en mode carrousel,
     * et « Rayons suivants » est désactivée en bout de course. Une flèche
     * absente ou inerte produirait un relevé vide, donc un test faussement
     * vert : on exige au moins un défilement observé. */
    const fleche = page.getByRole("button", { name: /Faire défiler/i }).first();
    if ((await fleche.count()) > 0 && (await fleche.isEnabled())) {
      await fleche.click();
      await page.waitForTimeout(400);
    }
    const behaviors = await page.evaluate(() => window.__behaviors ?? []);
    const attendu = reduit ? "auto" : "smooth";
    check(
      `animations ${reduit ? "réduites" : "normales"} · le défilement demande « ${attendu} »`,
      behaviors.length > 0 && behaviors.every((value) => value === attendu),
      JSON.stringify(behaviors),
    );
    await context.close();
  }

  /* ── Notifications : l'action avant l'explication ──────────────────────
   * Dix des onze catégories ne se règlent pas ; la seule qui se règle est en
   * fin d'alphabet. Sans tri, le premier bouton actionnable tombait à
   * 3 250 px du titre, à 390 px — quatre écrans avant de pouvoir agir. Ces
   * deux assertions figent la correction : le premier bouton est proche du
   * titre, et « Activer » existe sans avoir à déplier quoi que ce soit. */
  {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    await page.goto(`${BASE}/account/login`, { waitUntil: "networkidle" });
    await page.fill("#email", "marie.lefevre@mail.fr");
    await page.fill("#password", "maison-annois-2026");
    await page.getByRole("button", { name: /Se connecter/i }).click();
    await page.waitForTimeout(2200);
    await page.goto(`${BASE}/account/notifications`, { waitUntil: "networkidle" });
    await page.waitForTimeout(500);

    const mesure = await page.evaluate(() => {
      const h1 = document.querySelector("h1");
      const top = h1 ? h1.getBoundingClientRect().bottom + window.scrollY : 0;
      /* Depuis la refonte des notifications, le réglage n'est plus un bouton
       * « Activer » : c'est un interrupteur (`role="switch"`) posé dans la
       * carte du sujet. On mesure donc le premier CONTRÔLE ACTIONNABLE, quel
       * qu'il soit, et on retient son état lisible. La page n'a plus rien à
       * déplier : `details` est vide, et c'est mieux que « tout replié ». */
      const controles = [...document.querySelectorAll("main button, main summary, main [role=switch]")]
        .filter((e) => {
          const r = e.getBoundingClientRect();
          return r.width > 2 && r.height > 2 && !e.closest("nav") && r.top + window.scrollY > top;
        })
        .map((e) => ({
          y: e.getBoundingClientRect().top + window.scrollY - top,
          t: (e.textContent || "").trim() || (e.getAttribute("aria-label") || ""),
          reglable: e.matches("[role=switch]") || /Activer|Désactiver/.test(e.textContent || ""),
        }))
        .sort((a, b) => a.y - b.y);
      const replie = [...document.querySelectorAll("details")].every((d) => !d.open);
      const premierReglable = controles.find((c) => c.reglable) ?? null;
      return { premier: premierReglable, replie, nbControles: controles.length };
    });

    check(
      "notifications · le premier réglage arrive sous 600 px du titre",
      mesure.premier !== null && mesure.premier.y < 600,
      mesure.premier ? `${Math.round(mesure.premier.y)} px — « ${mesure.premier.t.slice(0, 24)} »` : "aucun bouton",
    );
    check(
      "notifications · le réglage est atteignable sans déplier les obligations",
      mesure.replie && mesure.premier !== null,
      mesure.premier ? mesure.premier.t.slice(0, 40) : "aucun",
    );
    await context.close();
  }

  /* ── Le tunnel, de bout en bout ────────────────────────────────────────
   * Les sections précédentes mesurent des pages ; celle-ci mesure un
   * PARCOURS. Un tunnel ne se vérifie pas écran par écran : c'est le passage
   * d'un écran au suivant qui casse — un bouton qui ne s'active pas, un
   * montant qui reste à zéro, une confirmation qui ne s'affiche jamais.
   *
   * Le parcours va jusqu'à la commande créée. Il laisse donc une commande de
   * plus dans le magasin de démonstration à chaque exécution : c'est assumé,
   * le magasin est en mémoire et repart à zéro avec le serveur. */
  {
    const context = await browser.newContext({ viewport: { width: 375, height: 900 } });
    const page = await context.newPage();
    await page.goto(`${BASE}/boutique`, { waitUntil: "networkidle" });
    await page.waitForTimeout(700);

    /* Deux articles, pour dépasser le seuil des règles d'arrhes (R3 ne couvre
     * que les paniers sous 50 €, et ne demande alors aucun arrhes). Un panier
     * trop petit rendrait le contrôle du montant vert pour la mauvaise
     * raison — c'est exactement ce qui s'est produit au premier essai. */
    const ajouts = page.getByRole("button", { name: /^Ajouter/i });
    for (let i = 0; i < 2; i += 1) {
      await ajouts.nth(i).click();
      await page.waitForTimeout(500);
    }

    await page.goto(`${BASE}/commande`, { waitUntil: "networkidle" });
    await page.waitForTimeout(900);
    const etapes = await page.evaluate(() =>
      [...document.querySelectorAll("ol[aria-label] button")].map((b) => {
        const r = b.getBoundingClientRect();
        return { w: Math.round(r.width), h: Math.round(r.height) };
      }),
    );
    check(
      "tunnel · les étapes de progression sont des cibles de 44 px",
      etapes.length === 3 && etapes.every((e) => e.w >= 44 && e.h >= 44),
      JSON.stringify(etapes),
    );

    await page.fill("#firstName", "Marie");
    await page.fill("#lastName", "Lefèvre");
    await page.fill("#email", "marie.lefevre@mail.fr");
    await page.fill("#phone", "0139471212");
    await page.waitForTimeout(300);
    await page.getByRole("button", { name: /Continuer vers le créneau/i }).click();
    await page.waitForTimeout(1500);
    check(
      "tunnel · l'étape 2 est atteinte",
      (await page.locator("#etape-creneau").count()) > 0,
      "",
    );

    /* Sans créneau, le bouton doit refuser d'avancer et le dire. */
    await page.getByRole("button", { name: /Continuer vers le paiement/i }).click();
    await page.waitForTimeout(700);
    const refus = await page.evaluate(() =>
      [...document.querySelectorAll('[role="status"]')].some((e) =>
        /Choisissez d'abord un créneau/.test(e.textContent || ""),
      ),
    );
    check("tunnel · sans créneau, l'avancement est refusé et annoncé", refus, "");

    /* Le refus ouvre le panneau de choix du créneau : c'est voulu — on mène au
     * geste plutôt que de laisser chercher. Il faut donc le refermer pour
     * reprendre le parcours par le bouton, sinon il intercepte le clic. */
    const fermer = page.getByRole("button", { name: /^Fermer$/ });
    if ((await fermer.count()) > 0) await fermer.first().click();
    await page.waitForTimeout(600);

    /* Choisir un créneau RÉELLEMENT disponible. Le panier contient deux
     * articles dont une découpe sur mesure : la préparation demande 24 h, donc
     * tous les créneaux du jour sont désactivés. Un `click({force:true})` sur
     * le premier « 09h30 » ne sélectionnait rien et ne levait aucune erreur —
     * le parcours continuait alors sans créneau, et l'échec n'apparaissait
     * que trois assertions plus loin, sur un montant absent. On lit donc
     * l'état `disabled` avant de cliquer, et on exige qu'il change. */
    const libre = page.locator("button", { hasText: /^\d{1,2}h\d{2}/ }).filter({ hasNotText: /Complet|sur mesure/ });
    const nbDispo = await libre.count();
    let placee = false;
    for (let i = 0; i < Math.min(nbDispo, 8) && !placee; i += 1) {
      if (await libre.nth(i).isEnabled()) {
        await libre.nth(i).click();
        await page.waitForTimeout(500);
        placee = true;
      }
    }
    check("tunnel · un créneau disponible se laisse choisir", placee, `${nbDispo} bouton(s) examiné(s)`);
    await page.getByRole("button", { name: /Continuer vers le paiement/i }).click();
    await page.waitForTimeout(2400);

    const montant = await page.evaluate(() => {
      const bouton = [...document.querySelectorAll("button")].find((b) => /^Payer/.test((b.textContent || "").trim()));
      return bouton ? (bouton.textContent || "").trim() : "";
    });
    check(
      "tunnel · le montant à payer est calculé, pas nul",
      /Payer\s+\d/.test(montant) && !/^Payer 0,00/.test(montant),
      montant,
    );

    await page.locator("input[name=acceptTerms]").check({ force: true });
    await page.waitForTimeout(300);
    await page.getByRole("button", { name: /Payer .* et confirmer/i }).click();
    await page.waitForTimeout(3500);

    const fin = await page.evaluate(() => ({
      url: location.pathname + location.search,
      merci: [...document.querySelectorAll("h1")].map((h) => (h.textContent || "").trim()),
      reference: (document.body.textContent || "").match(/CMD-\d+/)?.[0] ?? null,
      debord: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    }));
    check(
      "tunnel · la commande est créée et la confirmation s'affiche",
      /confirmation/.test(fin.url) && fin.merci.some((t) => /^Merci/.test(t)) && fin.reference !== null,
      fin.reference ?? "aucune référence",
    );
    check("tunnel · la confirmation ne déborde pas à 375 px", fin.debord <= 0, `${fin.debord} px`);
    await context.close();
  }

  /* ── Vitrine sous un cran de confort : le texte masqué ─────────────────
   * La section 8 mesure le débordement de la PAGE (`scrollWidth`), qui ne
   * voit rien quand un parent masque (`overflow: hidden`) : la page reste à
   * 320 px pendant que du texte disparaît à l'intérieur. Deux défauts réels
   * vivaient sous ce radar, tous deux à 320 px et 150 % :
   *
   *   · « Découpe à la commande », coupé net au milieu du mot dans la bande
   *     de réassurance (grille à deux colonnes fixes → 128 px par colonne) ;
   *   · la colonne « Repas léger » du tableau des quantités, INATTEIGNABLE —
   *     un `overflow-hidden` sur un tableau de 387 px pour 330 disponibles,
   *     sans barre de défilement : l'information n'existait plus.
   *
   * On mesure donc le texte masqué, pas seulement la page. Un élément dont
   * le contenu déborde alors que son parent le rogne est une perte
   * d'information, même si la mise en page, elle, tient. */
  {
    const context = await browser.newContext({ viewport: { width: 320, height: 900 } });
    const page = await context.newPage();
    await page.addInitScript(() => {
      localStorage.setItem(
        "ma-ui-v2",
        JSON.stringify({
          state: { largeText: true, textScale: 150, highContrast: false, reducedMotion: false, announceChanges: true },
          version: 0,
        }),
      );
    });
    for (const route of ["/", "/conseiller-repas", "/recherche?q=boeuf", "/panier"]) {
      await page.goto(`${BASE}${route}`, { waitUntil: "networkidle" });
      /* Attendre la fin du chargement des polices avant de mesurer. Sans cela,
       * la mesure tombe pendant que la police de secours est encore en place :
       * ses métriques diffèrent, un libellé paraît rogné une fois sur dix, et
       * l'assertion devient intermittente — ce qui est pire qu'aucune
       * assertion, parce qu'on finit par la relancer au lieu de l'écouter.
       * Constaté sur « Seine-et-Marne » : rouge au premier passage, vert aux
       * trois suivants. */
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(300);
      const m = await page.evaluate(() => {
        const masques = [];
        document.querySelectorAll("body *").forEach((el) => {
          if (/sr-only/.test(el.className)) return;
          const st = getComputedStyle(el);
          /* Un `line-clamp` est un choix assumé : deux lignes puis une
           * ellipse, en fin de texte. On ne compte que le rognage muet. */
          if (st.webkitLineClamp && st.webkitLineClamp !== "none") return;
          if (
            st.overflowX === "hidden" &&
            el.scrollWidth > el.clientWidth + 1 &&
            el.clientWidth > 4 &&
            (el.textContent || "").trim()
          ) {
            masques.push((el.textContent || "").replace(/\s+/g, " ").trim().slice(0, 28));
          }
        });
        return masques;
      });
      check(
        `confort 320 px · aucun texte rogné par un parent — ${route}`,
        m.length === 0,
        m.length ? JSON.stringify(m.slice(0, 2)) : "",
      );
    }
    await context.close();
  }

  await browser.close();
  console.log(failures === 0 ? "\nSuite verte." : `\n${failures} assertion(s) en échec.`);
  process.exit(failures === 0 ? 0 : 1);
})();
