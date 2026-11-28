import type { Store } from "@/core/domain/fulfilment";

/* Règles d'horaires — fonctions pures, testables, partagées par le serveur et
 * le client. Voir `openingSentence` pour la phrase unique de la maison. */

/* ── LA PHRASE D'HORAIRES, CALCULÉE ──────────────────────────────────────────
 * « Mardi au samedi, 8h – 19h30 ; dimanche, 8h – 12h30 » — à partir des
 * horaires réellement publiés pour le comptoir principal. Plus aucune page ne
 * réécrit cette phrase à la main : c'est la règle de la maison depuis l'audit
 * (trois horaires différents pour une même maison).
 */

/** Formate « 08:00 » en « 8h » et « 19:30 » en « 19h30 ». */
const hhmm = (value: string) => value.replace(":00", "h").replace(":", "h");

/** Regroupe les jours consécutifs qui partagent les mêmes heures. */
export function openingSentence(stores: Store[]): string {
  const store = stores[0];
  if (!store || store.hours.length === 0) return "Retrait sur créneau, du mardi au samedi";

  /* On parcourt mardi → lundi (la semaine du commerce commence le mardi). */
  const order = [2, 3, 4, 5, 6, 0, 1];
  const slots = order.map((weekday) => {
    const slot = store.hours.find((h) => h.weekday === weekday);
    return {
      weekday,
      label: slot?.label ?? "",
      hours: !slot || slot.open === "Fermé" ? null : `${hhmm(slot.open)} – ${hhmm(slot.close)}`,
    };
  });

  /* Regroupement : une plage = un libellé + des heures identiques. */
  const groups: { from: string; to: string; hours: string }[] = [];
  for (const slot of slots) {
    if (!slot.hours) continue;
    const last = groups[groups.length - 1];
    if (last && last.hours === slot.hours) last.to = slot.label;
    else groups.push({ from: slot.label, to: slot.label, hours: slot.hours });
  }

  return groups
    .map((group, index) => {
      const from = index === 0 ? group.from : group.from.toLowerCase();
      const days = group.from === group.to ? from : `${from} au ${group.to.toLowerCase()}`;
      return `${days}, ${group.hours}`;
    })
    .join(" ; ");
}
