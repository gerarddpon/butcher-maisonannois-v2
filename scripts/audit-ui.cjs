#!/usr/bin/env node
/**
 * Audit « mesuré » du portail et de la vitrine — ce qu'axe-core ne voit pas.
 *
 *   node scripts/audit-ui.cjs
 *   BASE_URL=http://127.0.0.1:3200 node scripts/audit-ui.cjs
 *
 * Pourquoi un troisième script ? Parce que les deux audits axe-core répondent à
 * la question « le balisage est-il conforme ? », pas à celle que pose l'audit
 * externe du 6 novembre 2026 : « est-ce que ça se lit ? ». axe ne signale pas
 *   · un texte de 12,5 px en gris clair sur crème quand le nœud parent a un
 *     fond calculé (le contraste d'un nœud hérite d'un contexte qu'axe approxime) ;
 *   · une cible de 20 × 20 px (le critère 2.5.8 n'est pas automatisable par axe) ;
 *   · un défilement horizontal de 3 px causé par une puce de rayon.
 *
 * Ce script mesure, page par page et à deux largeurs :
 *   1. le contraste réel de CHAQUE nœud de texte visible (WCAG 1.4.3 / 1.4.11) ;
 *   2. les tailles de texte inférieures à 14 px ;
 *   3. les cibles interactives sous 24 × 24 px (WCAG 2.5.8) ;
 *   4. les débordements horizontaux du document.
 *
 * Les seuils sont volontairement ceux du rapport (AA strict) : 4,5:1 pour le
 * texte courant, 3:1 pour le grand texte (≥ 24 px, ou ≥ 18,66 px en gras).
 * Code de sortie 1 dès qu'une mesure dépasse le seuil.
 */

const { chromium } = require("playwright-core");

const BASE = process.env.BASE_URL || "http://127.0.0.1:3200";
const WIDTHS = [390, 1440];
const DEMO = { email: "marie.lefevre@mail.fr", password: "maison-annois-2026" };

const PUBLIC_ROUTES = ["/", "/boutique", "/panier", "/track", "/account/login", "/cgv", "/legal/notices"];
const PRIVATE_ROUTES = [
  "/account",
  "/account/orders",
  "/account/orders/CMD-9003",
  "/account/orders/CMD-9003/reorder",
  "/account/documents",
  "/account/payments",
  "/account/deposits",
  "/account/support",
  "/account/safety",
  "/account/preferences",
  "/account/notifications",
  "/account/addresses",
  "/account/settings",
  "/account/privacy",
  "/account/favourites",
  "/account/butchery",
  "/account/subscriptions",
  "/account/wallet",
  "/account/business",
  "/account/reviews",
];

