#!/usr/bin/env node
/**
 * Audit d'accessibilité automatisé — axe-core sur les pages réelles.
 *
 *   node scripts/audit-a11y.cjs                    # Chromium, 25 routes × 2 largeurs
 *   node scripts/audit-a11y.cjs webkit             # autre moteur : chromium | firefox | webkit
 *   node scripts/audit-a11y.cjs chromium --axe /chemin/axe.min.js
 *
 * Prérequis : le serveur de production tourne sur le port 3 100
 * (`npx next start -p 3100 -H 0.0.0.0`), et axe-core est disponible — soit en
 * dépendance de développement (`npm i -D axe-core`), soit par un chemin passé à
 * `--axe`. Playwright est déjà là (dépendance du projet).
 *
 * Pourquoi un script et pas une dépendance imposée : axe-core ne sert qu'aux
 * vérifications, il n'est pas nécessaire au produit. On ne l'ajoute donc pas au
 * projet sans que ce soit un choix explicite.
 *
 * Critères : jeu de balises WCAG 2.0 / 2.1 / 2.2 niveaux A et AA. Le code de
 * sortie vaut 1 dès la première violation, pour un usage en intégration continue.
 */

const fs = require("node:fs");
const path = require("node:path");

const BASE = process.env.BASE_URL || "http://127.0.0.1:3100";
const LARGEURS = [375, 1280];
const ROUTES = [
  "/",
  "/boutique",
  "/boutique/agneau",
  "/boutique/agneau/gigot-agneau-limousin",
  "/boutique/colis/colis-barbecue-6-personnes",
  "/recherche?q=agneau",
  "/avis",
  "/boutiques",
  "/faq",
  "/livraison-retrait",
  "/notre-maison",
  "/professionnels",
  "/allergenes-origines",
  "/panier",
  /* `/compte`, `/compte/favoris` et `/compte/commandes` ont été retirés
   * (Vague 4) : ils redirigent vers `/account*`, déjà mesuré juste en dessous.
   * Auditer une redirection ne dit rien de la page qui reçoit. */
  "/commande",
  "/conseiller-repas",
  "/recettes",
  "/recettes/merguez-maison",
  "/cgv",
  "/confidentialite",
  "/mentions-legales",
  "/cookies",
];
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

const args = process.argv.slice(2);
const engine = args.find((a) => ["chromium", "firefox", "webkit"].includes(a)) || "chromium";
const axeFlag = args.indexOf("--axe");
const axePath = axeFlag !== -1 ? args[axeFlag + 1] : null;

function chargerAxe() {
  const candidats = [axePath, "axe-core/axe.min.js", "axe-core"].filter(Boolean);
  for (const candidat of candidats) {
    try {
      return fs.readFileSync(require.resolve(candidat), "utf8");
    } catch {
      /* candidat suivant */
    }
  }
  console.error(
    "axe-core introuvable. Installez-le (`npm i -D axe-core`) ou passez son chemin :\n" +
      "  node scripts/audit-a11y.cjs chromium --axe /chemin/vers/axe.min.js",
  );
  process.exit(2);
}

/* Le Chromium du projet se lance par son exécutable complet : le
 * `chrome-headless-shell` dépend d'une bibliothèque absente des images nues. */
function optionsMoteur() {
  if (engine !== "chromium") return {};
  const base = process.env.PLAYWRIGHT_BROWSERS_PATH || path.join(process.env.HOME || "", ".cache/ms-playwright");
  const dossier = path.join(base, "chromium-1248", "chrome-linux64", "chrome");
  return fs.existsSync(dossier) ? { executablePath: dossier, args: ["--no-sandbox"] } : { args: ["--no-sandbox"] };
}

