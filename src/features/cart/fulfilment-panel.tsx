"use client";

import * as React from "react";
import type { Slot, Store } from "@/core/domain/fulfilment";
import { fulfilmentService } from "@/services/fulfilment-service";
import { useCartStore, cartLeadTimeHours, cartTotalGrams } from "./cart-store";
import { useServiceQuery } from "@/shared/lib/use-service";
import { cn } from "@/shared/lib/cn";
import { Button, StatusDot } from "@/shared/ui";
import { formatEuros } from "@/core/utils/format";
import { PROVISIONAL_FREE_ABOVE_CENTS } from "./delivery-thresholds";
import { IconDelivery, IconPickup } from "@/shared/ui/icons";
import type { FulfilmentMode } from "@/core/domain/fulfilment";

/* Panneau de réception : mode + boutique ou code postal + créneau.
 * Le même composant est utilisé par le header et par le tiroir panier. */

export function FulfilmentPanel({ onDone }: { onDone?: () => void }) {
  const { fulfilment, setFulfilment, confirmFulfilment, lines } = useCartStore();
  const [mode, setMode] = React.useState<FulfilmentMode>(fulfilment.mode);
  const [storeId, setStoreId] = React.useState(fulfilment.storeId ?? "store-sannois");
  const [postcode, setPostcode] = React.useState(fulfilment.postcode ?? "");
  const [zoneError, setZoneError] = React.useState<string | null>(null);
  const [zone, setZone] = React.useState<{ id: string; label: string; courier: string; leadTimeHours: number; feeCents: number; freeAboveCents: number } | null>(null);

  const storesQuery = useServiceQuery(() => fulfilmentService.getStores(), []);
  const stores: Store[] = storesQuery.data ?? [];

  const leadHours = React.useMemo(() => Math.max(24, cartLeadTimeHours(lines, 24)), [lines]);
  const basketKg = cartTotalGrams(lines) / 1000;

  const slotsQuery = useServiceQuery(
    () => fulfilmentService.getSlots({ storeId: mode === "pickup" ? storeId : "store-sannois", mode, leadTimeHours: leadHours, basketKg, days: 6 }),
    [storeId, mode, leadHours, basketKg],
  );
  const slots: Slot[] = slotsQuery.data ?? [];
  const days = React.useMemo(() => {
    const grouped = new Map<string, Slot[]>();
    slots.forEach((slot) => {
      const list = grouped.get(slot.date) ?? [];
      list.push(slot);
      grouped.set(slot.date, list);
    });
    return [...grouped.entries()].map(([date, list]) => ({ date, label: list[0]!.label.split(" · ")[0]!, slots: list }));
  }, [slots]);

  /* Un jour peut exister sans être réservable : soit la préparation de 24 h
   * n'est pas terminée, soit toutes ses heures sont passées. Le panneau
   * ouvrait par défaut sur le premier jour de la liste — mesuré sur un panier
   * réel : « Mer. 28 oct. · 0 créneaux », entièrement indisponible, alors que
   * le surlendemain en offrait 22. On ouvre donc sur le premier jour qui a
   * quelque chose à donner, et les jours vides sont annoncés comme tels. */
  const bookable = (day: { slots: Slot[] }) =>
    day.slots.filter((s) => s.status === "available" || s.status === "almost-full").length;
  const firstBookable = days.findIndex((day) => bookable(day) > 0);
  const [dayIndex, setDayIndex] = React.useState<number | null>(null);
  const activeIndex = dayIndex ?? (firstBookable >= 0 ? firstBookable : 0);
  const activeDay = days[Math.min(activeIndex, Math.max(0, days.length - 1))];

  const checkPostcode = async () => {
    setZoneError(null);
    if (!/^\d{5}$/.test(postcode)) {
      setZoneError("Saisissez un code postal à 5 chiffres (ex. 95110).");
      return;
    }
    const resolved = await fulfilmentService.resolveZone(postcode);
    if (!resolved) {
      setZoneError("Nous ne livrons pas encore dans ce secteur. Choisissez le retrait en boutique — c'est gratuit.");
      return;
    }
    setZone({
      id: resolved.id,
      label: resolved.label,
      courier: resolved.carrier === "chronofresh" ? "Chronofresh 24/48 h" : "Coursier réfrigéré",
      leadTimeHours: resolved.leadTimeHours,
      feeCents: resolved.feeCents,
      freeAboveCents: resolved.freeAboveCents,
    });
  };

  const selectedStore = stores.find((s) => s.id === storeId);

  const apply = () => {
    const chosenSlot = fulfilment.slotId ? slots.find((s) => s.id === fulfilment.slotId) : undefined;
    setFulfilment({
      mode,
      storeId: mode === "pickup" ? storeId : "store-sannois",
      postcode: mode === "delivery" ? postcode : undefined,
      zoneId: mode === "delivery" ? zone?.id : undefined,
      label:
        mode === "pickup"
          ? `Retrait · ${selectedStore?.shortName ?? "boutique"}${chosenSlot ? ` · ${chosenSlot.label}` : ""}`
          : `Livraison · ${zone?.courier ?? "à préciser"}${chosenSlot ? ` · ${chosenSlot.label}` : ""}`,
    });
    confirmFulfilment();
    onDone?.();
  };

  return (
    <div className="space-y-5">
      {/* Mode */}
      <div role="radiogroup" aria-label="Mode de réception" className="grid gap-2 sm:grid-cols-2">
        <ModeCard
          active={mode === "pickup"}
          onClick={() => setMode("pickup")}
          icon={<IconPickup size={22} />}
          title="Retrait en boutique"
          subtitle="Gratuit · préparé à l'heure"
          badge="Recommandé"
        />
        <ModeCard
          active={mode === "delivery"}
          onClick={() => setMode("delivery")}
          icon={<IconDelivery size={22} />}
          title="Livraison réfrigérée"
          subtitle="Chronofresh 24/48 h · dès 12,90 €"
        />
      </div>

      {mode === "pickup" ? (
        <fieldset>
          <legend className="text-small font-bold tracking-[0.1em] text-ardoise-500">Choisir ma boutique</legend>
          {/* Une seule mention du motif, au lieu de la répéter sous chaque
            * boutique : trois lignes identiques pour une information commune.
            * Le texte ne s'affiche que si TOUS les comptoirs sont fermés —
            * jamais une phrase figée qui affirmerait un état faux. */}
          {stores.length > 0 && stores.every((store) => !store.openNow) && (
            <p className="mt-1 text-caption leading-relaxed text-ardoise-500">
              Les {stores.length === 1 ? "comptoir est fermé" : `${stores.length} comptoirs sont fermés`} à cette
              heure-ci — votre commande sera préparée pour l'ouverture.
            </p>
          )}
          <div className="mt-3 space-y-2">
            {storesQuery.loading && <div className="skeleton h-16 rounded" />}
            {stores.map((store) => {
              const active = store.id === storeId;
              return (
                <button
                  key={store.id}
                  type="button"
                  onClick={() => {
                    setStoreId(store.id);
                    setFulfilment({ storeId: store.id, slotId: undefined });
                  }}
                  aria-pressed={active}
                  className={cn(
                    /* Cible de la revue : au survol, l'option perdait son fond
                     * (blanc sur blanc) et disparaissait au lieu de répondre.
                     * Ici chaque état a une surface franche : au repos un
                     * lin-50 visible sur la carte blanche, au survol unfond
                     * plus soutenu, à la sélection un fond ambré + filet
                     * primaire. Aucun état n'est plus transparent. */
                    "flex w-full cursor-pointer items-start gap-3 rounded-control border px-3.5 py-3.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700",
                    active
                      ? "border-bordeaux-700 bg-laiton-100 ring-1 ring-bordeaux-700"
                      : "border-lin-400 bg-lin-50 hover:border-ardoise-500 hover:bg-lin-100",
                  )}
                >
                  <span className={cn("mt-1 flex size-4 shrink-0 items-center justify-center rounded-full border", active ? "border-bordeaux-700 bg-bordeaux-700" : "border-lin-400")}>
                    {active && <span className="size-1.5 rounded-full bg-white" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-baseline gap-x-2">
                      <span className="text-small font-semibold text-ardoise-900">{store.shortName}</span>
                      {store.distanceKm && <span className="text-caption text-ardoise-500">à {String(store.distanceKm).replace(".", ",")} km</span>}
                    </span>
                    <span className="mt-0.5 block text-caption text-ardoise-500">
                      {store.address.line1}, {store.address.postalCode} {store.address.city}
                    </span>
                    <span className="mt-1 block">
                      <StatusDot tone={store.openNow ? "success" : "outline"}>
                        {store.statusLabel ?? (store.openNow ? "Ouvert" : "Fermé")}
                      </StatusDot>
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </fieldset>
      ) : (
        <div>
          <label htmlFor="postcode" className="text-small font-bold tracking-[0.1em] text-ardoise-500">
            Code postal de livraison
          </label>
          <div className="mt-2 flex gap-2">
            <input
              id="postcode"
              inputMode="numeric"
              maxLength={5}
              value={postcode}
              onChange={(event) => setPostcode(event.target.value.replace(/\D/g, "").slice(0, 5))}
              placeholder="95110"
              aria-invalid={!!zoneError}
              aria-describedby={zoneError ? "postcode-error" : "postcode-hint"}
              className="h-12 w-32 rounded-md border border-lin-400 px-3 text-body tabular-nums focus-visible:border-ardoise-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700"
            />
            <Button type="button" variant="secondary" onClick={checkPostcode}>
              Vérifier
            </Button>
          </div>
          {zoneError ? (
            <p id="postcode-error" role="alert" className="mt-2 text-caption font-semibold text-danger-700">⚠ {zoneError}</p>
          ) : (
            <p id="postcode-hint" className="mt-2 text-caption text-ardoise-500">
              Livraison offerte dès {formatEuros(zone?.freeAboveCents ?? PROVISIONAL_FREE_ABOVE_CENTS)} · créneaux du mardi au samedi
            </p>
          )}
          {zone && (
            <div className="mt-3 rounded-lg bg-sauge-100 px-3.5 py-3 text-small leading-relaxed text-sauge-700">
              <p className="font-semibold">{zone.label}</p>
              <p className="mt-0.5 text-caption">
                {zone.courier} · {formatEuros(zone.feeCents)} · offerte dès {formatEuros(zone.freeAboveCents)}
              </p>
            </div>
          )}
        </div>
      )}

      {/* Créneaux — ancré : le bouton « Choisir un créneau pour commander »
          du récapitulatif amène directement ici. */}
      {/* Filet supérieur + titre plus contrasté : le bloc date + créneaux
       * flottait au milieu du panneau, sans début ni fin lisibles. */}
      <div id="creneau" className="mt-1 scroll-mt-28 border-t border-lin-200 pt-4">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <h3 className="text-small font-semibold tracking-[0.02em] text-ardoise-600">Choisir un créneau</h3>
          <p className="text-caption text-ardoise-500">Délai de préparation : {leadHours} h</p>
        </div>

        {slotsQuery.loading && <div className="mt-2 skeleton h-24 rounded" />}

        {!slotsQuery.loading && (
          <>
            {/* `-mx-1 px-1` : le filet de sélection (1 px) et l'anneau de focus
             * étaient rognés par le conteneur `overflow-x-auto`. Le jour
             * sélectionné perdait son bord haut ; on réserve 4 px de marge
             * intérieure pour que l'état reste entier, et le fondu de droite
             * dit qu'il reste des jours à faire défiler. */}
            <div className="relative mt-2">
              <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-2 no-scrollbar" role="tablist" aria-label="Jours disponibles">
              {days.map((day, index) => {
                const count = bookable(day);
                const empty = count === 0;
                return (
                  <button
                    key={day.date}
                    role="tab"
                    aria-selected={index === activeIndex}
                    disabled={empty}
                    onClick={() => setDayIndex(index)}
                    className={cn(
                      "min-h-14 shrink-0 cursor-pointer rounded-lg border px-3.5 py-2 text-center transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700",
                      /* Sélection : fond sombre plein, lisible sans anneau (un
                       * anneau sombre sur fond clair se lisait comme un focus).
                       * Survol d'un jour non choisi : le fond s'assombrit d'un
                       * cran, il ne devient jamais blanc sur blanc. */
                      index === activeIndex
                        ? "border-ardoise-900 bg-ardoise-900 text-lin-50 shadow-[var(--shadow-lifted)]"
                        : "border-lin-300 bg-lin-100 text-ardoise-600 hover:border-ardoise-500 hover:bg-lin-200 hover:text-ardoise-900",
                      empty && "cursor-not-allowed bg-lin-100/40 text-ardoise-400 hover:bg-lin-100/40 hover:text-ardoise-400",
                    )}
                  >
                    <span className={cn("block text-caption capitalize", index === activeIndex && "font-semibold")}>{day.label}</span>
                    <span className="mt-0.5 block text-caption tabular-nums opacity-80">
                      {empty ? "Aucun créneau" : `${count} créneaux`}
                    </span>
                  </button>
                );
              })}
              </div>
            </div>

            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {activeDay?.slots.map((slot) => {
                const disabled = slot.status === "full" || slot.status === "unavailable";
                const selected = fulfilment.slotId === slot.id;
                return (
                  <button
                    key={slot.id}
                    type="button"
                    disabled={disabled}
                    aria-pressed={selected}
                    title={slot.reason}
                    onClick={() => setFulfilment({ slotId: slot.id, mode })}
                    className={cn(
                      /* Nettoyage visuel : un créneau libre se lit au FOND, un
                       * créneau complet au fond éteint. Le filet disparaît —
                       * six cases bordées dans une grille faisaient un
                       * damier, exactement ce que la recette reproche. */
                      "min-h-12 cursor-pointer rounded-control px-2.5 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700",
                      selected && "bg-ardoise-900 text-lin-50",
                      !selected && !disabled && "bg-white text-ardoise-900 shadow-[var(--shadow-card)] hover:bg-lin-100",
                      disabled && "cursor-not-allowed bg-lin-100 text-ardoise-400",
                    )}
                  >
                    <span className="block text-small font-semibold tabular-nums">
                      {slot.mode === "pickup" ? slot.shortLabel : slot.shortLabel}
                    </span>
                    <span className={cn("block text-caption", selected ? "text-lin-200" : "text-ardoise-500")}>
                      {slot.status === "almost-full" ? `Plus que ${slot.remaining} créneaux` : slot.status === "full" ? "Complet" : slot.status === "unavailable" ? "Indisponible" : slot.mode === "pickup" ? "Disponible" : "Tournée"}
                    </span>
                  </button>
                );
              })}
            </div>

            {activeDay?.slots.some((s) => s.status === "unavailable") && (
              <p className="mt-2 text-caption text-ardoise-500">
                Les créneaux grisés ne respectent pas le délai de préparation de votre panier.
              </p>
            )}
          </>
        )}
      </div>

      {/* Action du panneau : elle ne doit jamais etre une impasse. Mesure a
        * 390 px : choisir le creneau du moment sans defiler jusqu'a ce bouton
        * laissait le client devant un bouton grise, dans un tiroir qu'il ne
        * pouvait fermer qu'avec la croix. Il y a donc desormais deux issues —
        * confirmer, ou fermer sans rien decider. */}
      <div className="sticky bottom-0 -mx-5 mt-1 flex flex-col gap-2 border-t border-lin-200 bg-lin-50/95 px-5 pb-3 pt-3 backdrop-blur-sm sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:p-0 sm:backdrop-blur-none">
        <Button fullWidth size="lg" onClick={apply} disabled={!fulfilment.slotId || (mode === "delivery" && !zone)}>
          {fulfilment.slotId ? "Confirmer ce créneau" : "Choisissez un créneau pour continuer"}
        </Button>
        <button
          type="button"
          onClick={onDone}
          className="min-h-11 text-caption font-semibold text-ardoise-600 underline underline-offset-2 hover:text-ardoise-900"
        >
          {fulfilment.slotId ? "Plus tard" : "Revenir au panier sans choisir"}
        </button>
      </div>
      <p className="text-center text-caption text-ardoise-500">Vous pourrez modifier ce choix jusqu'au paiement.</p>
    </div>
  );
}

function ModeCard({
  active,
  onClick,
  icon,
  title,
  subtitle,
  badge,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  badge?: string;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={active}
      onClick={onClick}
      className={cn(
        "flex min-h-20 items-start gap-3 rounded-xl border p-3.5 text-left transition-colors",
        active ? "border-bordeaux-700 bg-bordeaux-100/60" : "border-lin-400 bg-white hover:border-ardoise-500",
      )}
    >
      <span className={cn("mt-0.5", active ? "text-bordeaux-700" : "text-ardoise-500")}>{icon}</span>
      <span>
        <span className="block text-small font-bold text-ardoise-900">{title}</span>
        <span className="mt-0.5 block text-caption text-ardoise-500">{subtitle}</span>
        {badge && (
          <span className="mt-1.5 inline-block rounded-xs bg-laiton-100 px-1.5 py-0.5 text-small font-bold tracking-wider text-laiton-700">
            {badge}
          </span>
        )}
      </span>
    </button>
  );
}
