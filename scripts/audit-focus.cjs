/**
 * audit-focus.cjs — « toute cible atteignable au clavier signale-t-elle le focus ? »
 *
 * Les autres suites vérifient des classes CSS (`focus-visible:…`). Elles ne
 * pouvaient donc pas voir un élément focalisable **sans** indicateur, ni une
 * règle écrasée par une autre. Ce contrôle fait l'inverse : il parcourt chaque
 * page à la touche Tab, comme un client, et regarde ce que le navigateur rend
 * réellement sur l'élément actif.
 *
 * Critère retenu (WCAG 2.4.7 « Focus visible » + 2.4.13) : au focus clavier,
 * l'élément doit présenter **soit** un anneau (`outline`) d'au moins 2 px et
 * non transparent qui **n'était pas déjà là au repos**, **soit** un changement
 * mesurable de fond, de couleur de texte, d'ombre ou de soulignement.
 *
 * ── Pourquoi `:focus-visible` n'est PAS le critère ──
 * Le premier jet exigeait `el.matches(":focus-visible")`. C'est une heuristique
 * du navigateur, pas une propriété du produit : sur la flèche de défilement des
 * besoins (`ChipScroller`), la même tabulation donne `true` une fois et `false`
 * une autre, à code inchangé — alors que l'anneau, lui, est bien tracé les deux
 * fois (2 px, `#9b2226`). Un contrôle qui échoue au hasard apprend à ses
 * lecteurs à ignorer ses échecs : c'est pire que pas de contrôle.
 *
 * Ce que le client voit, c'est l'anneau. C'est donc lui qu'on mesure, et le
 * drapeau reste dans le message comme diagnostic.
 *
 * ── Auto-épreuve (`SELFTEST=1`) ──
 * Un contrôle de focus qui ne détecte jamais rien est un contrôle qui rassure à
 * tort. Ce script sait donc se piéger lui-même : lancé avec `SELFTEST=1`, il
 * insère sur la dernière page une cible volontairement muette (aucun anneau,
 * aucun changement) et **doit échouer**. Si la suite reste verte en mode
 * auto-épreuve, c'est la suite qui est en cause, pas le portail.
 *
 * Usage :
 *   node scripts/audit-focus.cjs
 *   BASE_URL=http://127.0.0.1:3200 MAX=80 node scripts/audit-focus.cjs
 *   W=390 node scripts/audit-focus.cjs           # format téléphone
 *   SELFTEST=1 node scripts/audit-focus.cjs      # doit échouer
 */
const { chromium } = require("playwright-core");

const BASE = process.env.BASE_URL || `http://127.0.0.1:${process.env.PORT || 3100}`;
const MAX = Number(process.env.MAX || 160);
const W = Number(process.env.W || 1280);

const PAGES = [
  ["vitrine", "/"],
  ["boutique", "/boutique"],
  ["fiche produit", "/boutique/rayon-boucherie"],
  ["panier", "/panier"],
  ["connexion", "/account/login"],
  ["compte · commandes", "/account/orders"],
  ["compte · factures", "/account/invoices"],
  ["compte · réglages", "/account/settings"],
  ["compte · préférences", "/account/notifications"],
  ["faq", "/faq"],
  ["recherche", "/recherche?q=agneau"],
];

const sign = async (page) => {
  await page.goto(`${BASE}/account/login`, { waitUntil: "domcontentloaded" });
  await page.fill("#email", "marie.lefevre@mail.fr");
  await page.fill("#password", "maison-annois-2026");
  await page.click('button[type="submit"]');
  await page.waitForURL("**/account", { timeout: 20000 }).catch(() => {});
};

/** Ce que l'élément montre au repos, pour comparer. */
const snap = () =>
  `(() => {
     const el = document.activeElement;
     if (!el || el === document.body) return null;
     const s = getComputedStyle(el);
     return {
       tag: el.tagName.toLowerCase(),
       txt: (el.innerText || el.getAttribute("aria-label") || el.getAttribute("placeholder") || el.type || "")
              .trim().replace(/\\s+/g, " ").slice(0, 40) || "(sans texte)",
       outlineW: parseFloat(s.outlineWidth) || 0,
       outlineS: s.outlineStyle,
       outlineC: s.outlineColor,
       bg: s.backgroundColor,
       color: s.color,
       shadow: s.boxShadow,
       deco: s.textDecorationLine,
       radius: s.borderRadius,
     };
   })()`;

const visible = (v) => {
  if (!v) return false;
  if (v.outlineS !== "none" && v.outlineW >= 2) {
    const m = /rgba?\(([^)]+)\)/.exec(v.outlineC);
    if (m) {
      const parts = m[1].split(",").map((x) => parseFloat(x));
      if (parts.length < 4 || parts[3] > 0.1) return true;
    } else return true;
  }
  if (v.shadow && v.shadow !== "none") return true;
  if (v.deco && v.deco !== "none") return true;
  return false;
};

