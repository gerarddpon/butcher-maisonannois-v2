"use client";

import * as React from "react";
import type { FulfilmentMode, Slot } from "@/core/domain/fulfilment";
import { fulfilmentService } from "@/services/fulfilment-service";
import { useCartStore } from "@/features/cart/cart-store";
import { useServiceQuery } from "@/shared/lib/use-service";
import { cn } from "@/shared/lib/cn";
import { Button } from "@/shared/ui";

/* ──────────────────────────────────────────────────────────────────────────
 * RETRAIT ET CRÉNEAU, DÈS LA FICHE (constats F-18 / F-36, action R-06)
 *
 * Ce que disait l'audit, et qui était juste : le client découvrait le lieu de
 * retrait et le créneau APRÈS avoir décidé de la pièce, dans le panier puis au
 * tunnel. Or c'est une information qui pèse sur la décision elle-même — « une
 * côte maturée 28 jours, est-ce que je peux l'avoir demain midi ? ». Sur une
 * pièce à 72 h de préparation, elle est même la première question.
 *
 * Trois décisions ont cadré la forme :
 *  ① **On ne duplique pas le tunnel.** Le choix posé ici s'écrit dans le même
 *    état de panier que le panneau du tiroir et l'étape 2 du tunnel : une
 *    seule source, aucun écrasement. La fiche n'a pas de second moteur de
 *    créneaux, elle lit le premier créneau réellement réservable.
 *  ② **Ce n'est pas un formulaire.** Pas de calendrier, pas de grille de 22
 *    boutons : le premier créneau disponible, son jour et son heure, et le
 *    choix complet au moment du panier. La fiche sert à décider de la pièce ;
 *    le tunnel à décider de l'heure.
 *  ③ **Rien d'inventé.** L'adresse et le statut viennent de la boutique
 *    choisie ; le délai vient de la pièce. La phrase figée « retrait dès
 *    demain 9h », qui mentait le dimanche et les jours de fermeture, est
 *    remplacée par un créneau calculé.
 * ──────────────────────────────────────────────────────────────────────── */

export function FulfilmentPicker({ leadTimeHours, basketKg }: { leadTimeHours: number; basketKg: number }) {
  const fulfilment = useCartStore((state) => state.fulfilment);

  /* Ouvre le tiroir GLOBAL de réception (recette §4.3). La fiche ne gère
   * plus ni mode, ni boutique, ni créneau en local : elle lit `fulfilment`
   * du store, la même source que l'en-tête et le panier. */
  const openFulfilmentDrawer = useCartStore((state) => state.openFulfilmentDrawer);

  const mode: FulfilmentMode = fulfilment.mode;
  const storeId = fulfilment.storeId ?? "store-sannois";

  const storesQuery = useServiceQuery(() => fulfilmentService.getStores(), []);
  const stores = storesQuery.data ?? [];
  const store = stores.find((item) => item.id === storeId);

  /* Le délai vient de la pièce ; le poids du panier, de la sélection en cours
   * d'édition. Le premier créneau bouge donc dès qu'on change de poids — même
   * calcul que dans le panier, pas une estimation parallèle. */
  const slotsQuery = useServiceQuery(
    () => fulfilmentService.getSlots({ storeId, mode, leadTimeHours, basketKg, days: 8 }),
    [storeId, mode, leadTimeHours, basketKg],
  );
  const slots: Slot[] = slotsQuery.data ?? [];
  const first = slots.find((slot) => slot.status === "available" || slot.status === "almost-full");
  /* L'état affiché vient du STORE, pas d'une comparaison avec le premier
   * créneau disponible : si le client a gardé « jeudi 10h » dans le tiroir,
   * la fiche doit dire jeudi 10h, même si lundi 8h est le premier libre. */
  const kept = Boolean(fulfilment.confirmed && fulfilment.slotId);
  const chosen = kept ? slots.find((slot) => slot.id === fulfilment.slotId) : undefined;
  const shown = chosen ?? first;

  /* « mardi 3 novembre », avec la seule majuscule de début de phrase : le
   * `capitalize` CSS mettait une majuscule à chaque mot — « Mardi 3 Novembre »,
   * qu'aucune boucherie n'écrit. */
  const dayLabel = (slot: Slot) => {
    const label = new Date(`${slot.date}T12:00:00`).toLocaleDateString("fr-FR", {
      weekday: "long",
      day: "numeric",
      month: "long",
    });
    return label.charAt(0).toUpperCase() + label.slice(1);
  };
  const timeLabel = (hhmm: string) => hhmm.replace(":", "h");

  return (
    <section aria-labelledby="retrait-titre" className="mt-8 rounded-lg bg-lin-100 p-4 sm:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="retrait-titre" className="text-small font-semibold text-ardoise-900">
          {mode === "pickup" ? "Retrait au comptoir" : "Livraison réfrigérée"}
        </h2>
        <button
          type="button"
          onClick={() => openFulfilmentDrawer()}
          aria-haspopup="dialog"
          className="tap text-caption font-semibold text-ardoise-700 underline underline-offset-2 transition-colors hover:text-ardoise-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700"
        >
          Changer de mode
        </button>
      </div>

      {mode === "pickup" && (
        <p className="mt-1 text-caption leading-relaxed text-ardoise-600">
          {store
            ? `${store.name} — ${store.address.line1}, ${store.address.postalCode} ${store.address.city}`
            : "Chargement de la boutique…"}
          {store?.statusLabel ? ` · ${store.statusLabel}` : ""}
        </p>
      )}

      {slotsQuery.loading ? (
        <div className="skeleton mt-3 h-11 rounded" />
      ) : shown ? (
        <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
          <p className="min-w-0 flex-1 text-small text-ardoise-800">
            <span>
              {dayLabel(shown)}, {timeLabel(shown.startTime)} – {timeLabel(shown.endTime)}
            </span>
            {leadTimeHours > 24 && (
              <span className="block text-caption text-ardoise-500">Préparation {leadTimeHours} h comprise dans ce délai.</span>
            )}
            {!kept && (
              <span className="block text-caption text-ardoise-500">Premier créneau possible — modifiable.</span>
            )}
          </p>
          {/* Recette §4.3 : « Garder ce créneau / Créneau gardé » devient
           * « Modifier », qui ouvre le MÊME tiroir que l'en-tête, sur
           * l'onglet des créneaux. La fiche n'écrit plus dans le store en
           * douce : elle ne peut donc plus contredire l'en-tête. */}
          <Button
            variant="secondary"
            size="sm"
            onClick={() => openFulfilmentDrawer(kept ? { tab: "slots" } : { tab: "all" })}
            className="shrink-0"
            aria-haspopup="dialog"
          >
            {kept ? "Modifier" : "Choisir le créneau"}
          </Button>
        </div>
      ) : (
        <p className="mt-3 text-small text-ardoise-600">
          Aucun créneau ouvert sur les huit prochains jours pour ce panier. Choisissez un autre mode de réception, ou
          appelez le comptoir.
        </p>
      )}

      <p className="mt-3 border-t border-lin-300/60 pt-3 text-caption leading-relaxed text-ardoise-500">
        {mode === "pickup"
          ? "Retrait gratuit, préparé à l'heure. L'heure exacte se confirme au panier."
          : "Frais de livraison annoncés avant le paiement, offerts au-delà du seuil de la Maison."}
      </p>
    </section>
  );
}
