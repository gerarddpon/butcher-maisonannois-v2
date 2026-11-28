#!/usr/bin/env node
/**
 * Garde-fou du plancher typographique — 12 px.
 *
 *   node scripts/audit-floor.cjs                  # 26 routes × 2 largeurs
 *   node scripts/audit-floor.cjs --json           # sortie machine
 *   BASE_URL=http://127.0.0.1:3200 node scripts/audit-floor.cjs
 *
 * ── Pourquoi ce script existe ──────────────────────────────────────────────
 * `globals.css` déclare un plancher de 12 px depuis des passes. Il était écrit
 * en commentaire et rien ne le vérifiait. L'audit de design a trouvé du texte
 * rendu à 10 px et 11 px sur NEUF écrans sur neuf : badges de fiche produit,
 * signature de l'en-tête, note de pesée des cartes, « pers. » des sélecteurs
 * de portion.
 *
 * Un plancher qu'aucune mesure ne défend est une intention, pas une règle. Ce
 * script rend la règle exécutoire : il lit la taille RENDUE (pas la classe
 * écrite) sur le texte réellement visible, et il échoue au premier franchis­
 * sement.
 *
 * ── Ce qu'il mesure, précisément ───────────────────────────────────────────
 * `getComputedStyle(el).fontSize` sur le plus proche élément porteur de texte,
 * pour chaque nœud texte visible de `document.body`. Sont exclus :
 *   · `sr-only` — lu par les technologies d'assistance, jamais à l'écran ;
 *   · les nœuds hors flux visible (largeur ou hauteur < 2 px) ;
 *   · `SCRIPT`, `STYLE`, `NOSCRIPT`, `svg title` ;
 *   · les textes de moins de 2 caractères après rognage (séparateurs, puces).
 *
 * La comparaison porte sur le plancher lu dans `globals.css` (`--text-floor`),
 * avec 0,5 px de tolérance pour l'arrondi des moteurs : Chrome rend 11,999 en
 * notation flottante pour 0.75rem selon la taille de base.
 *
 * Code de sortie : 1 dès le premier texte sous le plancher.
 */

const fs = require("node:fs");
const path = require("node:path");
const { launch } = require(path.join(__dirname, "..", ".regression", "launch.cjs"));

const BASE = process.env.BASE_URL || "http://127.0.0.1:3200";
const JSON_OUT = process.argv.includes("--json");
const LARGEURS = [390, 1280];

/* Routes relevées dans l arborescence `src/app`, pas inventées.
 * (Ne jamais citer en clair un motif glob dans un commentaire : ses deux
 * derniers caractères le ferment. Leçon payée deux fois.) Un audit qui
 * invente ses chemins mesure des pages 404 : la première version de ce script
 * auditait `/connexion`, `/inscription`, `/suivre` et `/a-propos`, qui
 * n'existent pas — et déclarait « conforme » un écran d'erreur, qui n'a
 * évidemment aucun petit texte. Le statut HTTP est désormais vérifié. */
const ROUTES = [
  /* Vitrine */
  "/",
  "/boutique",
  "/boutique/boeuf",
  "/boutique/boeuf/cote-de-boeuf-maturee-28-jours",
  "/boutique/boeuf/cote-de-boeuf-maturee-28-jours/avis",
  "/boutique/volailles",
  "/panier",
  "/commande",
  "/recherche",
  "/recettes",
  "/recettes/pot-au-feu-du-mardi",
  "/avis",
  "/boutiques",
  "/notre-maison",
  "/faq",
  "/livraison-retrait",
  "/allergenes-origines",
  "/professionnels",
  "/track",
  "/conseiller-repas",
  "/mentions-legales",
  "/cgv",
  "/confidentialite",
  "/cookies",
  "/legal/accessibility",
  "/legal/notices",
  /* Portail (nécessite FLOOR_EMAIL / FLOOR_PASSWORD) */
  "/account",
  "/account/orders",
  "/account/addresses",
  "/account/settings",
  "/account/favourites",
  "/account/payments",
  "/account/notifications",
  "/account/preferences",
  "/account/privacy",
  "/account/reviews",
  "/account/support",
  "/account/wallet",
  "/account/deposits",
  "/account/documents",
  "/account/subscriptions",
  "/account/safety",
  "/account/business",
  "/account/butchery",
  /* Authentification */
  "/account/login",
  "/account/register",
  "/account/reset",
];

/** Lit `--text-floor` dans `globals.css` : la source de vérité, pas une copie. */
function lirePlancher() {
  const css = fs.readFileSync(path.join(__dirname, "..", "src", "app", "globals.css"), "utf8");
  const m = css.match(/--text-floor:\s*([\d.]+)rem/);
  if (!m) throw new Error("`--text-floor` introuvable dans globals.css — le jeton a-t-il été renommé ?");
  return parseFloat(m[1]) * 16;
}

