#!/usr/bin/env node
/* ══════════════════════════════════════════════════════════════════════════
 * AUDIT DE STRUCTURE DU SECTEUR CLIENT
 * ════════════════════════════════════════════════════════════════════════
 * La couleur ne se mesure pas de la même façon que la structure, et c'est
 * précisément ce qui a laissé passer quatre passes : je vérifiais le rendu
 * (« est-ce joli ? ») au lieu de compter ce que l'écran contient.
 *
 * Cette suite compte. Pour chaque route qui, dans la référence, porte des
 * photos, des tableaux ou des onglets, elle vérifie qu'ils sont là.
 *
 * Elle échoue si une page redevient maigre, même si elle reste jolie.
 * ────────────────────────────────────────────────────────────────────────── */
const { launch } = require("../.regression/launch.cjs");

const BASE = process.env.BASE_URL || "http://127.0.0.1:3200";
const DEMO = { email: "marie.lefevre@mail.fr", password: "maison-annois-2026" };

/* Le contrat : ce que la référence met sur chaque écran, en minima.
 * `img` = photos produit, `table` = tableau de statut, `tabs` = onglets,
 * `cards` = cartes d'indicateur. */
const CONTRACT = [
  { route: "/account/reviews", img: 1, tabs: 1, why: "la référence montre un article par carte, avec photo, et deux onglets" },
  { route: "/account/support", table: 1, cards: 3, why: "quatre cartes de tête et une table de dossiers" },
  { route: "/account/orders", img: 0, why: "liste dense ; les photos arrivent au détail" },
  { route: "/account/orders/CMD-2446", img: 1, why: "chaque ligne de commande est ancrée sur une photo" },
  { route: "/account/wallet", img: 1, why: "l'historique des mouvements est ancré sur les packshots" },
  { route: "/account/favourites", why: "grille de produits" },
  { route: "/account/butchery", img: 1, why: "les pièces de l'atelier sont des cartes avec photo" },
  { route: "/account/payments", table: 1, why: "l'historique des paiements est une table" },
  { route: "/account/documents", table: 1, why: "l'archive des factures est une table" },
  { route: "/account/deposits", table: 1, why: "les mouvements d'arrhes sont une table" },
  { route: "/account/orders", img: 2, why: "une vignette produit par carte de commande" },
  { route: "/account/", why: "vue d'ensemble" },
];

(async () => {
  const browser = await launch();
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage();

  await page.goto(`${BASE}/account/login`, { waitUntil: "networkidle" });
  await page.fill("#email", DEMO.email);
  await page.fill("#password", DEMO.password);
  await Promise.all([page.waitForNavigation({ waitUntil: "networkidle" }), page.click('button[type="submit"]')]);

  let fail = 0, checked = 0;
  for (const item of CONTRACT) {
    const res = await page.goto(`${BASE}${item.route}`, { waitUntil: "networkidle" });
    if (!res || res.status() >= 400) {
      console.log(`  ✗ ${item.route} — ${res ? res.status() : "erreur réseau"}`);
      fail++;
      continue;
    }
    const got = await page.evaluate(() => ({
      img: document.querySelectorAll("main img").length,
      table: document.querySelectorAll("main table").length,
      tabs: document.querySelectorAll('main [role="tablist"]').length,
      cards: document.querySelectorAll("main .zone-key, main .grid > div").length,
    }));
    const problems = [];
    if (item.img && got.img < item.img) problems.push(`photos ${got.img}/${item.img}`);
    if (item.table && got.table < item.table) problems.push(`tables ${got.table}/${item.table}`);
    if (item.tabs && got.tabs < item.tabs) problems.push(`onglets ${got.tabs}/${item.tabs}`);
    if (item.cards && got.cards < item.cards) problems.push(`cartes ${got.cards}/${item.cards}`);
    checked++;
    if (problems.length) {
      fail++;
      console.log(`  ✗ ${item.route.padEnd(28)} ${problems.join(" · ")}`);
      console.log(`      (${item.why})`);
    } else {
      console.log(`  ✓ ${item.route.padEnd(28)} photo ${got.img} · table ${got.table} · onglet ${got.tabs}`);
    }
  }

  console.log(`\n${checked} page(s) confrontée(s) au contrat de structure · ${fail} écart(s).`);
  await browser.close();
  process.exit(fail ? 1 : 0);
})();