/** Mesure exécutée DANS la page. */
async function measure(page) {
  return page.evaluate(() => {
    const parse = (value) => {
      const match = /rgba?\(([^)]+)\)/.exec(value || "");
      if (!match) return null;
      const [r, g, b, a = "1"] = match[1].split(/[,/\s]+/).filter(Boolean);
      return { r: +r, g: +g, b: +b, a: +a };
    };

    /* Le fond réel d'un nœud : on remonte les ancêtres jusqu'au premier fond
     * opaque, et on compose les couches translucides rencontrées. */
    const backgroundOf = (element) => {
      const layers = [];
      let node = element;
      while (node && node !== document.documentElement) {
        const style = getComputedStyle(node);
        const colour = parse(style.backgroundColor);
        if (colour && colour.a > 0) {
          layers.push(colour);
          if (colour.a >= 1) break;
        }
        node = node.parentElement;
      }
      layers.push({ r: 255, g: 255, b: 255, a: 1 });
      return layers.reduceRight((base, layer) => ({
        r: layer.r * layer.a + base.r * (1 - layer.a),
        g: layer.g * layer.a + base.g * (1 - layer.a),
        b: layer.b * layer.a + base.b * (1 - layer.a),
        a: 1,
      }));
    };

    const luminance = ({ r, g, b }) => {
      const channel = (value) => {
        const v = value / 255;
        return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
      };
      return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
    };

    const ratio = (a, b) => {
      const l1 = luminance(a);
      const l2 = luminance(b);
      return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    };

    const isVisible = (element) => {
      const rect = element.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return false;
      const style = getComputedStyle(element);
      if (style.visibility === "hidden" || style.display === "none") return false;
      if (Number(style.opacity) === 0) return false;
      /* Un élément hors écran verticalement compte : la page défile. On exclut
       * seulement ce qui est masqué par `clip` (utilitaires `sr-only`). */
      if (style.clipPath === "inset(50%)" || style.clip === "rect(0px, 0px, 0px, 0px)") return false;
      return true;
    };

    const describe = (element) => {
      const tag = element.tagName.toLowerCase();
      const cls = (element.className || "").toString().split(/\s+/).slice(0, 3).join(".");
      const text = (element.textContent || "").trim().slice(0, 48).replace(/\s+/g, " ");
      return `${tag}${cls ? "." + cls : ""} « ${text} »`;
    };

    const contrastIssues = [];
    const smallText = [];
    const targetIssues = [];

    /* ── 1 & 2. Texte : contraste et taille ────────────────────────────── */
    const textNodes = Array.from(document.querySelectorAll("body *")).filter((element) => {
      if (["SCRIPT", "STYLE", "NOSCRIPT", "svg", "SVG"].includes(element.tagName)) return false;
      const hasOwnText = Array.from(element.childNodes).some(
        (node) => node.nodeType === 3 && node.textContent.trim().length > 1,
      );
      return hasOwnText && isVisible(element);
    });

    for (const element of textNodes) {
      const style = getComputedStyle(element);
      const foreground = parse(style.color);
      if (!foreground) continue;
      const background = backgroundOf(element);
      const composed =
        foreground.a >= 1
          ? foreground
          : {
              r: foreground.r * foreground.a + background.r * (1 - foreground.a),
              g: foreground.g * foreground.a + background.g * (1 - foreground.a),
              b: foreground.b * foreground.a + background.b * (1 - foreground.a),
              a: 1,
            };
      const value = ratio(composed, background);
      const size = parseFloat(style.fontSize);
      const weight = Number(style.fontWeight) || 400;
      const large = size >= 24 || (size >= 18.66 && weight >= 700);
      const minimum = large ? 3 : 4.5;

      if (value < minimum - 0.01) {
        contrastIssues.push({
          element: describe(element),
          ratio: Math.round(value * 100) / 100,
          minimum,
          size,
          color: style.color,
          background: `rgb(${Math.round(background.r)}, ${Math.round(background.g)}, ${Math.round(background.b)})`,
        });
      }

      if (size < 14) {
        smallText.push({ element: describe(element), size: Math.round(size * 10) / 10 });
      }
    }

    /* ── 3. Cibles interactives ────────────────────────────────────────── */
    const interactive = document.querySelectorAll("a[href], button, input:not([type=hidden]), select, textarea, [role=button], summary");
    for (const element of interactive) {
      if (!isVisible(element)) continue;
      const rect = element.getBoundingClientRect();
      /* Exception « inline » du critère 2.5.8 : un lien qui vit dans une phrase
       * n'a pas à mesurer 24 px, c'est la phrase qui compte. On ne mesure donc
       * que les contrôles qui se présentent seuls — display de bloc, ou lien
       * hors de tout paragraphe. */
      const display = getComputedStyle(element).display;
      const inProse = Boolean(element.closest("p, li, dd, blockquote, figcaption"));
      const inlineInProse = element.tagName === "A" && inProse && display !== "block";
      if (inlineInProse) continue;

      /* ── La CIBLE n'est pas toujours la boîte ──────────────────────────
       * Un lien de pied de page fait 22 px de haut et offre une cible de
       * 44 px via son pseudo-élément `::after` (voir `@utility footer-link`
       * et le registre `LEXC_44`). Mesurer `getBoundingClientRect()` seul
       * signalait donc comme non conforme, sur 54 pages, un lien qui l'est.
       *
       * Quand le pseudo-élément existe et qu'il est positionné, sa boîte est
       * fusionnée avec celle de l'élément : c'est le doigt qui reçoit les
       * deux, et c'est cette union qui doit passer le seuil. */
      let box = { width: rect.width, height: rect.height };
      for (const pseudo of ["::after", "::before"]) {
        const style = getComputedStyle(element, pseudo);
        if (style.content === "none" || style.content === "normal") continue;
        if (style.position !== "absolute" && style.position !== "fixed") continue;
        if (style.pointerEvents === "none") continue;
        const h = Number.parseFloat(style.height);
        const w = Number.parseFloat(style.width);
        if (Number.isFinite(h) && h > box.height) box.height = h;
        if (Number.isFinite(w) && w > box.width) box.width = w;
        /* `min-height` n'apparaît pas dans `height` quand la boîte est
         * étirée par `top`/`bottom` : on lit aussi la propriété. */
        const minH = Number.parseFloat(style.minHeight);
        if (Number.isFinite(minH) && minH > box.height) box.height = minH;
      }
      if (box.width < 24 || box.height < 24) {
        targetIssues.push({
          element: describe(element),
          size: `${Math.round(box.width)} × ${Math.round(box.height)}`,
        });
      }
    }

    return {
      contrastIssues,
      smallText,
      targetIssues,
      overflowX: document.documentElement.scrollWidth - window.innerWidth,
    };
  });
}

