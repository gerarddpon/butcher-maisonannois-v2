/* ──────────────────────────────────────────────────────────────────────────
 * Garde-fou : un succès ne s'annonce pas comme une erreur
 *
 * Le rendu traduit `?ok=` par `role="status"` et `?erreur=` par `role="alert"`
 * avec un ton de danger. Les Server Actions disposent de deux aides pour cela :
 * `done()` et `fail()`. Les confondre ne casse rien visiblement — le message
 * s'affiche quand même — mais annonce un enregistrement réussi sur le ton
 * d'une alerte, et un lecteur d'écran l'interrompt pour le lire.
 *
 * Mesuré le 31/10/2026 : 18 succès passaient par `fail()`, dont les
 * rétractations, les réclamations et l'enregistrement d'une adresse. Ce script
 * lit la source, sans navigateur : il tient en une seconde et ne peut pas
 * « passer pour de mauvaises raisons ».
 * ──────────────────────────────────────────────────────────────────────── */

const fs = require("fs");
const path = require("path");

const DIR = path.join(__dirname, "..", "src", "portal", "actions");

/* Codes qui décrivent un état final souhaitable. La liste est explicite plutôt
 * que devinée : un `fail()` sur `confirmation-requise` est une erreur légitime,
 * malgré le mot « confirmée ». */
const SUCCES = new Set([
  "profil-enregistre",
  "mot-de-passe-modifie",
  "consentement-confirme",
  "consentement-retire",
  "rapport-enregistre",
  "suppression-annulee",
  "demande-enregistree",
  "export-pret",
  "adresse-enregistree",
  "adresse-supprimee",
  "preference-enregistree",
  "modification-enregistree",
  "annulation-enregistree",
  "solde-regle",
  "retractation-enregistree",
  "reclamation-enregistree",
  "message-envoye",
  "renvoye",
  "demande-envoyee",
  "email-change-envoyee",
  "email-change-confirmee",
  "code-envoye",
  "mot-de-passe-reinitialise",
  "bienvenue",
  "deconnecte",
  "reinitialise",
]);

const fautes = [];
for (const fichier of fs.readdirSync(DIR).filter((f) => f.endsWith(".ts"))) {
  const source = fs.readFileSync(path.join(DIR, fichier), "utf8");
  source.split("\n").forEach((ligne, i) => {
    if (!ligne.includes("fail(")) return;
    const m = ligne.match(/fail\([^;]*?"([a-z0-9-]+)"/);
    if (m && SUCCES.has(m[1])) fautes.push(`${fichier}:${i + 1} — « ${m[1]} » passe par fail()`);
  });
}

if (fautes.length > 0) {
  console.log(`✗ ${fautes.length} succès annoncé(s) comme des erreurs :`);
  fautes.forEach((f) => console.log("   " + f));
  console.log("\nUtiliser done() : un succès s'annonce en role=\"status\", pas en role=\"alert\".");
  process.exit(1);
}
console.log("✓ Aucun succès n'emprunte le canal des erreurs.");
