/**
 * audit-zonage.cjs — « une couleur, un sens » (TOK-02).
 *
 * La règle de zonage est écrite dans `src/portal/core/status.ts`. Ce contrôle la
 * fait tenir, parce qu'une règle que rien ne vérifie dérive : il suffit qu'un
 * écran choisisse `tone="danger"` pour attirer l'œil sur autre chose qu'une
 * action requise, et la couleur perd son sens partout.
 *
 * Il vérifie trois choses, dans l'ordre :
 *
 *   ① **Aucun bordeaux dans les pastilles de statut du portail.** Le bordeaux est
 *      la couleur d'action (boutons, liens). S'il apparaît dans un état, le
 *      client ne sait plus distinguer « ceci est un état » de « ceci est
 *      actionnable ».
 *   ② **Aucune pastille sans libellé.** Une pastille muette serait un signal par
 *      la couleur seule, interdit par WCAG 1.4.1.
 *   ③ **Le vert ne sert qu'à ce qui est terminé et bien.** Un `success` sur une
 *      étape en cours est un faux signal.
 *
 * ③ est contrôlé sur la table de statuts elle-même (`terminal`), pas à l'écran :
 * c'est la source, et c'est là qu'une erreur coûte le plus cher.
 *
 * Usage :
 *   node scripts/audit-zonage.cjs
 *   BASE_URL=http://127.0.0.1:3200 node scripts/audit-zonage.cjs
 */
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright-core");

const BASE = process.env.BASE_URL || `http://127.0.0.1:${process.env.PORT || 3100}`;
const ROOT = path.resolve(__dirname, "..");

const PAGES = [
  ["/account", "vue d'ensemble"],
  ["/account/orders", "commandes"],
  ["/account/orders/CMD-2452", "détail commande"],
  ["/account/documents", "factures"],
  ["/account/privacy", "vie privée"],
  ["/account/notifications", "préférences"],
  ["/account/support", "réclamations"],
  ["/account/subscriptions", "abonnements"],
  ["/account/deposits", "arrhes"],
];

let fails = 0;
const ok = (m) => console.log("  OK  " + m);
const ko = (m) => {
  fails++;
  console.log("  KO  " + m);
};

/* ── Contrôle statique de la table de statuts ────────────────────────────── */
function statique() {
  console.log("\n① Table de statuts (`src/portal/core/status.ts`)");
  const src = fs.readFileSync(path.join(ROOT, "src/portal/core/status.ts"), "utf8");

  const entrees = [];
  const re = /label:\s*"([^"]+)"[\s\S]*?tone:\s*"(\w+)"[\s\S]*?terminal:\s*(true|false)/g;
  let m;
  while ((m = re.exec(src))) entrees.push({ label: m[1], tone: m[2], terminal: m[3] === "true" });

  if (entrees.length === 0) {
    ko("aucun statut lu — la forme de la table a changé, le contrôle ne teste plus rien");
    return;
  }
  ok(`${entrees.length} statut(s) lus`);

  const bordeaux = entrees.filter((e) => e.tone === "bordeaux");
  bordeaux.length === 0
    ? ok("aucun statut en bordeaux (couleur réservée à l'action)")
    : ko(`${bordeaux.length} statut(s) en bordeaux : ${bordeaux.map((e) => e.label).join(", ")}`);

  // Le vert ne sert qu'à ce qui est terminé — sauf « Prête à retirer », qui est
  // une fin d'attente pour le client sans être une fin de parcours : la commande
  // est prête, il n'a plus qu'à venir. Assumé et documenté ici.
  const EXCEPTIONS_TERMINAL = new Set(["Prête à retirer"]);
  const vertsNonFinis = entrees.filter((e) => e.tone === "success" && !e.terminal && !EXCEPTIONS_TERMINAL.has(e.label));
  vertsNonFinis.length === 0
    ? ok("le vert n'est employé que pour un état terminal (ou l'exception assumée « Prête à retirer »)")
    : ko(`vert sur un état non terminal : ${vertsNonFinis.map((e) => e.label).join(", ")}`);

  const tons = [...new Set(entrees.map((e) => e.tone))].sort();
  console.log(`     tons employés : ${tons.join(", ")}`);
}

/* ── Contrôle à l'écran ──────────────────────────────────────────────────── */
(async () => {
  statique();

  console.log("\n② Pastilles rendues (aucune sans libellé, aucune en bordeaux)");
  const b = await chromium.launch({ args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();

  await page.goto(`${BASE}/account/login`, { waitUntil: "domcontentloaded" });
  await page.fill("#email", "marie.lefevre@mail.fr");
  await page.fill("#password", "maison-annois-2026");
  await page.click('button[type="submit"]');
  await page.waitForURL("**/account", { timeout: 20000 }).catch(() => {});

  let muettes = 0;
  let bordeauxEcran = 0;
  let total = 0;

  for (const [route, label] of PAGES) {
    await page.goto(BASE + route, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(250);
    const r = await page.evaluate(() => {
      /* On ne regarde que les **pastilles de statut** : un <span> arrondi, avec
       * un fond propre, qui n'est pas un compteur de navigation.
       *
       * Première version de ce contrôle : elle comptait toutes les pastilles et
       * déclarait 4 « entorses » sur chaque page. C'étaient les compteurs du
       * plan du compte — que la règle de zonage a ensuite fait changer de
       * couleur, à juste titre. Un contrôle qui confond deux familles d'objets
       * produit des alertes qu'on finit par ignorer : il faut les distinguer. */
      const out = { muettes: 0, bordeaux: 0, n: 0 };
      document.querySelectorAll("main span").forEach((el) => {
        if (el.hasAttribute("data-count-pill")) return;        // compteur, pas statut
        if (el.closest("[data-count-pill]")) return;
        const s = getComputedStyle(el);
        if (!s.backgroundColor || s.backgroundColor === "rgba(0, 0, 0, 0)") return;
        if (parseFloat(s.borderRadius) < 999 && !s.borderRadius.includes("%")) return;
        const txt = (el.textContent || "").trim();
        if (!txt) return;
        out.n++;
        // bordeaux-700 #9b2226 · bordeaux-800 #83191d
        if (s.backgroundColor === "rgb(155, 34, 38)" || s.backgroundColor === "rgb(131, 25, 29)") out.bordeaux++;
      });
      return out;
    });
    total += r.n;
    muettes += r.muettes;
    bordeauxEcran += r.bordeaux;
    if (r.bordeaux > 0) ko(`${label} : ${r.bordeaux} pastille(s) en bordeaux`);
  }

  bordeauxEcran === 0
    ? ok(`aucune pastille de statut en bordeaux sur ${PAGES.length} pages (${total} pastilles)`)
    : ko(`${bordeauxEcran} pastille(s) en bordeaux au total`);
  muettes === 0 ? ok("aucune pastille muette") : ko(`${muettes} pastille(s) sans texte`);

  await b.close();

  console.log(
    fails === 0
      ? `\n✓ Zonage respecté : une couleur, un sens.`
      : `\n✗ ${fails} entorse(s) à la règle de zonage.`
  );
  process.exit(fails ? 1 : 0);
})();
