"use client";

import * as React from "react";
import { cn } from "@/shared/lib/cn";
import { useUiStore } from "@/features/preferences/ui-store";
import { useHydrated } from "@/shared/lib/use-hydrated";

/**
 * BANDEAU D'ACCESSIBILITÉ — version « au calme ».
 *
 * Les deux réglages du cahier des charges (grand texte, contraste renforcé)
 * existaient déjà, mais sous forme de deux liens de 22 px de haut, en gris
 * sur ardoise, en haut à droite : traités comme des mentions légales. Ce sont
 * des commandes. Elles passent donc derrière un bouton étiqueté, avec une
 * cible de 44 px, et s'ouvrent sur un panneau qui dit ce qu'elles font.
 *
 * Le panneau reste sobre : un seul accent (bordeaux sur la pastille active),
 * pas d'icône décorative, et les réglages s'annoncent (`aria-pressed`).
 */
/* Les trois crans portent un NOM, pas seulement un pourcentage : « Confort »
 * dit ce qu'on gagne, « 125 % » ne dit rien à personne. */
const TEXT_STEPS = [
  { value: 100 as const, label: "Normal" },
  { value: 125 as const, label: "Confort" },
  { value: 150 as const, label: "Très grand" },
];

/** « Aa » : le glyphe universel du réglage de texte. Dessiné en TEXTE et non
 *  en tracé SVG, parce qu'un pictogramme de taille de police doit justement
 *  montrer deux tailles de la police du site — un dessin ne pourrait pas. */
function AaIcon() {
  return (
    <span aria-hidden="true" className="flex items-baseline font-semibold leading-none">
      <span className="text-[0.95rem] tracking-[-0.02em]">A</span>
      <span className="text-[0.72rem] tracking-[-0.02em]">a</span>
    </span>
  );
}

