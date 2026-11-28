#!/usr/bin/env node
/**
 * Chaque catégorie du catalogue doit porter une famille d'atelier.
 *
 * Ce contrôle existe parce que le défaut est INVISIBLE : une catégorie sans
 * entrée ne casse rien, elle laisse juste la pastille de famille vide. C'est
 * arrivé sur « grillades » — la côte de bœuf et l'entrecôte Wagyu — c'est-à-dire
 * sur les deux pièces que la référence met en avant.
 *
 *   node scripts/audit-familles.cjs
 *
 * Lecture statique des deux fichiers : aucune base, aucun serveur. Le jour où
 * une catégorie est ajoutée au catalogue, ce contrôle échoue tant qu'elle n'a
 * pas de famille.
 */
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.join(__dirname, "..");
const CATALOGUE = path.join(ROOT, "src/mocks/data/products.ts");
const SERVICE = path.join(ROOT, "src/portal/services/butchery.ts");

const read = (file) => fs.readFileSync(file, "utf8");

const catalogues = [...new Set([...read(CATALOGUE).matchAll(/categorySlug:\s*"([a-z-]+)"/g)].map((m) => m[1]))].sort();
const blocFamilles = read(SERVICE).match(/FAMILY_BY_CATEGORY[^{]*\{([\s\S]*?)\n\};/);
if (!blocFamilles) {
  console.error("✗ FAMILY_BY_CATEGORY introuvable dans services/butchery.ts");
  process.exit(1);
}
const familles = new Set([...blocFamilles[1].matchAll(/^\s*"?([a-z-]+)"?:\s*"/gm)].map((m) => m[1]));

const manquantes = catalogues.filter((categorie) => !familles.has(categorie));
for (const categorie of catalogues) {
  console.log(`  ${manquantes.includes(categorie) ? "✗" : "✓"} ${categorie}`);
}
console.log(
  `\n${catalogues.length} catégorie(s) confrontée(s) aux familles d'atelier · ${manquantes.length} sans famille`,
);
if (manquantes.length > 0) {
  console.error(`\nÀ couvrir dans FAMILY_BY_CATEGORY : ${manquantes.join(", ")}`);
  process.exit(1);
}
