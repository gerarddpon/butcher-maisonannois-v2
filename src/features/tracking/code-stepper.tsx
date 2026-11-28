import { IconCheck } from "@/shared/ui/icons";

/* ══ LE PLAN EN TROIS TEMPS, DESSINÉ ═══════════════════════════════════════
 * La capture 17.3 ne liste pas les étapes : elle les **dessine** — un disque
 * plein avec une coche pour l'étape faite, un disque cerclé numéroté pour
 * l'étape en cours, un disque pâle pour celle qui vient, reliés par un trait.
 *
 * ── Ce qui n'est pas copié ────────────────────────────────────────────────
 * Le trait de la capture est un simple filet horizontal entre les disques.
 * On le garde, mais il **se colore selon l'avancement** : un trait uniforme
 * ne dit rien, alors qu'un trait déjà franchi jusqu'à l'étape courante se lit
 * sans lire les libellés. C'est le seul écart de dessin, et il va dans le sens
 * de la capture (dire où l'on en est), pas contre elle.
 *
 * ── L'accessibilité sans changer le rendu ─────────────────────────────────
 * La liste est un `ol` : l'ordre est dans le document, pas seulement à
 * l'écran. L'étape courante porte `aria-current="step"`. Les numéros des
 * disques sont décoratifs (`aria-hidden`) parce que le libellé suit en clair —
 * un lecteur d'écran annoncerait sinon « 2 » puis « 2. Vous le saisissez ».
 * ───────────────────────────────────────────────────────────────────────── */

export function CodeStepper({ current }: { current: 1 | 2 | 3 }) {
  const etapes = ["Code envoyé", "Vous le saisissez", "Votre commande s'ouvre"];

  return (
    <ol className="flex items-start gap-0">
      {etapes.map((libelle, index) => {
        const n = (index + 1) as 1 | 2 | 3;
        const done = n < current;
        const active = n === current;
        return (
          <li key={libelle} className="flex min-w-0 flex-1 flex-col items-start">
            <div className="flex w-full items-center">
              <span
                aria-hidden="true"
                className={[
                  "grid h-8 w-8 shrink-0 place-items-center rounded-full border text-small font-semibold",
                  done ? "border-bordeaux-800 bg-bordeaux-800 text-lin-50" : "",
                  active ? "border-bordeaux-800 bg-white text-bordeaux-800" : "",
                  !done && !active ? "border-lin-300 bg-white text-ardoise-400" : "",
                ].join(" ")}
              >
                {done ? <IconCheck size={16} /> : n}
              </span>
              {index < etapes.length - 1 && (
                <span
                  aria-hidden="true"
                  className={`mx-2 h-px flex-1 ${n < current ? "bg-bordeaux-800" : "bg-lin-300"}`}
                />
              )}
            </div>
            <span
              className={`mt-2 pr-2 text-caption leading-snug ${
                active ? "font-semibold text-ardoise-900" : done ? "text-ardoise-700" : "text-ardoise-500"
              }`}
              aria-current={active ? "step" : undefined}
            >
              {n}. {libelle}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
