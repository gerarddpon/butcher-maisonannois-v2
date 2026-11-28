"use client";

import * as React from "react";
import { useFormStatus } from "react-dom";
import type { FulfilmentMode, Slot } from "@/core/domain/fulfilment";
import { changeFulfilmentAction } from "@/portal/actions/orders";
import { Dialog } from "@/shared/ui/dialog";
import { Button } from "@/shared/ui/button";
import { useHydrated } from "@/shared/lib/use-hydrated";
type SlotChoiceOption = {
  value: string;
  label: string;
  mode: FulfilmentMode;
  date: string;
  startTime: string;
  endTime: string;
  shortLabel: string;
  status: Slot["status"];
};

const modeLabel = (mode: FulfilmentMode) => mode === "pickup" ? "Retrait en boutique" : "Livraison";
const atLocalNoon = (isoDate: string) => new Date(`${isoDate}T12:00:00`);
const monthLabel = (isoDate: string) => atLocalNoon(isoDate).toLocaleDateString("fr-FR", { month: "long", year: "numeric" });
const dayLabel = (isoDate: string) => atLocalNoon(isoDate).toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" });
const timeLabel = (time: string) => time.replace(":", "h");

function SaveSlotButton({ canSave }: { canSave: boolean }) {
  const { pending } = useFormStatus();
  return (
    <>
      <Button type="submit" variant="primary" disabled={!canSave || pending} loading={pending}>
        Enregistrer le nouveau créneau
      </Button>
      <span className="sr-only" role="status" aria-live="polite">
        {pending ? "Enregistrement du nouveau créneau en cours." : ""}
      </span>
    </>
  );
}

