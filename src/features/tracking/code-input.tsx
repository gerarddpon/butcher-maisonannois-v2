"use client";

import * as React from "react";

/* ══ SIX CASES, UN SEUL CHAMP ══════════════════════════════════════════════
 * La capture 17.3 dessine le code comme **six cases séparées**, la première
 * cerclée quand elle a le focus. C'est une forme, pas six formulaires : le
 * code reste UNE valeur, envoyée UNE fois sous le nom `code`.
 *
 * ── Pourquoi un seul `input` et cinq cases décoratives ────────────────────
 * Six `input` côte à côte obligent à gérer soi-même le déplacement du focus,
 * le retour arrière, le collage partiel, l'autofill système et — surtout — le
 * lecteur d'écran, qui lit six champs d'un chiffre chacun au lieu d'un code.
 * Un navigateur sait déjà tout cela pour un champ unique. On garde donc un
 * champ réel, au-dessus des cases, transparent, qui reçoit la frappe ; les
 * cases n'affichent que l'état. `autoComplete="one-time-code"` continue de
 * fonctionner, et coller un code de six chiffres aussi.
 *
 * ── Ce que le dessin doit au passage ──────────────────────────────────────
 *   · la case active porte l'anneau de focus (bordeaux), comme la capture ;
 *   · `inputMode="numeric"` fait sortir le pavé numérique sur téléphone ;
 *   · un chiffre par case, avec un tiret cadratin quand c'est vide — c'est ce
 *     que montre la capture, pas un « 0 » qui laisserait croire à une saisie ;
 *   · en erreur, l'anneau passe au rouge sur TOUTES les cases, parce qu'un
 *     code faux n'a pas de case fautive.
 * ───────────────────────────────────────────────────────────────────────── */

export function CodeInput({
  name = "code",
  invalid = false,
  autoFocus = false,
}: {
  name?: string;
  invalid?: boolean;
  autoFocus?: boolean;
}) {
  const [value, setValue] = React.useState("");
  const inputRef = React.useRef<HTMLInputElement>(null);
  const active = Math.min(value.length, 5);

  return (
    <div
      className="relative"
      onClick={() => inputRef.current?.focus()}
      data-code-input={value.length > 0 ? value.length : 0}
    >
      {/* Le champ réel. Il couvre exactement les six cases : on tape dessus
        * sans le voir, et le clic n'importe où dans le bloc met le focus. La
        * couleur du texte est transparente MAIS `caretColor` reste visible :
        * le curseur clignote dans la case active, comme sur la capture. */}
      <input
        ref={inputRef}
        id={name}
        name={name}
        type="text"
        inputMode="numeric"
        pattern="[0-9]{6}"
        maxLength={6}
        required
        autoComplete="one-time-code"
        autoFocus={autoFocus}
        aria-label="Code à six chiffres"
        aria-invalid={invalid || undefined}
        value={value}
        onChange={(event) => setValue(event.target.value.replace(/\D/g, "").slice(0, 6))}
        className="absolute inset-0 z-10 w-full cursor-text bg-transparent text-transparent caret-transparent focus:outline-none"
      />

      <div className="flex gap-2.5" aria-hidden="true">
        {Array.from({ length: 6 }, (_, index) => {
          const char = value[index] ?? "";
          const isActive = index === active && value.length < 6;
          const ring = invalid
            ? "border-danger-600 ring-2 ring-danger-600/30"
            : isActive
              ? "border-bordeaux-700 ring-2 ring-bordeaux-700/35"
              : "border-lin-400";
          return (
            <span
              key={index}
              className={`flex h-14 w-12 items-center justify-center rounded-md border bg-white text-[1.375rem] font-semibold tabular-nums text-ardoise-900 transition-shadow ${ring}`}
            >
              {char || <span className="font-normal text-ardoise-300">—</span>}
            </span>
          );
        })}
      </div>
    </div>
  );
}
