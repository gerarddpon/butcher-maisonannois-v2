#!/usr/bin/env node
/**
 * Garde-fou des noms de rayon — aucun nom tronqué, à aucune largeur.
 *
 *   node scripts/audit-tuiles.cjs
 *   BASE_URL=http://127.0.0.1:3200 node scripts/audit-tuiles.cjs
 *
 * ── Pourquoi ce script existe ──────────────────────────────────────────────
 * La grille des rayons a longtemps rendu 4 noms sur 8 en ellipse à 1 280 px
 * (« Canard &… », « Volailles de notre… », « Préparations… », « Méchoui &… »).
 * Le commentaire du composant assumait ce compromis au nom d'une règle juste
 * (ne pas descendre sous 12 px) et d'une conclusion fausse (qu'un nom de rayon
 * pouvait se couper).
 *
 * Un nom de rayon est du CONTENU : il identifie ce qu'on achète. L'ellipse y
 * perd de l'information, elle ne la résume pas.
 *
 * ── Ce qu'il mesure ────────────────────────────────────────────────────────
 * Pour chaque tuile de rayon : la largeur NATURELLE du nom, obtenue en clonant
 * le nœud hors flux en `nowrap` avec la police et le lettrage calculés, puis
 * comparée à la largeur où il est rendu. `scrollWidth` ne conviendrait pas :
 * un `line-clamp` ne le gonfle pas, et c'est précisément le cas à détecter.
 *
 * Une tolérance de 1 px absorbe l'arrondi des moteurs. Au-delà, c'est un
 * rognage.
 */

const path = require("node:path");
const { launch } = require(path.join(__dirname, "..", ".regression", "launch.cjs"));

const BASE = process.env.BASE_URL || "http://127.0.0.1:3200";
/* Les largeurs où la grille change de forme, plus les paliers usuels. */
const LARGEURS = [390, 768, 1024, 1280, 1440, 1536, 1920];
const ROUTES = ["/", "/boutique"];

function sonde() {
  const tuiles = [...document.querySelectorAll("a, li")].filter((el) => {
    const nom = el.querySelector("p.font-serif");
    return nom && el.getBoundingClientRect().width > 60;
  });

  const out = [];
  const vus = new Set();
  for (const tuile of tuiles) {
    const nom = tuile.querySelector("p.font-serif");
    if (!nom) continue;
    const texte = nom.textContent.replace(/\s+/g, " ").trim();
    if (!texte || vus.has(texte)) continue;

    const rect = nom.getBoundingClientRect();
    const cs = getComputedStyle(nom);

    /* Largeur naturelle : clone hors flux, une seule ligne. */
    const clone = nom.cloneNode(true);
    clone.style.cssText = [
      "position:absolute",
      "visibility:hidden",
      "white-space:nowrap",
      "left:-9999px",
      `font:${cs.font}`,
      `letter-spacing:${cs.letterSpacing}`,
    ].join(";");
    document.body.appendChild(clone);
    const naturel = clone.getBoundingClientRect().width;
    clone.remove();

    /* Hauteur d'une ligne, pour compter les lignes rendues. */
    const lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.2;
    const lignes = Math.round(rect.height / lh);

    vus.add(texte);

    /* Un nom tient s'il est soit assez large pour une ligne, soit rendu sur
     * plusieurs lignes ET que la largeur naturelle tient dans le nombre de
     * lignes disponibles. On mesure le cas réel : le nom est rogné quand la
     * largeur naturelle dépasse `largeur × lignes autorisées`. */
    const clamp = getComputedStyle(nom).webkitLineClamp;
    const lignesAutorisees = clamp === "none" ? 99 : parseInt(clamp, 10) || 99;
    const capacite = rect.width * lignesAutorisees;
    out.push({
      texte,
      dispo: Math.round(rect.width),
      naturel: Math.round(naturel),
      lignes,
      lignesAutorisees,
      rogne: naturel > capacite + 1,
    });
  }
  return out;
}

(async () => {
  const navigateur = await launch();
  let rognes = 0;
  let mesurees = 0;

  for (const largeur of LARGEURS) {
    const ctx = await navigateur.newContext({ viewport: { width: largeur, height: 900 } });
    const page = await ctx.newPage();

    for (const route of ROUTES) {
      await page.goto(BASE + route, { waitUntil: "networkidle", timeout: 30000 });
      await page.evaluate(() => document.fonts.ready).catch(() => {});
      await page.waitForTimeout(350);

      const tuiles = await page.evaluate(sonde);
      mesurees += tuiles.length;
      const fautives = tuiles.filter((t) => t.rogne);
      rognes += fautives.length;

      const pire = tuiles.reduce((a, t) => Math.max(a, t.naturel / t.dispo), 0);
      console.log(
        `${fautives.length ? "KO " : "OK "} ${String(largeur).padStart(5)} px  ${route.padEnd(10)}`
          + `${tuiles.length} tuile(s) · tension max ${pire.toFixed(2)}×`,
      );
      for (const f of fautives) {
        console.log(
          `       · « ${f.texte} » — naturel ${f.naturel} px dans ${f.dispo} px`
            + ` × ${f.lignesAutorisees} ligne(s)`,
        );
      }
    }
    await ctx.close();
  }

  await navigateur.close();
  console.log(`\n${mesurees} tuile(s) mesurée(s) sur ${LARGEURS.length} largeurs · ${rognes} rognage(s)`);
  if (rognes === 0) console.log("Suite verte : aucun nom de rayon tronqué.");
  process.exit(rognes === 0 ? 0 : 1);
})().catch((err) => {
  console.error("Échec de l'audit :", err.message);
  process.exit(1);
});