async function main() {
  const browser = await chromium.launch({ args: ["--no-sandbox"] });
  let pages = 0;
  const failures = [];
  const smallTextTally = {};

  for (const width of WIDTHS) {
    const context = await browser.newContext({ viewport: { width, height: 900 } });
    const page = await context.newPage();
    console.log(`\n── Largeur ${width} px ─────────────────────────────`);

    const routes = [...PUBLIC_ROUTES];
    const visit = async (route) => {
      await page.goto(BASE + route, { waitUntil: "networkidle" });
      await page.waitForTimeout(150);
      const result = await measure(page);
      pages += 1;
      const problems =
        result.contrastIssues.length + result.targetIssues.length + (result.overflowX > 0 ? 1 : 0);
      console.log(
        `  ${problems === 0 ? "✓" : "✗"} ${route}` +
          (result.contrastIssues.length ? ` — ${result.contrastIssues.length} contraste(s) faible(s)` : "") +
          (result.targetIssues.length ? ` — ${result.targetIssues.length} cible(s) < 24 px` : "") +
          (result.overflowX > 0 ? ` — débordement de ${result.overflowX} px` : "") +
          (result.smallText.length ? ` · ${result.smallText.length} texte(s) < 14 px` : ""),
      );
      for (const issue of result.contrastIssues.slice(0, 8)) {
        console.log(`      contraste ${issue.ratio}:1 (min ${issue.minimum}) ${issue.element} — ${issue.color} sur ${issue.background}`);
        failures.push({ route, width, kind: "contraste", ...issue });
      }
      for (const issue of result.targetIssues.slice(0, 8)) {
        console.log(`      cible ${issue.size} ${issue.element}`);
        failures.push({ route, width, kind: "cible", ...issue });
      }
      if (result.overflowX > 0) failures.push({ route, width, kind: "débordement", size: `${result.overflowX} px` });
      for (const item of result.smallText) {
        smallTextTally[item.size] = (smallTextTally[item.size] || 0) + 1;
      }
    };

    for (const route of routes) await visit(route);

    await page.goto(`${BASE}/account/login`, { waitUntil: "domcontentloaded" });
    await page.fill("#email", DEMO.email);
    await page.fill("#password", DEMO.password);
    await page.click('button[type="submit"]');
    await page.waitForURL(/\/account(\?|$)/, { timeout: 20000 });
    for (const route of PRIVATE_ROUTES) await visit(route);

    await context.close();
  }

  await browser.close();

  console.log("\n── Tailles de texte observées (< 14 px) ────────────");
  const sizes = Object.keys(smallTextTally).sort((a, b) => Number(a) - Number(b));
  if (sizes.length === 0) console.log("  aucun");
  for (const size of sizes) console.log(`  ${size} px : ${smallTextTally[size]} nœud(s)`);

  console.log(`\n${pages} page(s) mesurée(s), ${failures.length} écart(s).`);
  if (failures.length > 0) process.exit(1);
}

main().catch((error) => {
  console.error("Erreur fatale :", error);
  process.exit(1);
});