export function AccessibilityMenu({
  triggerClassName,
  compact = false,
}: {
  triggerClassName?: string;
  /** Dans une bande étroite : le pictogramme reste, le mot s'efface sous 480 px.
   *  La cible, elle, ne descend jamais sous 44 px tant qu'il y a un doigt. */
  compact?: boolean;
}) {
  const { textScale, setTextScale, highContrast, reducedMotion, toggleHighContrast, setReducedMotion } = useUiStore();
  /* ── LA PASTILLE NE COMPTE RIEN AVANT L'HYDRATATION ─────────────────────
   * `activeCount` additionne des préférences persistées (`ma-ui-v2`). Une
   * cliente qui a réglé le grand texte et le contraste verrait, au premier
   * rendu client, une pastille « 2 » là où le HTML servi n'en a aucune — et
   * le bouton changerait de largeur sous React, qui est justement en train
   * de reprendre le document.
   *
   * Le compteur est donc nul tant que le client n'a pas la main. Un compteur
   * qui part de zéro n'est pas un mensonge : il décrit l'état par défaut du
   * site, celui que le serveur vient d'écrire. Voir `use-hydrated.ts`. */
  const hydrated = useHydrated();
  const [open, setOpen] = React.useState(false);
  const rootRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (!open) return;
    const onPointer = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const activeCount = hydrated
    ? Number(textScale > 100) + Number(highContrast) + Number(reducedMotion)
    : 0;

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="true"
        /* ── Pas d'`aria-label` : un seul nom accessible, celui du contenu ──
         * Le bouton portait `aria-label="Lecture / Confort d'affichage"`
         * alors que son texte visible est « Aa Lecture ». axe-core le
         * signalait, à juste titre (WCAG 2.5.3, « label in name ») : quelqu'un
         * qui dicte « cliquer sur Lecture » ne trouve pas le bouton, puisque
         * le nom accessible ne commence pas par ce qu'il voit.
         *
         * La correction n'est pas de raccourcir le libellé visible — « Aa »
         * ET « Lecture » sont les deux repères utiles — mais de mettre le nom
         * complet DANS le contenu, en `sr-only` : le nom accessible devient
         * « Aa Lecture / Confort d'affichage », qui contient le texte visible
         * et dit la destination. Un seul mécanisme, pas deux qui se
         * contredisent. */
        onClick={() => setOpen((value) => !value)}
        className={cn(
          "inline-flex min-h-11 items-center gap-1.5 rounded px-2 transition-colors hover:bg-lin-100/70 hover:text-ardoise-900",
          /* Le déclencheur vit désormais dans le menu principal, sur fond
           * clair. Les couleurs sombres de l'ancienne barre noire sont donc
           * le défaut de CE composant, et les appelants (espace client)
           * peuvent toujours les surcharger. */
          "text-ardoise-800",
          triggerClassName,
        )}
      >
        {/* ── « Aa », plus l'œil ────────────────────────────────────────────
         * L'œil est un pictogramme de VISIBILITÉ (« voir / ne pas voir ») :
         * il annonce un masquage, pas un confort de lecture. Le glyphe « Aa »
         * est la convention typographique universelle du réglage de texte —
         * on le comprend sans légende, dans n'importe quelle langue, et il
         * n'emprunte rien au vocabulaire de la surveillance. */}
        <AaIcon />
        <span className={compact ? "hidden min-[480px]:inline" : "hidden sm:inline"}>Lecture</span>
        <span className={compact ? "sr-only min-[480px]:hidden" : "sr-only sm:hidden"}>Lecture</span>
        {/* Le nom accessible complet, lu par les lecteurs d'écran et utilisé
         * par la dictée vocale. Le « / » est une pause de lecture, pas une
         * barre de séparation : il se prononce « barre oblique » sur certains
         * lecteurs, d'où la virgule préférée ici. */}
        <span className="sr-only">, confort d&apos;affichage</span>
        {activeCount > 0 && (
          <span className="ml-0.5 flex size-5 items-center justify-center rounded-full bg-laiton-500 text-caption font-bold tabular-nums text-ardoise-900">
            {activeCount}
          </span>
        )}
      </button>

      {open && (
        /* `pointer-events-auto` explicite : posé sous un en-tête collant, le
         * panneau laissait passer les clics dans les zones que son ombre
         * couvrait — sur un écran de 1280 px, deux des trois réglages étaient
         * inactifs. */
        <div
          role="group"
          aria-label="Réglages de lecture"
          data-confort-panel
          className="pointer-events-auto absolute right-0 top-[calc(100%+0.5rem)] z-[70] w-[19rem] rounded-lg border border-lin-200 bg-white p-2 shadow-[var(--shadow-float)] rise-in"
        >
          <p className="px-2 pb-2 pt-1 text-small font-semibold tracking-[0.02em] text-ardoise-400">
            Réglages d'affichage
          </p>
          {/* Trois crans nommés plutôt qu'une bascule muette : la cliente voit
            * ce qu'elle choisit, et peut revenir en arrière sans se demander
            * quel était le réglage d'origine. */}
          <fieldset className="rounded-xs px-2 py-2">
            <legend className="text-small font-medium leading-snug text-ardoise-900">Taille du texte</legend>
            <p className="mt-0.5 text-caption leading-snug text-ardoise-500">
              Tout le site s'agrandit, sans changer de place.
            </p>
            <div className="mt-2 grid grid-cols-3 gap-1.5">
              {TEXT_STEPS.map((step) => (
                <button
                  key={step.value}
                  type="button"
                  aria-pressed={textScale === step.value}
                  onClick={() => setTextScale(step.value)}
                  className={cn(
                    "flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-xs border text-ardoise-900 transition-colors",
                    textScale === step.value
                      ? "border-ardoise-900 bg-ardoise-900 text-lin-50"
                      : "border-lin-400 bg-white hover:border-ardoise-400 hover:bg-lin-100",
                  )}
                >
                  <span className="font-semibold tabular-nums">{step.value} %</span>
                  <span className={cn("text-caption", textScale === step.value ? "text-lin-200" : "text-ardoise-500")}>
                    {step.label}
                  </span>
                </button>
              ))}
            </div>
          </fieldset>
          <ToggleRow
            label="Contraste renforcé"
            hint="Textes secondaires assombris, bordures marquées."
            pressed={highContrast}
            onClick={toggleHighContrast}
          />
          <ToggleRow
            label="Réduire les animations"
            hint="Les mouvements et transitions sont coupés."
            pressed={reducedMotion}
            onClick={() => setReducedMotion(!reducedMotion)}
          />
          <p className="mt-1 border-t border-lin-200 px-2 pb-1 pt-2.5 text-caption leading-relaxed text-ardoise-500">
            Ces réglages restent enregistrés sur cet appareil, et s'appliquent à toutes les pages.
          </p>
        </div>
      )}
    </div>
  );
}

function ToggleRow({
  label,
  hint,
  pressed,
  onClick,
}: {
  label: string;
  hint: string;
  pressed: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className="flex min-h-12 w-full items-start gap-2.5 rounded-xs px-2 py-2 text-left transition-colors hover:bg-lin-100"
    >
      <span
        aria-hidden="true"
        className={cn(
          "mt-0.5 flex h-5 w-9 shrink-0 items-center rounded-full border p-0.5 transition-colors",
          pressed ? "border-bordeaux-700 bg-bordeaux-700" : "border-ardoise-400 bg-white",
        )}
      >
        <span
          className={cn(
            "block size-3.5 rounded-full shadow-[0_1px_2px_rgba(18,19,22,0.25)] transition-transform",
            pressed ? "translate-x-4 bg-white" : "translate-x-0 bg-ardoise-400",
          )}
        />
      </span>
      <span className="min-w-0">
        <span className="block text-small font-medium leading-snug text-ardoise-900">{label}</span>
        <span className="mt-0.5 block text-caption leading-snug text-ardoise-500">{hint}</span>
      </span>
    </button>
  );
}