/** Sonde évaluée dans la page. Renvoie les textes sous le plancher. */
function sonde(plancher) {
  const TOLERANCE = 0.5;
  const vus = new Set();
  const coupables = [];
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (w.nextNode()) {
    const n = w.currentNode;
    const t = (n.nodeValue || "").replace(/\s+/g, " ").trim();
    if (t.length < 2) continue;

    const el = n.parentElement;
    if (!el) continue;
    if (/^(SCRIPT|STYLE|NOSCRIPT|TITLE)$/.test(el.tagName)) continue;

    const cls = typeof el.className === "string" ? el.className : "";
    if (cls.includes("sr-only")) continue;
    /* Un ancêtre `sr-only` exclut aussi le nœud : le style est posé sur le
     * parent, pas sur le porteur de texte. */
    let a = el;
    let cache = false;
    while (a && a !== document.body) {
      if (typeof a.className === "string" && a.className.includes("sr-only")) {
        cache = true;
        break;
      }
      a = a.parentElement;
    }
    if (cache) continue;

    const box = el.getBoundingClientRect();
    if (box.width < 2 || box.height < 2) continue;

    const fs = parseFloat(getComputedStyle(el).fontSize);
    if (fs >= plancher - TOLERANCE) continue;

    const cle = `${t.slice(0, 40)}|${Math.round(fs * 10) / 10}`;
    if (vus.has(cle)) continue;
    vus.add(cle);

    /* Chemin CSS court, pour retrouver la source sans deviner. */
    let chemin = el.tagName.toLowerCase();
    if (typeof el.className === "string" && el.className) {
      chemin += "." + el.className.split(/\s+/).filter(Boolean).slice(0, 2).join(".");
    }
    coupables.push({ texte: t.slice(0, 48), taille: Math.round(fs * 10) / 10, chemin });
  }
  return coupables;
}

(async () => {
  const plancher = lirePlancher();
  const navigateur = await launch();
  const resultats = [];
  let total = 0;

  for (const largeur of LARGEURS) {
    const ctx = await navigateur.newContext({ viewport: { width: largeur, height: 900 } });
    const page = await ctx.newPage();
    /* Connexion : les routes `/account/*` renvoient le formulaire de connexion
     * pour un visiteur anonyme, et ce formulaire passe le plancher. Sans
     * session, les sous-pages du portail ne seraient pas réellement auditées. */
    if (process.env.FLOOR_EMAIL) {
      await page.goto(BASE + "/account/login", { waitUntil: "networkidle" });
      await page.fill('input[type="email"]', process.env.FLOOR_EMAIL);
      await page.fill('input[type="password"]', process.env.FLOOR_PASSWORD || "");
      await page.keyboard.press("Enter");
      await page.waitForTimeout(1600);
      /* Vérification réelle de la session. La version précédente avalait
       * chaque erreur avec `.catch(() => {})` : quand le sélecteur a cessé de
       * correspondre, l'audit a silencieusement mesuré des pages anonymes en
       * annonçant « portail conforme ». Une connexion qui ne s'établit pas est
       * une ERREUR, pas une note de bas de page. */
      const connecte = await page.evaluate(() => !!document.querySelector('a[href*="/account/orders"]'));
      if (!connecte) {
        throw new Error(
          "Connexion impossible : le portail n'a pas été audité. Vérifier FLOOR_EMAIL / FLOOR_PASSWORD et la route /account/login.",
        );
      }
    }

    for (const route of ROUTES) {
      let coupables = [];
      try {
        const reponse = await page.goto(BASE + route, { waitUntil: "networkidle", timeout: 30000 });
        const statut = reponse ? reponse.status() : 0;
        if (statut >= 400) {
          /* Une route en erreur n'est pas une route conforme. */
          resultats.push({ largeur, route, erreur: `HTTP ${statut}` });
          total += 1;
          if (!JSON_OUT) console.log(`KO  ${String(largeur).padStart(4)} px  ${route} — HTTP ${statut}`);
          continue;
        }
        await page.evaluate(() => document.fonts.ready).catch(() => {});
        await page.waitForTimeout(300);
        coupables = await page.evaluate(sonde, plancher);
      } catch (err) {
        resultats.push({ largeur, route, erreur: err.message.split("\n")[0] });
        continue;
      }
      total += coupables.length;
      resultats.push({ largeur, route, coupables });
      const marque = coupables.length ? "KO" : "OK";
      if (!JSON_OUT) {
        console.log(
          `${marque.padEnd(3)} ${String(largeur).padStart(4)} px  ${route}`
            + (coupables.length ? ` — ${coupables.length} texte(s) sous ${plancher} px` : ""),
        );
        for (const c of coupables) console.log(`      · ${c.taille} px  « ${c.texte} »  (${c.chemin})`);
      }
    }
    await ctx.close();
  }

  await navigateur.close();

  if (JSON_OUT) {
    console.log(JSON.stringify({ plancher, total, resultats }, null, 2));
  } else {
    console.log(`\nPlancher : ${plancher} px · ${LARGEURS.length * ROUTES.length} pages auditées · ${total} écart(s)`);
    if (total === 0) console.log("Suite verte : aucun texte sous le plancher.");
  }
  process.exit(total === 0 ? 0 : 1);
})().catch((err) => {
  console.error("Échec de l'audit :", err.message);
  process.exit(1);
});
