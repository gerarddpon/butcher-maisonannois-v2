#!/usr/bin/env node
/* ══════════════════════════════════════════════════════════════════════════
 * AUDIT `LEXC_44` — le registre dit-il la vérité, et dit-elle tout ?
 * ════════════════════════════════════════════════════════════════════════
 * Deux erreurs, aussi graves l'une que l'autre :
 *
 *   1. UNE ENTRÉE PÉRIMÉE — le registre promet une cible de 28 px, la page
 *      en rend 44 : l'exception n'a plus lieu d'être et le registre ment
 *      (« liste d'excuses »).
 *   2. UNE EXCEPTION MANQUANTE — un contrôle de moins de 44 px existe dans
 *      la page et n'est pas au registre : la règle a été contournée sans le
 *      dire.
 *
 * On mesure donc dans le DOM réel (pas dans le CSS) : chaque élément portant
 * `data-lexc44` est mis en correspondance avec son entrée, sa hauteur réelle
 * est comparée à celle qu'elle annonce, puis TOUS les éléments interactifs de
 * la page sont mesurés.
 *
 * ── LE SEUIL N'EST PAS 44, ET C'EST VOULU ────────────────────────────────
 * La 2.5.8 (WCAG 2.2, niveau AA) demande 24 × 24 px, OU 24 px de dégagement
 * entre deux cibles. 44 px est le niveau AAA (2.5.5) — une visée de confort,
 * qu'on cherche à atteindre, pas un plancher de conformité. Un audit qui
 * exige 44 px partout produit des centaines de lignes sur des liens de texte
 * en ligne (« Mentions légales » dans une phrase), qu'aucune règle ne
 * condamne et qu'on ne peut pas corriger sans casser la phrase.
 *
 * L'audit signale donc :
 *   · ERROR  — une cible de moins de 24 px, non déclarée, ET sans dégagement
 *              suffisant : c'est une non-conformité AA.
 *   · NOTICE — une cible entre 24 et 44 px, non déclarée : le registre
 *              pourrait la nommer, mais rien n'est cassé. On la compte et on
 *              la plafonne par surface au lieu d'inonder la sortie.
 *
 * Le dégagement se mesure sur la boîte de chaque cible contre les AUTRES
 * cibles de la même page : deux liens de texte séparés de 8 px dans deux
 * paragraphes différents satisfont la règle par l'espace, pas par la taille.
 *
 * Usage : BASE_URL=http://127.0.0.1:3200 node scripts/audit-lexc44.cjs
 * ─────────────────────────────────────────────────────────────────────── */
const { launch } = require("../.regression/launch.cjs");

const BASE = process.env.BASE_URL || "http://127.0.0.1:3200";
const TOL = 1.5; // arrondis de sous-pixel
const CONFORT = 44; // cible visée (WCAG 2.5.5, AAA)
const PLANCHER = 24; // conformité (WCAG 2.5.8, AA)

/* Les pages où le registre s'applique : le pied de page et la barre noire
 * sont dans la coque, donc partout ; la fiche et l'accueil portent le rail. */
const PAGES = [
  "/",
  "/boutique",
  "/boutique/boeuf",
  "/boutique/boeuf/cote-de-boeuf-maturee-28-jours",
  "/devis",
  "/faq",
  "/panier",
];

