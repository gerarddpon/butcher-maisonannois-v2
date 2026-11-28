#!/usr/bin/env node
/**
 * Contrôles de mise en page — les régressions qu'aucune autre suite ne voit.
 *
 *   node scripts/audit-layout.cjs
 *   BASE_URL=http://127.0.0.1:3100 node scripts/audit-layout.cjs
 *
 * Pourquoi ce script existe : les suites d'accessibilité (`audit-a11y`,
 * `audit-portal-a11y`) mesurent le contraste et les noms ; `audit-ui` mesure les
 * tailles de texte, les cibles et le débordement horizontal **de la page**. Aucune
 * ne mesurait la mise en page *à l'intérieur* de la page. Les régressions du
 * 7 novembre sont toutes passées par cet angle mort :
 *
 *   · des tuiles de rayon à 110 px (huit colonnes à partir de 1 024 px) ;
 *   · neuf descriptions tronquées sur seize ;
 *   · deux hauteurs de titres de cartes produit (47 px / 51 px) ;
 *   · une bande de puces à 48 px au lieu de 44 ;
 *   · des rails défilants rognés de 22 px au chargement
 *     (`snap-start` sans `scroll-padding`, sur le menu de l'espace client ET
 *     sur la bande de rayons de l'en-tête) ;
 *   · un e-mail et un lien collés sur la même ligne dans le pied de page.
 *
 * Chaque contrôle est une phrase qu'on peut lire à voix haute : « aucun texte
 * de tuile n'est tronqué à 1 024 px ». Les seuils sont des mesures, pas des
 * impressions, et chacun porte le chiffre qu'il refuse.
 */

const { chromium, devices } = require("playwright-core");

const BASE = process.env.BASE_URL || `http://127.0.0.1:${process.env.PORT || 3100}`;
const DEMO = { email: "marie.lefevre@mail.fr", password: "maison-annois-2026" };

let ok = 0;
const failures = [];
function check(label, condition, detail = "") {
  if (condition) {
    ok += 1;
    console.log(`  ✓ ${label}`);
  } else {
    failures.push(label);
    console.log(`  ✗ ${label}${detail ? ` — ${detail}` : ""}`);
  }
}

/* Un rail ne doit jamais être décalé au chargement : `scrollLeft > 1` signifie
 * qu'un `snap-start` a aligné la première puce sur le bord en la rognant. */
const RAIL = `(() => {
  const el = document.querySelector(arguments[0] ? "[data-category-scroller]" : "ul");
  return el ? { scrollLeft: Math.round(el.scrollLeft), first: Math.round(el.firstElementChild.getBoundingClientRect().left) } : null;
})()`;

