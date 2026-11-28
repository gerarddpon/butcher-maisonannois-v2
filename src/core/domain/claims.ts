/**
 * Pièce jointe d'une réclamation — **type partagé**, sans dépendance.
 * ────────────────────────────────────────────────────────────────────────────
 * Il vit dans `core/domain` et non dans `portal/data/store` pour une raison
 * mesurée, pas théorique : le formulaire de réclamation est un composant
 * **client**, et il lui faut ce type. Or `portal/data/store` importe
 * `node:crypto`, `node:fs` et `node:path` — tirer le magasin dans un bundle
 * navigateur casse la compilation (`UnhandledSchemeError`).
 *
 * Un type n'a pas de code : il peut donc vivre là où les deux mondes le
 * partagent. `portal/data/store` le ré-exporte, l'interface l'importe d'ici, et
 * il n'existe qu'une seule définition.
 */
export type ClaimPhoto = {
  id: string;
  /** Nom d'origine, conservé pour que la personne reconnaisse son fichier. */
  name: string;
  /** Type MIME déclaré au dépôt, après validation. */
  type: string;
  bytes: number;
  addedAt: string;
  /** Adresse de lecture, en production. Absente en démonstration : les aperçus
   *  sont rendus depuis les objets `File` du navigateur, pas depuis le magasin. */
  url?: string;
};