(async () => {
  /* Le registre est du TypeScript : on le lit avec le compilateur du projet
   * plutôt qu'en le ré-analysant à la main — c'est la même valeur que le
   * runtime consomme. */
  const ts = require("typescript");
  const fs = require("fs");
  const path = require("path");
  const fichier = path.join(__dirname, "..", "src", "shared", "lib", "lexc44.ts");
  const source = fs.readFileSync(fichier, "utf8");
  const transpile = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const module_ = { exports: {} };
  new Function("exports", "module", transpile)(module_.exports, module_);
  const { LEXC_44 } = module_.exports;

  const registre = new Map(LEXC_44.map((e) => [e.id, e]));
  console.log(`Registre LEXC_44 : ${registre.size} entrées — ${[...registre.keys()].join(", ")}\n`);

  const navigateur = await launch();
  const problemes = [];
  const notices = [];
  const vus = new Set();

  for (const chemin of PAGES) {
    const context = await navigateur.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    await page.goto(BASE + chemin, { waitUntil: "networkidle" });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(450);

    const { declares, petits } = await page.evaluate(({ CONFORT }) => {
      /* Tous les éléments qui portent un identifiant du registre. */
      const declares = [...document.querySelectorAll("[data-lexc44]")].map((el) => {
        const r = el.getBoundingClientRect();
        return {
          id: el.getAttribute("data-lexc44"),
          h: Math.round(r.height * 10) / 10,
          texte: (el.textContent || el.getAttribute("aria-label") || "").trim().slice(0, 44),
          /* La cible réelle d'un lien de pied de page est son pseudo-élément
           * `::after` : c'est lui qui reçoit le doigt. On lit sa boîte, et
           * c'est le MAXIMUM des deux qui fait foi. */
          hCible: (() => {
            const a = getComputedStyle(el, "::after");
            if (a.content === "none" || a.position !== "absolute") return Math.round(r.height * 10) / 10;
            const haut = Number.parseFloat(a.height) || 0;
            return Math.round(Math.max(r.height, haut) * 10) / 10;
          })(),
        };
      });

      /* Tous les contrôles interactifs, y compris ceux qui ne sont pas au
       * registre. On exclut ce qui n'est pas atteignable (masqué, `inert`,
       * aria-hidden) et les éléments purement décoratifs. */
      const selecteur =
        "a[href], button, input:not([type=hidden]), select, textarea, summary, [role=button], [role=link], [role=tab], [role=checkbox], [role=switch], [tabindex]:not([tabindex='-1'])";
      const boites = [];
      for (const el of document.querySelectorAll(selecteur)) {
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue;
        const cs = getComputedStyle(el);
        if (cs.visibility === "hidden" || cs.display === "none" || Number(cs.opacity) === 0) continue;
        if (el.closest("[inert]") || el.closest("[aria-hidden='true']")) continue;
        if (r.height >= CONFORT - 0.5) continue;
        /* Le dégagement : distance au plus proche AUTRE contrôle, en
         * horizontal ou en vertical, hors de la même ligne de texte. */
        let degagement = Infinity;
        for (const autre of document.querySelectorAll(selecteur)) {
          if (autre === el || el.contains(autre) || autre.contains(el)) continue;
          const b = autre.getBoundingClientRect();
          if (b.width === 0 || b.height === 0) continue;
          const dx = Math.max(0, Math.max(r.left - b.right, b.left - r.right));
          const dy = Math.max(0, Math.max(r.top - b.bottom, b.top - r.bottom));
          const d = Math.hypot(dx, dy);
          /* Un voisin qui contient ou prolonge la même phrase ne compte pas :
           * « Mentions légales, CGV et Cookies » sont une seule cible
           * logique. On ignore donc les voisins situés à moins de 2 px en
           * vertical (même ligne) — ils font partie du même flux. */
          if (dy < 2 && dx < 2) continue;
          if (d < degagement) degagement = d;
        }
        boites.push({
          id: el.getAttribute("data-lexc44"),
          h: Math.round(r.height * 10) / 10,
          degagement: Number.isFinite(degagement) ? Math.round(degagement * 10) / 10 : null,
          balise: el.tagName.toLowerCase(),
          texte: (el.textContent || el.getAttribute("aria-label") || "").trim().replace(/\s+/g, " ").slice(0, 48),
        });
      }
      return { declares, petits: boites };
    }, { CONFORT });

    /* ── 1. Les entrées déclarées existent-elles, et à la bonne hauteur ? ── */
    for (const d of declares) {
      if (!d.id) {
        problemes.push(`${chemin} — un élément porte data-lexc44 sans identifiant`);
        continue;
      }
      vus.add(d.id);
      const entree = registre.get(d.id);
      if (!entree) {
        problemes.push(`${chemin} — « ${d.id} » est dans le DOM mais PAS au registre`);
        continue;
      }
      /* On compare la CIBLE (pseudo-élément compris) à la hauteur déclarée,
       * qui décrit la cible offerte — pas la hauteur de ligne. Un lien de
       * 22 px dont le `::after` fait 44 px est correctement couvert. */
      if (Math.abs(d.h - entree.height) > TOL && d.hCible <= d.h + TOL) {
        /* La ligne rendue diffère de ce qu'annonce le registre ET aucun
         * pseudo-élément ne la rattrape : l'entrée est périmée. */
        problemes.push(
          `${chemin} — « ${d.id} » : registre ${entree.height} px, rendu ${d.h} px ` +
            `(${d.texte}) → entrée périmée`,
        );
      }
      if (d.hCible < entree.height - TOL) {
        problemes.push(
          `${chemin} — « ${d.id} » : le registre annonce ${entree.height} px, la cible en offre ${d.hCible} ` +
            `(${d.texte}) → entrée optimiste`,
        );
      }
      if (d.hCible < PLANCHER) {
        problemes.push(`${chemin} — « ${d.id} » : cible de ${d.hCible} px, sous le plancher de ${PLANCHER} px`);
      }
    }

    /* ── 2. Les cibles trop petites sont-elles toutes déclarées ? ────────── */
    for (const p of petits) {
      if (p.id && registre.has(p.id)) continue;
      const degage = p.degagement !== null && p.degagement >= PLANCHER;
      if (p.h < PLANCHER && !degage) {
        problemes.push(
          `ERROR ${chemin} — cible de ${p.h} px, sans dégagement : <${p.balise}> « ${p.texte} »`,
        );
      } else if (p.h < PLANCHER && degage) {
        notices.push(`${chemin} — ${p.h} px mais dégagée de ${p.degagement} px : « ${p.texte} »`);
      } else {
        notices.push(`${chemin} — ${p.h} px : <${p.balise}> « ${p.texte} »`);
      }
    }

    console.log(
      `${chemin.padEnd(44)} ${String(declares.length).padStart(2)} déclarée(s) · ` +
        `${String(petits.length).padStart(3)} sous ${CONFORT} px · ` +
        `${petits.filter((p) => p.id && registre.has(p.id)).length} couverte(s) · ` +
        `${petits.filter((p) => p.h < PLANCHER).length} sous le plancher`,
    );
    await context.close();
  }

  await navigateur.close();

  /* ── 3. Aucune entrée du registre n'est-elle jamais rendue ? ──────────── */
  for (const id of registre.keys()) {
    if (!vus.has(id)) {
      problemes.push(`« ${id} » figure au registre mais n'a été rendu sur AUCUNE des pages visitées`);
    }
  }

  console.log("");
  /* Les notices sont regroupées par nature pour rester lisibles : on ne
   * noie pas un rapport dans 200 lignes de liens de 21 px parfaitement
   * légaux. Le détail complet reste consultable via NOTICES=1. */
  if (notices.length) {
    const parPage = new Map();
    for (const n of notices) {
      const page_ = n.split(" — ")[0];
      parPage.set(page_, (parPage.get(page_) || 0) + 1);
    }
    console.log(`Notices (cibles entre ${PLANCHER} et ${CONFORT} px, non déclarées — tolérées) :`);
    for (const [page_, n] of parPage) console.log(`  ${page_.padEnd(44)} ${n}`);
    if (process.env.NOTICES === "1") for (const n of notices) console.log("    · " + n);
    console.log("");
  }
  if (problemes.length === 0) {
    console.log(`✓ LEXC_44 : ${registre.size} entrées, registre et rendu concordent sur ${PAGES.length} pages.`);
    process.exit(0);
  }
  console.log(`✗ ${problemes.length} problème(s) :`);
  for (const p of problemes) console.log("  - " + p);
  process.exit(1);
})().catch((erreur) => {
  console.error("Audit impossible :", erreur.message);
  process.exit(2);
});