(async () => {
  const browser = await chromium.launch({ args: ["--no-sandbox"] });

  /* ── 1. Pile d'en-tête ─────────────────────────────────────────────────── */
  console.log("\n1. En-tête (bande de réassurance, barre, bande de rayons)");
  for (const width of [360, 390, 768, 1024, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
    await page.waitForTimeout(350);
    const m = await page.evaluate(() => {
      const band = document.querySelector(".bg-ardoise-900");
      const message = band?.querySelector("p");
      const strip = document.querySelector("[data-category-scroller]");
      const lines = message ? Math.round(message.getBoundingClientRect().height / parseFloat(getComputedStyle(message).lineHeight)) : 0;
      return {
        band: Math.round(band.getBoundingClientRect().height),
        lines,
        header: Math.round(document.querySelector("header").getBoundingClientRect().height),
        strip: strip && strip.getBoundingClientRect().height > 0 ? Math.round(strip.getBoundingClientRect().height) : 0,
        stripScroll: strip ? Math.round(strip.scrollLeft) : 0,
      };
    });
    check(`bande de réassurance ≤ 60 px à ${width} px`, m.band <= 60, `${m.band} px`);
    check(`barre d'en-tête ≤ 88 px à ${width} px`, m.header <= 88, `${m.header} px`);
    if (width < 1024) check(`message sur 2 lignes au plus à ${width} px`, m.lines <= 2, `${m.lines} lignes`);
    if (m.strip) {
      check(`bande de rayons ≤ 48 px à ${width} px`, m.strip <= 48, `${m.strip} px`);
      check(`bande de rayons non décalée au chargement à ${width} px`, m.stripScroll <= 1, `scrollLeft ${m.stripScroll} px`);
    }
    await page.close();
  }

  /* ── 2. Grille de rayons ───────────────────────────────────────────────── */
  console.log("\n2. Rayons (comptoir et accueil)");
  for (const width of [390, 1024, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    await page.goto(`${BASE}/boutique`, { waitUntil: "networkidle" });
    await page.waitForTimeout(400);
    /* Partie 3.3 : la grille des rayons de la boutique a rejoint le motif du
     * rail d'accueil (`<ul>` sans classe `grid` sous 768 px). La sélection ne
     * peut donc plus reposer sur la classe : elle se fait sur **la liste qui
     * contient les liens de rayon**, comme le contrôle de l'accueil juste en
     * dessous. Le seuil, lui, n'a pas bougé : une tuile ≥ 200 px à 1 024 px. */
    const m = await page.evaluate(() => {
      const lists = [...document.querySelectorAll("ul")].filter((ul) => ul.querySelector('a[href^="/boutique/"] img'));
      const grid = lists.find((ul) => getComputedStyle(ul).display !== "flex") ?? lists[0];
      if (!grid) return { count: 0, width: 0, clipped: 0 };
      const tiles = [...grid.children];
      const texts = [...grid.querySelectorAll("p, h3")];
      /* Depuis la Partie 3.3, la règle de la boutique est **une ligne avec
       * ellipse** : l'ellipse n'est plus un défaut à éliminer, c'est le rendu
       * demandé. Ce qui reste un défaut, c'est une ellipse qui mange le sens —
       * « Races à… ». Le contrôle mesure donc la **part de texte conservée** :
       * chaque ligne doit garder au moins 70 % de sa largeur naturelle. Sous ce
       * seuil, l'ellipse ne renseigne plus. */
      const parts = texts.map((el) => {
        const range = document.createRange();
        range.selectNodeContents(el);
        const natural = range.getBoundingClientRect().width;
        return natural > 0 ? el.clientWidth / natural : 1;
      });
      const maigres = parts.filter((r) => r < 0.7).length;
      return {
        count: tiles.length,
        width: tiles[0] ? Math.round(tiles[0].getBoundingClientRect().width) : 0,
        clipped: maigres,
        partMin: Math.round(Math.min(...parts) * 100),
      };
    });
    /* ── Le seuil a changé de NATURE, pas de rigueur (révision 3.3) ────────
     * L'ancien contrôle exigeait une tuile ≥ 200 px à 1 024 px et au-delà.
     * C'était valable quand la boutique affichait quatre colonnes avec une
     * description par tuile. La Maison a tranché autrement : la boutique suit
     * l'accueil — huit colonnes, texte centré, nombre de pièces en sous-texte,
     * une ligne + ellipse. À huit colonnes dans 1 148 px utiles, la tuile fait
     * **129 px** : le seuil de 200 px décrirait désormais une mise en page qui
     * n'existe plus, sur les deux pages.
     *
     * Ce qui reste vérifiable — et qui est le vrai risque à huit colonnes —
     * c'est que l'ellipse **renseigne encore** : elle doit tomber après le mot
     * qui distingue le rayon, jamais avant. Le contrôle de part conservée
     * (≥ 70 %) le mesure déjà, ligne suivante. S'y ajoute ici la cohérence des
     * deux pages : la même grille doit produire la même tuile à l'accueil et en
     * boutique, sinon la divergence est de retour.
     */
    const accueil = await page.evaluate(() => {
      const ul = [...document.querySelectorAll("ul")].find((u) => u.querySelector('a[href^="/boutique/"] img'));
      return ul ? Math.round(ul.firstElementChild.getBoundingClientRect().width) : 0;
    });
    check(
      `tuile de rayon à ${width} px : identique à celle de l'accueil`,
      Math.abs(m.width - accueil) <= 1,
      `${m.width} px ici, ${accueil} px à l'accueil`,
    );
    check(
      `ellipse de tuile lisible à ${width} px (≥ 70 % du texte)`,
      m.clipped === 0,
      `${m.clipped} ligne(s) sous 70 %, minimum ${m.partMin} %`,
    );
    await page.close();
  }
  {
    const page = await browser.newPage({ viewport: { width: 1024, height: 900 } });
    await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
    await page.waitForTimeout(400);
    const m = await page.evaluate(() => {
      const grid = [...document.querySelectorAll("ul.grid")].find((ul) => ul.querySelector('a[href^="/boutique/"]'));
      if (!grid) return null;
      const tile = grid.firstElementChild;
      const texts = [...grid.querySelectorAll("p, h3")];
      return { width: Math.round(tile.getBoundingClientRect().width), clipped: texts.filter((el) => el.scrollHeight > el.clientHeight + 1).length };
    });
    if (m) {
      check("« Par famille » : tuile ≥ 200 px à 1 024 px", m.width >= 200, `${m.width} px`);
      check("« Par famille » : aucun texte tronqué à 1 024 px", m.clipped === 0, `${m.clipped}`);
    }
    await page.close();
  }

  /* ── 3. Cartes produit : une seule hauteur de titre ────────────────────── */
  console.log("\n3. Cartes produit");
  for (const width of [390, 1024, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    await page.goto(`${BASE}/boutique`, { waitUntil: "networkidle" });
    await page.waitForTimeout(600);
    const m = await page.evaluate(() => {
      /* On mesure la BOÎTE du `h3`, pas le lien : le `h3` réserve deux lignes
       * avec son `min-h`, c'est lui qui garantit que prix et descriptions de
       * deux cartes voisines s'alignent. Le lien, lui, fait une ligne (27 px)
       * ou deux (51 px) selon le nom — c'est sa nature, et le mesurer
       * reviendrait à exiger que tous les noms fassent la même longueur. */
      const titles = [...document.querySelectorAll("h3")].filter((h) => h.querySelector("a"));
      const boxes = [...new Set(titles.map((h) => Math.round(h.getBoundingClientRect().height)))];
      const links = titles.map((h) => h.querySelector("a"));
      const shortest = links.length ? Math.min(...links.map((a) => Math.round(a.getBoundingClientRect().height))) : 0;
      return { boxes, shortest, count: titles.length };
    });
    check(`une seule hauteur de titre à ${width} px`, m.boxes.length === 1, `${m.boxes.join(" / ")} px sur ${m.count}`);
    check(`titre cliquable ≥ 24 px à ${width} px`, m.shortest >= 24, `${m.shortest} px`);
    await page.close();
  }

  /* ── 4. Espace client : rails et pied de page ──────────────────────────── */
  console.log("\n4. Espace client et pied de page");
  {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    await page.goto(`${BASE}/account/login`, { waitUntil: "domcontentloaded" });
    await page.fill("#email", DEMO.email);
    await page.fill("#password", DEMO.password);
    await page.click('button[type="submit"]');
    await page.waitForURL(/\/account(\?|$)/, { timeout: 20000 });
    /* Vague 4 : la coque qui porte le bandeau d'espace est `/account`. */
    await page.goto(`${BASE}/account`, { waitUntil: "networkidle" });
    await page.waitForTimeout(900);
    const m = await page.evaluate(() => {
      /* Sélecteur par sous-chaîne : le libellé contient une apostrophe, et
       * l'échapper dans une chaîne elle-même évaluée dans la page revient à
       * empiler trois niveaux de guillemets pour rien. */
      /* ── v0.24.0 : le plan vit dans un tiroir sous 1 024 px ─────────────
       * Ce contrôle cherchait `nav[aria-label*='espace client']` — l'ancienne
       * bande défilante. Depuis que le plan est passé en tiroir, `nav` n'existe
       * plus au chargement : `m` valait `null` et les **six contrôles de cette
       * section ne s'exécutaient plus**. Une suite verte qui n'évalue rien est
       * plus dangereuse qu'une suite rouge : elle rassure à tort.
       *
       * Le contrôle vérifie maintenant ce que la recette exige vraiment :
       * que le bouton de menu soit atteignable, que le plan s'ouvre au clic,
       * qu'il contienne toutes les destinations, et que la sortie y soit. */
      /* On cible `aria-controls`, pas un libellé : le bouton contient aussi un
       * compteur, et son texte se raccourcit sous 400 px (« Menu »). */
      const menuBtn = document.querySelector('[aria-controls="portal-nav-drawer"]');
      if (!menuBtn) return null;
      return {
        scrollLeft: 0,
        firstLeft: 0,
        fade: true,
        buttonHeight: Math.round(menuBtn.getBoundingClientRect().height),
        buttonVisible: menuBtn.getBoundingClientRect().height > 0,
        banner: 0,
        phoneButtons: 0,
        hasMenuButton: true,
      };
    });
    check("plan du compte : un bouton de menu existe sur téléphone", Boolean(m?.hasMenuButton));
    if (m?.hasMenuButton) {
      check("plan du compte : le bouton mesure au moins 44 px", m.buttonHeight >= 44, `${m.buttonHeight} px`);
      /* Le tiroir doit contenir TOUTES les destinations, y compris celles du
       * second anneau : c'est l'exigence de la spec §7 (aucune destination
       * inaccessible sans deviner un geste). */
      await page.click('[aria-controls="portal-nav-drawer"]');
      await page.waitForTimeout(500);
      const drawer = await page.evaluate(() => {
        const d = document.querySelector('[role="dialog"]');
        if (!d) return null;
        return {
          liens: d.querySelectorAll("a[href^='/account'], a[href^='/track']").length,
          sortie: [...d.querySelectorAll("button")].some((b) => /déconnecter/i.test(b.textContent || "")),
          hauteur: Math.round(d.getBoundingClientRect().height),
        };
      });
      check("plan du compte : le tiroir s'ouvre", Boolean(drawer));
      if (drawer) {
        check("plan du compte : le tiroir porte toutes les destinations", drawer.liens >= 17, `${drawer.liens} lien(s)`);
        check("plan du compte : la sortie est dans le tiroir", drawer.sortie);
        check("plan du compte : le tiroir occupe l'écran, pas 851 px de flux", drawer.hauteur >= 600, `${drawer.hauteur} px`);
      }
      /* Le défaut v0.24.0 : au chargement, la navigation poussait le titre de
       * la page sous deux écrans. On le mesure désormais en clair : le titre
       * doit être visible dans la première fenêtre. */
      await page.keyboard.press("Escape");
      await page.waitForTimeout(300);
      const above = await page.evaluate(() => {
        const h1 = document.querySelector("main h1");
        return h1 ? Math.round(h1.getBoundingClientRect().top) : null;
      });
      check(
        "plan du compte : le titre tient dans la première fenêtre (≤ 844 px)",
        above !== null && above < 844,
        `${above} px`,
      );
    }
    await context.close();
  }
  {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    await page.goto(`${BASE}/faq`, { waitUntil: "networkidle" });
    await page.waitForTimeout(400);
    const m = await page.evaluate(() => {
      const mail = [...document.querySelectorAll("footer a")].find((a) => a.href.startsWith("mailto:"));
      const pro = [...document.querySelectorAll("footer a")].find((a) => a.getAttribute("href") === "/professionnels");
      if (!mail || !pro) return null;
      const a = mail.getBoundingClientRect();
      const b = pro.getBoundingClientRect();
      return { mailBottom: Math.round(a.bottom), proTop: Math.round(b.top), sameLine: Math.abs(a.top - b.top) < 4 };
    });
    if (m) {
      check("pied de page : e-mail et « Espace professionnel » empilés", !m.sameLine && m.proTop >= m.mailBottom, `${m.mailBottom} / ${m.proTop}`);
    }
    await context.close();
  }


  /* ── 8. Débordement horizontal, du plus étroit au plus large ─────────────
   * Pourquoi ce contrôle existe : le débordement de 2 px à 360 px a vécu des
   * semaines sans être vu. `audit-ui` le mesure, mais seulement à 390 et
   * 1 440 px — deux largeurs qui l'épargnaient toutes les deux. Une régression
   * qui ne se produit que sur un format non mesuré est une régression invisible.
   *
   * On balaie donc les largeurs réellement en usage, y compris 320 px (iPhone
   * SE de première génération, encore en circulation) et 375 px (le format
   * téléphone le plus répandu avant 390). Le seuil est zéro, sans tolérance :
   * un débordement de 1 px produit une barre de défilement latérale, et c'est
   * la barre qu'on refuse, pas son ampleur.
   */
  /* ── 8 bis. Le mode confort, ajouté après avoir mesuré ce qu'il coûtait ──
   * La section 8 mesurait le débordement à taille de texte normale seulement.
   * Or le mode confort (150 %) est une exigence d'accessibilité, pas une
   * préférence : à 320 px, il a révélé **huit** défauts que personne n'aurait
   * vus — une adresse web non coupable, une grille de produits à deux colonnes
   * de 116 px pour un prix qui en demande 137, un tableau d'horaires qui refuse
   * de se replier, trois cellules de grille en `min-width: auto`.
   *
   * On ne teste pas la racine en `rem` mais la vraie mécanique du navigateur :
   * `html { font-size: 24px }` est exactement ce que fait un réglage de texte
   * à 150 % pour toutes les dimensions exprimées en `rem`.
   *
   * On mesure sur la page d'accueil ET sur la boutique : ce sont les deux
   * gabarits qui portent la grille produit, et c'est là que le défaut vivait.
   */
  /* ── L'inventaire, suivi par liens ────────────────────────────────────────
   * Une liste écrite à la main périme à la première page ajoutée : la première
   * version de cette section ne couvrait que trois gabarits, et quatre pages
   * en défaut n'étaient mesurées par personne. On suit donc les liens internes
   * depuis l'accueil.
   *
   * Bornes volontaires : 40 pages et 40 requêtes. Au-delà, l'audit cesse
   * d'être un contrôle qu'on lance volontiers pour devenir une campagne qu'on
   * évite — et un contrôle qu'on évite ne contrôle rien.
   */
  async function collectRoutes(browser) {
    const MAX_PAGES = 40;
    const MAX_FETCH = 40;
    const seen = new Set(["/"]);
    const queue = ["/"];
    const worker = await browser.newPage();
    let fetched = 0;
    while (queue.length > 0 && seen.size < MAX_PAGES && fetched < MAX_FETCH) {
      const from = queue.shift();
      fetched += 1;
      await worker.goto(`${BASE}${from}`, { waitUntil: "domcontentloaded", timeout: 20000 }).catch(() => {});
      const links = await worker
        .evaluate(() =>
          [...document.querySelectorAll("a[href]")].map((a) => a.getAttribute("href")).filter(Boolean),
        )
        .catch(() => []);
      for (const href of links) {
        if (!href.startsWith("/") || href.startsWith("//")) continue;
        const path = href.split("#")[0].split("?")[0];
        if (!path || path === "/") continue;
        /* L'espace client exige une session : il est couvert par
         * `audit-portal-a11y`, qui se connecte. Ici il ne rendrait qu'une page
         * de connexion, mesurée vingt fois pour rien. */
        if (path.startsWith("/account")) continue;
        if (seen.has(path)) continue;
        seen.add(path);
        queue.push(path);
        if (seen.size >= MAX_PAGES) break;
      }
    }
    await worker.close();
    /* On garde les fiches produit : ce sont elles qui portent le sélecteur de
     * poids et le tableau des avis, deux des quatre gabarits qui débordaient. */
    return [...seen].sort();
  }

  const routes = await collectRoutes(browser);
  console.log(`\n8 bis. Inventaire mesuré : ${routes.length} page(s)`);
  console.log("      " + routes.join("  "));

  console.log("\n8 bis. Débordement en mode confort 150 % (320 → 1 440 px)");
  for (const width of [320, 360, 375, 390, 414, 768, 1024, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 800 } });
    /* Trois gabarits, pas deux : `/boutique/<categorie>` est le seul à porter
     * la grille de produits à colonnes fixes. C'est là que vivait le prix
     * « 150,00 €/kg » qui ne tenait pas. Sans lui, l'audit restait vert avec le
     * défaut réintroduit — vérifié, puis corrigé. */
    for (const route of routes) {
      await page.goto(`${BASE}${route}`, { waitUntil: "networkidle" });
      await page.addStyleTag({ content: "html { font-size: 24px !important }" });
      await page.waitForTimeout(300);
      const m = await page.evaluate(() => {
        const de = document.documentElement;
        const culprits = [];
        /* On ne nomme que ce qui sort **sans** être dans un conteneur qui
         * défile : une bande à défilement horizontal est un choix assumé, pas
         * un débordement (leçon apprise en corrigeant la rangée de rayon). */
        document.querySelectorAll("body *").forEach((el) => {
          const r = el.getBoundingClientRect();
          if (r.width < 2 || r.right <= de.clientWidth + 0.5) return;
          let a = el.parentElement, scrolls = false;
          while (a && a !== document.body) {
            const ox = getComputedStyle(a).overflowX;
            if (ox === "auto" || ox === "hidden" || ox === "scroll") { scrolls = true; break; }
            a = a.parentElement;
          }
          if (!scrolls) {
            const name = el.tagName.toLowerCase() + (el.className ? "." + String(el.className).split(" ")[0] : "");
            if (!culprits.includes(name)) culprits.push(name);
          }
        });
        /* On nomme jusqu'à trois éléments : le premier défaut mesuré n'était pas
         * la grille mais le `<select>` de tri qu'elle écrasait — un symptôme.
         * Nommer la liste évite de corriger le dernier maillon seul. */
        return { over: de.scrollWidth - de.clientWidth, culprits: culprits.slice(0, 3) };
      });
      check(
        `confort 150 % : aucun débordement à ${width} px sur ${route}`,
        m.over <= 0,
        `${m.over} px${m.culprits.length ? ` — ${m.culprits.join(", ")}` : ""}`,
      );
    }
    await page.close();
  }

  /* ── 8 ter. États interactifs sous un cran de confort ─────────────────
   * La section précédente mesure chaque route AU REPOS. Deux défauts réels ont
   * vécu sous ce radar : le panneau « Réception » du panier ne débordait
   * qu'une fois ouvert (grille sans `minmax(0,1fr)`), et les badges d'adresse
   * ne débordaient qu'à 150 % (deux pastilles de 311 px dans un `flex` sans
   * repli). Un écran se mesure dans l'état où l'utilisateur le regarde. */
  {
    console.log("\n8 ter. États interactifs à 150 % (320 px)");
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
    const mesure = async (label) => {
      const over = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      check(`état interactif · aucun débordement — ${label}`, over <= 0, `${over} px`);
    };

    await page.goto(`${BASE}/account/login`, { waitUntil: "networkidle" });
    await page.fill("#email", "marie.lefevre@mail.fr");
    await page.fill("#password", "maison-annois-2026");
    await page.getByRole("button", { name: /Se connecter/i }).click();
    await page.waitForTimeout(2200);

    for (const route of ["/account/addresses", "/account/orders/CMD-2452", "/account/preferences"]) {
      await page.goto(`${BASE}${route}`, { waitUntil: "networkidle" });
      await page.waitForTimeout(400);
      await page.evaluate(() => document.querySelectorAll("details").forEach((d) => (d.open = true)));
      await page.waitForTimeout(300);
      await mesure(`${route}, accordéons ouverts`);
    }

    /* Le panneau du panier : il faut un article, donc on en ajoute un sur
     * place — `page.goto` viderait le panier, tenu en mémoire du contexte. */
    await page.goto(`${BASE}/boutique`, { waitUntil: "networkidle" });
    await page.waitForTimeout(500);
    const ajout = page.getByRole("button", { name: /^Ajouter/i }).first();
    if ((await ajout.count()) > 0) {
      await ajout.click();
      await page.waitForTimeout(800);
    }
    await page.goto(`${BASE}/panier`, { waitUntil: "networkidle" });
    await page.waitForTimeout(600);
    const caisse = page.getByRole("button", { name: /Passer à la caisse/i }).first();
    if ((await caisse.count()) > 0 && (await caisse.isEnabled())) {
      await caisse.click();
      await page.waitForTimeout(1500);
      await mesure("panier, panneau Réception ouvert");
    }
    await context.close();
  }

  console.log("\n8. Débordement horizontal (320 → 1 440 px)");
  for (const width of [320, 360, 375, 390, 400, 414, 768, 1024, 1280, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 800 } });
    await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
    await page.waitForTimeout(250);
    const m = await page.evaluate(() => {
      const de = document.documentElement;
      const over = de.scrollWidth - de.clientWidth;
      /* Le coupable, nommé : sans lui, on sait qu'il y a 2 px de trop sans
       * savoir quoi corriger. On remonte l'élément le plus à droite qui sort
       * de la fenêtre — c'est presque toujours lui. */
      let culprit = null;
      if (over > 0) {
        let best = 0;
        document.querySelectorAll("header *, body *").forEach((el) => {
          const r = el.getBoundingClientRect();
          if (r.width > 0 && r.right > de.clientWidth + 0.5 && r.right > best) {
            best = r.right;
            culprit = el.tagName.toLowerCase() + (el.className ? "." + String(el.className).split(" ")[0] : "");
          }
        });
      }
      return { over, culprit };
    });
    check(
      `aucun débordement latéral à ${width} px`,
      m.over <= 0,
      `${m.over} px${m.culprit ? ` — ${m.culprit}` : ""}`,
    );
    await page.close();
  }

  await browser.close();
  console.log(`\n${ok} contrôle(s) réussi(s), ${failures.length} échec(s).`);
  if (failures.length > 0) process.exit(1);
})().catch((error) => {
  console.error("\nErreur fatale :", error.message.split("\n")[0]);
  process.exit(1);
});
