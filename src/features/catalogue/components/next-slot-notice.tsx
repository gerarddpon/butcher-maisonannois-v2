import { firstAvailableSlot } from "@/core/rules/slots";
import { fulfilmentService } from "@/services/fulfilment-service";
import { env } from "@/core/config/env";

/* ─────────────────────────────────────────────────────────────────────────
 * DIS-03 · « Commandez maintenant, retirez demain dès 10 h »
 *
 * Le constat de l'audit B était juste : la bande « Cette semaine » invitait à
 * commander sans jamais dire jusqu'à quand. Mais une échéance affichée est un
 * **engagement**, et le plan est formel : la dériver des règles de créneau,
 * jamais l'écrire à la main — la maison a déjà corrigé une horloge en dur
 * dans ce projet.
 *
 * D'où le choix : ce composant ne calcule aucune heure. Il **demande** à
 * `fulfilmentService.getSlots()` le premier créneau réellement disponible,
 * avec le délai standard du catalogue vide (0 h), et n'affiche que ce que le
 * moteur lui rend. Si le moteur ne rend rien — magasin fermé, calendrier
 * vide, service indisponible — la bande ne s'affiche pas du tout : une
 * échéance fausse est pire que pas d'échéance.
 *
 * Le libellé reste au conditionnel du réel : « Retrait possible mar. 10 nov. dès 15 h 30 », et
 * non « Commandez avant 18 h ». Le moteur dit le premier créneau *ouvrable*,
 * il ne dit pas l'heure limite de commande pour l'attraper ; annoncer une
 * heure limite inventée serait exactement le défaut qu'on veut éviter.
 * ───────────────────────────────────────────────────────────────────────── */

export async function NextSlotNotice() {
  let slot: Awaited<ReturnType<typeof premiereDisponibilite>> = null;
  try {
    slot = await premiereDisponibilite();
  } catch {
    return null;
  }
  if (!slot) return null;

  return (
    <p
      className="mt-3 inline-flex flex-wrap items-center gap-x-2 gap-y-1 rounded-control bg-lin-100 px-2.5 py-1.5 text-small text-ardoise-700"
      data-next-slot=""
    >
      <span aria-hidden="true" className="size-1.5 rounded-full bg-bordeaux-700" />
      <span>
        Retrait possible <strong className="font-semibold text-ardoise-900">{slot.day}</strong>{" "}
        <span className="tabular-nums">{slot.time}</span>
      </span>
      <span className="text-caption text-ardoise-500">
        — créneau vérifié à l&apos;instant, préparation comprise.
      </span>
    </p>
  );
}

/* Le délai standard est celui d'un panier vide : c'est le plancher de la
 * maison, pas une valeur choisie ici. `defaultLeadHours` du store de panier
 * n'est pas importable côté serveur (état client) ; 0 laisse le moteur
 * appliquer ses propres règles de délai par mode de réception, ce qui est
 * exactement ce qu'on veut pour une promesse générale. */
async function premiereDisponibilite() {
  const [store] = await fulfilmentService.getStores();
  if (!store) return null;
  const slots = await fulfilmentService.getSlots({
    storeId: store.id,
    mode: "pickup",
    leadTimeHours: 0,
    basketKg: 0,
    days: 4,
  });
  const premier = firstAvailableSlot(slots);
  if (!premier) return null;
  /* `label` du moteur : « sam. 31 oct. · 10h00 – 10h30 ». On garde le jour et
   * le début de plage, rien d'inventé. */
  const [jour, plage] = premier.label.split(" · ");
  if (!jour || !plage) return null;
  return { day: jour.trim(), time: `dès ${plage.split("–")[0]!.trim()}` };
}