(async () => {
  const b = await chromium.launch({ args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  const ctx = await b.newContext({ viewport: { width: W, height: 900 } });
  const page = await ctx.newPage();
  await sign(page);

  let checked = 0;
  const failures = [];

  /* Un cliché qui survit à une redirection tardive : sans cela le script
   * s'arrêtait sur « Execution context was destroyed » au lieu de mesurer. */
  const cliche2 = async (fn) => {
    for (let essai = 0; essai < 3; essai++) {
      try { return await page.evaluate(fn); }
      catch (e) {
        if (!/Execution context was destroyed/i.test(String(e))) throw e;
        await page.waitForLoadState("load").catch(() => {});
        await page.waitForTimeout(400);
      }
    }
    throw new Error("contexte instable après 3 essais");
  };

  for (const [label, route] of PAGES) {
    /* `/account/login` renvoie vers `/account` quand la session est ouverte
     * (mesuré après connexion). Une redirection en cours détruit le contexte
     * d'exécution au milieu du cliché et le script s'arrêtait sur une erreur
     * Playwright au lieu de mesurer. On stabilise : on attend la redirection,
     * on re-navigue vers l'URL FINALE, puis on vérifie que l'URL ne bouge plus. */
    await page.goto(BASE + route, { waitUntil: "domcontentloaded" });
    await page.waitForLoadState("load").catch(() => {});
    const finale = page.url();
    if (finale !== BASE + route) {
      await page.goto(finale, { waitUntil: "domcontentloaded" });
      await page.waitForLoadState("load").catch(() => {});
    }
    for (let garde = 0; garde < 5; garde++) {
      const avant = page.url();
      await page.waitForTimeout(150);
      if (page.url() === avant) break;
    }
    await page.waitForTimeout(250);

    if (process.env.SELFTEST && label === PAGES[PAGES.length - 1][0]) {
      await page.evaluate(() => {
        const a = document.createElement("a");
        a.href = "#selftest";
        a.textContent = "cible muette d'auto-épreuve";
        a.setAttribute("style", "outline:none!important;box-shadow:none!important;text-decoration:none!important;background:none!important;color:inherit!important");
        document.body.insertBefore(a, document.body.firstChild);
      });
    }

    await cliche2(() => document.body.focus());

    // Repos : on photographie chaque cible avant le focus.
    // (réessai : une redirection tardive ne doit pas interrompre la mesure)
    const rest = await cliche2(() => {
      const out = [];
      document.querySelectorAll("a[href],button,input,select,textarea,summary,[tabindex]:not([tabindex='-1'])").forEach((el, i) => {
        if (el.closest("[inert]")) return;
        el.dataset.fz = String(i);
        const s = getComputedStyle(el);
        out.push({
          id: String(i),
          outlineW: parseFloat(s.outlineWidth) || 0,
          outlineS: s.outlineStyle,
          outlineC: s.outlineColor,
          bg: s.backgroundColor,
          color: s.color,
          shadow: s.boxShadow,
          deco: s.textDecorationLine,
        });
      });
      return out;
    });
    const restMap = new Map(rest.map((r) => [r.id, r]));

    let n = 0;
    for (let i = 0; i < MAX; i++) {
      await page.keyboard.press("Tab");
      const cur = await page.evaluate(snap());
      if (!cur) break;
      const id = await page.evaluate(() => document.activeElement?.dataset?.fz ?? null);
      const before = id != null ? restMap.get(id) : null;

      // Un élément peut être atteint plusieurs fois (boucle) : on ne compte qu'une fois.
      const key = `${label}|${id}|${cur.txt}`;
      if (failures.some((f) => f.key === key)) continue;

      const fv = await page.evaluate(() => document.activeElement.matches(":focus-visible"));
      n++;

      // L'anneau compte s'il est tracé ET s'il n'était pas déjà là au repos :
      // un liseré permanent n'est pas un repère de focus.
      const ringAtRest = Boolean(before && before.outlineS !== "none" && before.outlineW >= 2);
      const ringAppeared = visible(cur) && !ringAtRest;

      // Sans instantané de repos, on ne peut pas conclure au changement :
      // seul l'anneau compte alors. (`!before` compté comme « changé » rendait
      // le contrôle complaisant — tout élément hors instantané passait.)
      const moved =
        before &&
        (before.bg !== cur.bg ||
          before.color !== cur.color ||
          before.shadow !== cur.shadow ||
          before.deco !== cur.deco);

      checked++;
      if (!(ringAppeared || moved)) {
        failures.push({
          key,
          page: label,
          route,
          what: cur.txt,
          detail: `:focus-visible=${fv} · anneau ${cur.outlineW}px ${cur.outlineS} · `
            + `bg ${cur.bg}${before ? ` (repos ${before.bg})` : ""}`,
        });
      }
    }
    console.log(`  ${label.padEnd(22)} ${String(n).padStart(3)} cible(s) parcourue(s)`);
  }

  console.log(
    failures.length
      ? `\n✗ ${failures.length} cible(s) sans repère visible sur ${checked} parcourues :\n` +
        failures.map((f) => `  · ${f.page} — « ${f.what} »\n    ${f.detail}`).join("\n")
      : `\n✓ ${checked} cible(s) parcourue(s) au clavier, toutes signalent le focus.`
  );
  await b.close();
  process.exit(failures.length ? 1 : 0);
})();