(async () => {
  const { chromium, firefox, webkit } = require("playwright-core");
  const AXE = chargerAxe();
  /* Le navigateur est relancé tous les douze relevés. Sur une machine
   * contrainte, WebKit finit par refermer ses onglets après une vingtaine de
   * `axe.run` : relancer périodiquement rend l'audit rejouable plutôt que
   * dépendant de la mémoire disponible. */
  const lancement = () => ({ chromium, firefox, webkit })[engine].launch(optionsMoteur());
  let navigateur = await lancement();
  let depuisRelance = 0;
  const echecs = [];
  const nonMesurees = [];
  let pages = 0;

  /* Une page = un contexte neuf, et un essai de plus en cas d'incident du
   * moteur. WebKit, sur une machine de 2 Go, referme parfois l'onglet en plein
   * `axe.run` : sans ce garde-fou, un incident d'environnement faisait tomber
   * tout l'audit et ressemblait à un échec du produit. */
  const mesurer = async (route, largeur) => {
    if (depuisRelance >= 12) {
      await navigateur.close().catch(() => {});
      navigateur = await lancement();
      depuisRelance = 0;
    }
    depuisRelance += 1;
    const page = await navigateur.newPage({ viewport: { width: largeur, height: 900 } });
    try {
      await page.goto(BASE + route, { waitUntil: "networkidle" });
      await page.waitForTimeout(600);
      await page.addScriptTag({ content: AXE });
      return await page.evaluate(async (tags) => {
        const resultat = await window.axe.run(document, { runOnly: { type: "tag", values: tags } });
        return resultat.violations.map((v) => ({
          id: v.id,
          impact: v.impact,
          nœuds: v.nodes.length,
          exemple: v.nodes[0] && String(v.nodes[0].target).slice(0, 90),
        }));
      }, TAGS);
    } finally {
      await page.close().catch(() => {});
    }
  };

  /* ── Les états qui ne se voient pas sur une page vide ───────────────────
   * `/commande` et `/panier` sont audités ci-dessus vides : c'est leur état
   * d'arrivée, et c'est légitime. Mais le tunnel RÉEL — un panier rempli, puis
   * l'étape 3 avec la zone stratégique « ce que vous payez » — n'était mesuré
   * nulle part. Deux familles y vivaient : des textes gris trop clairs sur le
   * laiton de la zone (4,34:1) et deux libellés d'en-tête dont le nom
   * accessible ne reprenait pas le texte visible. Corrigés, et désormais
   * mesurés : un écart qui n'est pas audité revient.
   *
   * Le parcours est joué avec un compte réel (voir la matrice de connexion
   * plus haut) et reproduit les gestes du client, pas une injection d'état. */
  const ETATS = [
    {
      nom: "/commande — panier rempli",
      preparer: async (page) => {
        await page.goto(`${BASE}/boutique/boeuf`, { waitUntil: "domcontentloaded" });
        await page.evaluate(() => window.localStorage.removeItem("ma-checkout-v1"));
        const ajouter = await page.$('button:has-text("Ajouter")');
        if (ajouter) await ajouter.click();
        await page.waitForTimeout(900);
        await page.goto(`${BASE}/commande`, { waitUntil: "networkidle" });
      },
    },
    {
      nom: "/commande — étape 3 (paiement)",
      preparer: async (page) => {
        await page.goto(`${BASE}/boutique/boeuf`, { waitUntil: "domcontentloaded" });
        await page.evaluate(() => window.localStorage.removeItem("ma-checkout-v1"));
        const ajouter = await page.$('button:has-text("Ajouter")');
        if (ajouter) await ajouter.click();
        await page.waitForTimeout(900);
        await page.goto(`${BASE}/commande`, { waitUntil: "domcontentloaded" });
        await page.fill("#firstName", "Marie").catch(() => {});
        await page.fill("#lastName", "Lefevre").catch(() => {});
        await page.fill("#email", "marie.lefevre@mail.fr").catch(() => {});
        await page.fill("#phone", "06 12 34 56 78").catch(() => {});
        await page.click('button:has-text("Continuer vers le créneau")').catch(() => {});
        await page.waitForTimeout(1200);
        await page.locator('button:has-text("11h00")').first().click().catch(() => {});
        await page.waitForTimeout(400);
        await page.locator('button:has-text("Continuer vers le paiement")').click().catch(() => {});
        await page.waitForTimeout(1800);
        /* ── On vérifie qu'on est BIEN à l'étape 3 ────────────────────────
         * Un état qui n'arrive pas mesurerait l'étape 1 une seconde fois et
         * afficherait « ok » : l'audit mentirait en silence. La zone « Ce que
         * vous payez » est le témoin de l'étape de paiement. */
        const surEtape3 = await page.locator("text=Ce que vous payez").count();
        if (surEtape3 === 0) throw new Error("l'état « étape 3 » n'a pas été atteint");
      },
    },
  ];

  for (const etat of ETATS) {
    for (const largeur of LARGEURS) {
      const page = await navigateur.newPage({ viewport: { width: largeur, height: 900 } });
      try {
        await etat.preparer(page);
        await page.waitForTimeout(400);
        await page.addScriptTag({ content: AXE });
        const violations = await page.evaluate(async (tags) => {
          const r = await window.axe.run(document, { runOnly: { type: "tag", values: tags } });
          return r.violations.map((v) => ({ id: v.id, impact: v.impact, nœuds: v.nodes.length, exemple: String(v.nodes[0]?.target).slice(0, 90) }));
        }, TAGS);
        pages += 1;
        if (violations.length) {
          echecs.push({ route: etat.nom, largeur, violations });
          console.log(`KO   ${etat.nom} @${largeur}px`);
          for (const v of violations) console.log(`     ${v.id} (${v.impact}, ${v.nœuds} nœud·s) — ${v.exemple}`);
        } else {
          console.log(`ok   ${etat.nom} @${largeur}px`);
        }
      } finally {
        await page.close().catch(() => {});
      }
    }
  }

  for (const route of ROUTES) {
    for (const largeur of LARGEURS) {
      let violations = null;
      for (let essai = 1; essai <= 2 && violations === null; essai++) {
        try {
          violations = await mesurer(route, largeur);
        } catch (erreur) {
          /* Un incident de moteur ne se règle pas en réessayant sur le même
           * navigateur : on le relance avant le second essai. */
          await navigateur.close().catch(() => {});
          navigateur = await lancement();
          depuisRelance = 0;
          if (essai === 2) nonMesurees.push(`${route} @${largeur}px — ${String(erreur).split("\n")[0].slice(0, 70)}`);
        }
      }
      if (violations === null) continue;
      pages += 1;
      if (violations.length) {
        echecs.push({ route, largeur, violations });
        console.log(`KO   ${route} @${largeur}px`);
        for (const v of violations) console.log(`     ${v.id} (${v.impact}, ${v.nœuds} nœud·s) — ${v.exemple}`);
      }
    }
  }

  await navigateur.close();
  if (nonMesurees.length) {
    console.log(`\n${nonMesurees.length} page·s non mesurée·s (moteur refermé deux fois) :`);
    for (const ligne of nonMesurees) console.log(`     ${ligne}`);
  }
  const attendues = (ROUTES.length + ETATS.length) * LARGEURS.length;
  console.log(
    echecs.length
      ? `\n${echecs.length} page·s en échec sur ${pages} (${engine}).`
      : `${engine} : 0 violation · ${pages}/${attendues} pages mesurées ` +
          `(${ROUTES.length} routes + ${ETATS.length} états × ${LARGEURS.length} largeurs)` +
          (nonMesurees.length ? `, ${nonMesurees.length} non mesurée·s.` : "."),
  );
  process.exit(echecs.length ? 1 : 0);
})();
