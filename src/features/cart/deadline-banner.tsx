"use client";

import * as React from "react";
import Link from "next/link";
import { resolveDeadline, type DeadlineSource } from "@/core/rules/deadline";
import { cn } from "@/shared/lib/cn";

/* ── Fuseau EXPLICITE (défaut n° 12, axe 2) ────────────────────────────────
 * `Date#getHours()` et `toLocaleDateString()` sans `timeZone` lisent le fuseau
 * du processus : UTC côté serveur, Europe/Paris côté navigateur français. Ce
 * composant est CLIENT et n'affiche rien au premier rendu (`deadline` vaut
 * `null`), donc pas de divergence à l'hydratation ; mais le fuseau reste
 * implicite, et un futur rendu serveur rendrait une heure fausse. On nomme
 * donc le fuseau une fois, et on lit l'heure à travers lui. */
const SITE_TIME_ZONE = "Europe/Paris";
/* `format()` d'un formateur `fr-FR` rend « 00 h » : on ne relit pas ce texte,
 * on demande les PARTIES typées (hour/minute), qui sont des nombres bruts. */
const formatParts = new Intl.DateTimeFormat("fr-FR", {
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZone: SITE_TIME_ZONE,
});
const heureEtMinute = (d: Date): [string, string] => {
  const parts = formatParts.formatToParts(d);
  const lire = (type: "hour" | "minute"): string => {
    const valeur = parts.find((part) => part.type === type)?.value ?? "00";
    return valeur.padStart(2, "0");
  };
  return [lire("hour"), lire("minute")];
};

/* ─────────────────────────────────────────────────────────────────────────
 * CRT-04 · le compte à rebours, dans le panier
 *
 * « Commandez dans 3 h 12 pour garder le créneau du sam. 10 nov. à 10h00. »
 *
 * Deux règles tenues ici, et rien d'autre :
 *
 *   1. **Aucune valeur n'est inventée.** L'échéance vient de
 *      `resolveDeadline()`, qui prend en priorité `serverDeadline` (rendue par
 *      l'API quand elle existera), puis `slot.cutoffAt` du moteur de créneaux.
 *      Sans l'une ou l'autre, ce composant n'affiche **rien**.
 *   2. **Le décompte ne dérive pas.** Un `setInterval` de 1 000 ms décale :
 *      après vingt minutes, il a perdu plusieurs secondes, et un compte à
 *      rebours de commerce ne peut pas être approximatif. On recalcule donc à
 *      chaque tic depuis `Date.now()`, et on programme le prochain tic sur la
 *      frontière de la minute suivante — pas « dans 1 000 ms ».
 *
 * ── Le tic est-il un coût ? ──────────────────────────────────────────────
 * Un intervalle par minute, sur un seul composant, pour un texte de trente
 * caractères : c'est négligeable. Ce qui coûterait cher serait de re-rendre
 * tout le panier chaque minute — d'où un composant isolé, qui ne re-rend que
 * lui-même. Le tic s'arrête quand l'onglet est masqué (`visibilitychange`) :
 * une page en arrière-plan n'a aucune raison de réveiller le processeur.
 * ───────────────────────────────────────────────────────────────────────── */

export function DeadlineBanner({
  serverDeadline,
  slot,
  className,
}: {
  /** Échéance ISO du back-end — prioritaire. */
  serverDeadline?: string | null;
  /** Créneau choisi (objet `Slot` du moteur). */
  slot?: DeadlineSource["slot"];
  className?: string;
}) {
  /* `null` = pas encore calculé côté client. On ne rend rien au premier
   * passage : le serveur et le client pourraient sinon afficher deux minutes
   * différentes pendant l'hydratation. */
  const [deadline, setDeadline] = React.useState<ReturnType<typeof resolveDeadline> | null>(null);

  React.useEffect(() => {
    let timeout: number | null = null;
    let vivant = true;

    const calculer = () => {
      if (!vivant) return;
      const d = resolveDeadline({ serverDeadline, slot });
      setDeadline(d);
      /* Prochaine mise à jour : à la frontière de la minute suivante, plus
       * 50 ms de marge pour ne pas tomber juste avant et recompter. Une
       * échéance passée ou lointaine n'a pas besoin de tic. */
      if (d && d.open && d.sameWindow) {
        const maintenant = Date.now();
        const reste = d.at.getTime() - maintenant;
        const jusquaLaMinute = reste % 60_000;
        timeout = window.setTimeout(calculer, jusquaLaMinute > 0 ? jusquaLaMinute + 50 : 60_050);
      }
    };

    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        if (timeout) window.clearTimeout(timeout);
        calculer();
      } else if (timeout) {
        window.clearTimeout(timeout);
        timeout = null;
      }
    };

    calculer();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      vivant = false;
      if (timeout) window.clearTimeout(timeout);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [serverDeadline, slot]);

  if (!deadline) return null;

  /* ── Échéance passée ────────────────────────────────────────────────────
   * On ne montre pas « 0 h 00 » : on dit ce qui est vrai et ce qu'il reste à
   * faire. Le créneau sera retiré de la liste au prochain calcul du moteur. */
  if (!deadline.open) {
    return (
      <div
        className={cn(
          "flex flex-wrap items-center justify-between gap-2 rounded-md border border-ardoise-300 bg-lin-100 px-3 py-2.5 text-caption leading-snug text-ardoise-700",
          className,
        )}
        role="status"
      >
        <span>{deadline.sentence}</span>
        <Link href="#creneau" className="font-semibold text-bordeaux-700 underline underline-offset-2">
          Changer de créneau
        </Link>
      </div>
    );
  }

  /* ── Échéance proche : le compte à rebours ──────────────────────────────
   * Le chiffre est en chiffres tabulaires : sans cela, chaque passage de
   * « 3 h 12 » à « 3 h 11 » fait sauter la largeur du texte. */
  const urgent = deadline.remainingMs < 2 * 3_600_000;

  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-x-2 gap-y-1 rounded-md border px-3 py-2.5 text-caption leading-snug",
        urgent ? "border-laiton-500 bg-laiton-100 text-ardoise-900" : "border-lin-300 bg-lin-100 text-ardoise-700",
        className,
      )}
      role="status"
      /* `aria-live="off"` volontaire : un décompte qui s'annonce chaque minute
       * rendrait un lecteur d'écran inutilisable. La phrase complète est lue
       * une fois, à l'arrivée sur le panier. */
    >
      <span aria-hidden="true" className={cn("size-1.5 shrink-0 rounded-full", urgent ? "bg-bordeaux-700" : "bg-laiton-600")} />
      <span>
        Commandez dans{" "}
        <strong className="font-semibold tabular-nums">{deadline.label}</strong> pour garder le créneau du{" "}
        {deadline.at.toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short", timeZone: SITE_TIME_ZONE })} à{" "}
        <strong className="font-semibold tabular-nums">
          {heureEtMinute(deadline.at)[0]}h{heureEtMinute(deadline.at)[1]}
        </strong>
        .
      </span>
    </div>
  );
}
