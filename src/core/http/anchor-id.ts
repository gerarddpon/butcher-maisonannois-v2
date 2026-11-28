/**
 * Identifiants d'ancre sûrs pour `id` / `aria-labelledby` / `aria-controls`.
 *
 * Un identifiant HTML ne peut contenir ni espace ni « & » : `aria-labelledby`
 * est une liste d'identifiants SÉPARÉS PAR DES ESPACES, si bien que
 * `"g-En cours"` se lit comme deux identifiants, `g-En` et `cours`, dont
 * aucun n'existe — la section perd son nom accessible alors que le titre est
 * juste à côté. Le texte affiché n'a pas à changer : seul l'identifiant est
 * normalisé. Les accents sont dépliés, tout le reste devient un tiret.
 */
export function anchorId(raw: string): string {
  return raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase();
}