export function ChangeFulfilmentDialog({
  reference,
  currentLabel,
  currentMode,
  currentChoiceValue,
  choices,
  phoneHref,
  triggerLabel = "Changer le retrait ou la livraison",
  triggerVariant = "secondary",
}: {
  reference: string;
  currentLabel: string;
  currentMode: FulfilmentMode;
  currentChoiceValue: string;
  choices: SlotChoiceOption[];
  phoneHref: string;
  /**
   * Le libellé du bouton qui ouvre le dialogue.
   *
   * Sur le détail de commande, il décrit l'objet du geste (« Changer le
   * retrait ou la livraison »). Sur le tableau de bord, la référence parle
   * d'« action immédiate » : « Modifier le créneau », et le bouton est au
   * trait, à côté du bouton plein qui mène au paiement (écart F1). Même
   * dialogue, deux contextes — une prop, pas une copie.
   */
  triggerLabel?: string;
  triggerVariant?: "primary" | "secondary" | "ghost";
}) {
  const hydrated = useHydrated();
  const [open, setOpen] = React.useState(false);
  const [selectedMode, setSelectedMode] = React.useState<FulfilmentMode>(currentMode);
  const [selectedMonth, setSelectedMonth] = React.useState("");
  const [selectedWeekIndex, setSelectedWeekIndex] = React.useState<number | null>(null);
  const [selectedDate, setSelectedDate] = React.useState("");
  const [selectedChoice, setSelectedChoice] = React.useState("");
  const calendarId = React.useId();

  const availableModes = (["pickup", "delivery"] as const).filter((mode) => choices.some((choice) => choice.mode === mode));
  const modeChoices = React.useMemo(
    () => choices.filter((choice) => choice.mode === selectedMode).slice().sort((a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime)),
    [choices, selectedMode],
  );
  const days = React.useMemo(() => {
    const byDate = new Map<string, SlotChoiceOption[]>();
    modeChoices.forEach((choice) => {
      const dateChoices = byDate.get(choice.date) ?? [];
      dateChoices.push(choice);
      byDate.set(choice.date, dateChoices);
    });
    return [...byDate.entries()].map(([date, slots]) => ({ date, slots }));
  }, [modeChoices]);
  const monthKeys = React.useMemo(() => [...new Set(days.map((day) => day.date.slice(0, 7)))], [days]);
  const activeMonth = monthKeys.includes(selectedMonth) ? selectedMonth : (monthKeys[0] ?? "");
  const activeMonthIndex = monthKeys.indexOf(activeMonth);
  const daysByDate = new Map(days.map((day) => [day.date, day]));
  const activeMonthDate = activeMonth ? atLocalNoon(`${activeMonth}-01`) : null;
  const leadingEmptyDays = activeMonthDate ? (activeMonthDate.getDay() + 6) % 7 : 0;
  const activeMonthDayCount = activeMonthDate
    ? new Date(activeMonthDate.getFullYear(), activeMonthDate.getMonth() + 1, 0).getDate()
    : 0;
  const calendarCells: (string | null)[] = [
    ...Array.from({ length: leadingEmptyDays }, () => null),
    ...Array.from({ length: activeMonthDayCount }, (_, index) => {
      const dayNumber = String(index + 1).padStart(2, "0");
      return `${activeMonth}-${dayNumber}`;
    }),
  ];
  const trailingEmptyDays = calendarCells.length > 0 ? (7 - (calendarCells.length % 7)) % 7 : 0;
  calendarCells.push(...Array.from({ length: trailingEmptyDays }, () => null));
  const calendarWeeks: (string | null)[][] = [];
  for (let index = 0; index < calendarCells.length; index += 7) {
    calendarWeeks.push(calendarCells.slice(index, index + 7));
  }
  const firstAvailableMonthDay = days.find((day) => day.date.startsWith(activeMonth));
  const defaultWeekIndex = firstAvailableMonthDay ? calendarWeeks.findIndex((week) => week.includes(firstAvailableMonthDay.date)) : 0;
  const activeWeekIndex =
    selectedWeekIndex !== null && selectedWeekIndex >= 0 && selectedWeekIndex < calendarWeeks.length
      ? selectedWeekIndex
      : Math.max(0, defaultWeekIndex);
  const activeWeek = calendarWeeks[activeWeekIndex] ?? [];
  const activeWeekDates = activeWeek.filter((date): date is string => Boolean(date));
  const activeWeekLabel = activeWeekDates.length
    ? `${dayLabel(activeWeekDates[0]!)} – ${dayLabel(activeWeekDates[activeWeekDates.length - 1]!)}`
    : "";
  const activeDay = daysByDate.get(selectedDate) ?? activeWeekDates.map((date) => daysByDate.get(date)).find(Boolean);
  const canSave = choices.some((choice) => choice.value === selectedChoice && choice.value !== currentChoiceValue);

  const showDialog = () => {
    const firstMode = availableModes.includes(currentMode) ? currentMode : (availableModes[0] ?? currentMode);
    setSelectedMode(firstMode);
    setSelectedMonth("");
    setSelectedWeekIndex(null);
    setSelectedDate("");
    setSelectedChoice("");
    setOpen(true);
  };
  const chooseMode = (mode: FulfilmentMode) => {
    setSelectedMode(mode);
    setSelectedMonth("");
    setSelectedWeekIndex(null);
    setSelectedDate("");
    setSelectedChoice("");
  };
  const chooseMonth = (month: string) => {
    setSelectedMonth(month);
    setSelectedWeekIndex(null);
    setSelectedDate("");
    setSelectedChoice("");
  };
  const chooseWeek = (weekIndex: number) => {
    setSelectedWeekIndex(weekIndex);
    setSelectedDate("");
    setSelectedChoice("");
  };
  const chooseDate = (date: string) => {
    setSelectedMonth(date.slice(0, 7));
    setSelectedWeekIndex(calendarWeeks.findIndex((week) => week.includes(date)));
    setSelectedDate(date);
    setSelectedChoice("");
  };
  const chooseSlot = (choice: SlotChoiceOption) => {
    if (choice.value === currentChoiceValue) return;
    setSelectedChoice(choice.value);
  };
  const closeDialog = () => setOpen(false);

  return (
    <>
      <Button
        type="button"
        variant={triggerVariant}
        size="sm"
        aria-haspopup="dialog"
        aria-expanded={open}
        disabled={!hydrated}
        onClick={showDialog}
      >
        {triggerLabel}
      </Button>

      <Dialog
        open={open}
        onClose={closeDialog}
        title="Modifier le créneau"
        description="Choisissez un mode et un créneau. La disponibilité sera vérifiée à nouveau avant l'enregistrement."
        panelClassName="w-[min(92vw,28rem)] max-h-[calc(100dvh-2rem)]"
        scrollableContentLabel="Contenu du choix de créneau"
      >
        <form action={changeFulfilmentAction} className="space-y-4">
          <input type="hidden" name="reference" value={reference} />

          <div className="rounded-md border border-lin-200 bg-white px-3.5 py-3">
            <p className="text-caption font-semibold text-ardoise-600">Créneau actuel</p>
            <p className="mt-1 text-small leading-relaxed text-ardoise-900">{currentLabel}</p>
          </div>

          <input type="hidden" name="slotChoice" value={selectedChoice} />

          <div className="space-y-3">
            <div>
              <p className="text-small font-semibold text-ardoise-900">Nouveau créneau</p>
              <p className="mt-0.5 text-caption text-ardoise-600">
                Les options reflètent les horaires, délais et capacités disponibles; elles seront vérifiées à nouveau avant l'enregistrement.
              </p>
            </div>

            {availableModes.length > 1 ? (
              <div role="group" aria-label="Mode de réception" className="flex flex-wrap gap-2">
                {availableModes.map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    aria-pressed={selectedMode === mode}
                    onClick={() => chooseMode(mode)}
                    className={`min-h-11 rounded-pill border px-3.5 text-small font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700 ${
                      selectedMode === mode
                        ? "border-ardoise-900 bg-ardoise-900 text-lin-50"
                        : "border-lin-300 bg-white text-ardoise-800 hover:border-ardoise-500"
                    }`}
                  >
                    {modeLabel(mode)}
                  </button>
                ))}
              </div>
            ) : availableModes.length === 1 ? (
              <p className="text-caption font-medium text-ardoise-700">{modeLabel(availableModes[0]!)}</p>
            ) : null}

            {activeMonth && activeMonthDate ? (
              <div className="min-w-0 overflow-hidden rounded-md border border-lin-200 bg-white">
                <div className="flex min-h-12 items-center justify-between gap-2 border-b border-lin-200 px-3">
                  <p data-calendar-month={activeMonth} aria-live="polite" className="text-small font-semibold text-ardoise-900">
                    {monthLabel(`${activeMonth}-01`)}
                  </p>
                  {monthKeys.length > 1 ? (
                    <div role="group" aria-label="Navigation par mois" className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        aria-label="Mois précédent"
                        disabled={activeMonthIndex <= 0}
                        onClick={() => chooseMonth(monthKeys[activeMonthIndex - 1]!)}
                        className="flex size-11 items-center justify-center rounded-control text-ardoise-700 hover:bg-lin-100 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-bordeaux-700 disabled:cursor-not-allowed disabled:text-ardoise-400"
                      >
                        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5">
                          <path d="m12.5 4.5-5 5 5 5" />
                        </svg>
                      </button>
                      <button
                        type="button"
                        aria-label="Mois suivant"
                        disabled={activeMonthIndex < 0 || activeMonthIndex >= monthKeys.length - 1}
                        onClick={() => chooseMonth(monthKeys[activeMonthIndex + 1]!)}
                        className="flex size-11 items-center justify-center rounded-control text-ardoise-700 hover:bg-lin-100 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-bordeaux-700 disabled:cursor-not-allowed disabled:text-ardoise-400"
                      >
                        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5">
                          <path d="m7.5 4.5 5 5-5 5" />
                        </svg>
                      </button>
                    </div>
                  ) : null}
                </div>
                <div className="flex min-h-12 items-center justify-between gap-1 border-b border-lin-100 px-1">
                  {calendarWeeks.length > 1 ? (
                    <div role="group" aria-label="Navigation par semaine" className="flex w-full min-w-0 items-center justify-between gap-1">
                      <button
                        type="button"
                        aria-label="Semaine précédente"
                        disabled={activeWeekIndex <= 0}
                        onClick={() => chooseWeek(activeWeekIndex - 1)}
                        className="flex size-11 shrink-0 items-center justify-center rounded-control text-ardoise-700 hover:bg-lin-100 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-bordeaux-700 disabled:cursor-not-allowed disabled:text-ardoise-400"
                      >
                        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5">
                          <path d="m12.5 4.5-5 5 5 5" />
                        </svg>
                      </button>
                      <p data-calendar-week={activeWeekIndex} data-calendar-week-count={calendarWeeks.length} aria-live="polite" className="min-w-0 flex-1 truncate text-center text-caption text-ardoise-700">
                        {activeWeekLabel}
                      </p>
                      <button
                        type="button"
                        aria-label="Semaine suivante"
                        disabled={activeWeekIndex >= calendarWeeks.length - 1}
                        onClick={() => chooseWeek(activeWeekIndex + 1)}
                        className="flex size-11 shrink-0 items-center justify-center rounded-control text-ardoise-700 hover:bg-lin-100 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-bordeaux-700 disabled:cursor-not-allowed disabled:text-ardoise-400"
                      >
                        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5">
                          <path d="m7.5 4.5 5 5-5 5" />
                        </svg>
                      </button>
                    </div>
                  ) : (
                    <p data-calendar-week={activeWeekIndex} data-calendar-week-count={calendarWeeks.length} aria-live="polite" className="min-w-0 flex-1 truncate text-center text-caption text-ardoise-700">
                      {activeWeekLabel}
                    </p>
                  )}
                </div>
                <p className="px-3 pt-1.5 text-caption text-ardoise-600">Le chiffre indique les créneaux disponibles pour chaque date.</p>
                <div className="overflow-x-auto px-1 pb-2 pt-1">
                  <div role="group" aria-label="Jours de la semaine, seuls les jours avec des créneaux sont sélectionnables" className="grid min-w-[19.25rem] grid-cols-7 gap-0 text-center">
                    {activeWeek.map((date, index) => {
                      if (!date) return <span key={`empty-${activeMonth}-${activeWeekIndex}-${index}`} aria-hidden="true" className="min-h-14 min-w-[2.75rem]" />;
                      const day = daysByDate.get(date);
                      const active = activeDay?.date === date;
                      const spokenDate = atLocalNoon(date).toLocaleDateString("fr-FR", {
                        weekday: "long",
                        day: "numeric",
                        month: "long",
                        year: "numeric",
                      });
                      const weekdayLabel = atLocalNoon(date).toLocaleDateString("fr-FR", { weekday: "short" }).replace(/\.$/, "");
                      const dayNumber = Number(date.slice(-2));
                      const visibleSlotCount = day?.slots.length ?? 0;
                      const countLabel = day
                        ? `${visibleSlotCount} créneau${visibleSlotCount > 1 ? "x" : ""} disponible${visibleSlotCount > 1 ? "s" : ""}`
                        : "aucun créneau réservable";
                      const descriptionId = `${calendarId}-date-${date}`;
                      return (
                        <div key={date} className="min-w-[2.75rem]">
                          <button
                            type="button"
                            data-calendar-day={day ? date : undefined}
                            aria-pressed={active}
                            aria-describedby={descriptionId}
                            disabled={!day}
                            onClick={() => chooseDate(date)}
                            className={`flex min-h-14 w-full min-w-[2.75rem] flex-col items-center justify-center rounded-control border px-0.5 py-1 text-center focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-bordeaux-700 disabled:cursor-not-allowed ${
                              active
                                ? "border-ardoise-900 bg-ardoise-900 text-lin-50"
                                : day
                                  ? "border-transparent bg-lin-50 text-ardoise-900 hover:border-lin-300"
                                  : "border-transparent bg-white text-ardoise-500"
                            }`}
                          >
                            <span className="text-[var(--text-floor)] font-medium capitalize leading-none">{weekdayLabel}</span>
                            <span className="text-small font-semibold tabular-nums">{dayNumber}</span>
                            <span aria-hidden="true" className={`text-[var(--text-floor)] leading-none ${active ? "text-lin-200" : "text-ardoise-500"}`}>
                              {visibleSlotCount}
                            </span>
                          </button>
                          <span id={descriptionId} className="sr-only">
                            {spokenDate}, {countLabel}.
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            ) : null}

            {activeDay ? (
              <div className="space-y-2">
                <p className="text-small font-semibold text-ardoise-900">
                  Créneaux du {atLocalNoon(activeDay.date).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })}
                </p>
                <div role="group" aria-label={`Créneaux du ${dayLabel(activeDay.date)}`} className="grid min-w-0 grid-cols-2 gap-2 min-[420px]:grid-cols-3">
                  {activeDay.slots.map((choice) => {
                    const isCurrent = choice.value === currentChoiceValue;
                    const isSelected = choice.value === selectedChoice;
                    const slotTime = choice.mode === "pickup"
                      ? `${timeLabel(choice.startTime)} – ${timeLabel(choice.endTime)}`
                      : choice.shortLabel;
                    const statusLabel = isCurrent ? "Créneau actuel" : choice.status === "almost-full" ? "Presque complet" : "Disponible";
                    return (
                      <button
                        key={choice.value}
                        type="button"
                        data-slot-choice={choice.value}
                        data-slot-date={choice.date}
                        data-slot-mode={choice.mode}
                        data-current-slot={isCurrent ? "true" : undefined}
                        aria-pressed={isSelected}
                        disabled={isCurrent}
                        onClick={() => chooseSlot(choice)}
                        className={`flex min-h-13 min-w-0 flex-col justify-center rounded-control border px-2.5 py-2 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700 disabled:cursor-not-allowed ${
                          isSelected
                            ? "border-ardoise-900 bg-ardoise-900 text-lin-50"
                            : isCurrent
                              ? "border-lin-300 bg-lin-100 text-ardoise-500"
                              : "border-lin-300 bg-white text-ardoise-900 hover:border-ardoise-700 hover:bg-lin-50"
                        }`}
                      >
                        <span className="block text-small font-semibold leading-snug tabular-nums">{slotTime}</span>
                        <span className={`block text-caption ${isSelected ? "text-lin-200" : "text-ardoise-500"}`}>
                          {statusLabel}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}
            <p className="sr-only" role="status" aria-live="polite">
              {choices.find((choice) => choice.value === selectedChoice)?.label ?? "Aucun nouveau créneau sélectionné."}
            </p>
          </div>

          {choices.length === 0 ? (
            <p role="status" aria-live="polite" className="rounded-md border border-lin-300 bg-ocre-100/60 p-3 text-small leading-relaxed text-ardoise-800">
              Aucun créneau réservable n'est disponible pour cette commande. Appelez la boutique pour étudier une autre solution —{" "}
              <a className="font-semibold underline underline-offset-2" href={phoneHref}>
                contacter la boutique
              </a>
              .
            </p>
          ) : null}

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <SaveSlotButton canSave={canSave} />
            <Button type="button" variant="ghost" onClick={closeDialog}>
              Annuler
            </Button>
          </div>
        </form>
      </Dialog>
    </>
  );
}
