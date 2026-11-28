"use client";

import * as React from "react";
import { cn } from "@/shared/lib/cn";
import { Input } from "@/shared/ui/field";

/* ─────────────────────────────────────────────────────────────────────────
 * CHAMP DE MOT DE PASSE — voir ce qu'on tape, savoir ce qu'on exige
 *
 * Deux constats des rapports externes, réunis dans un seul composant parce
 * qu'ils portent sur le même champ :
 *
 *   · **AUT-02 — l'affichage.** Aucun contrôle de révélation n'existait. Sur
 *     un téléphone, taper une phrase de vingt caractères sans la voir est la
 *     première cause d'échec de connexion, et chaque échec coûte une
 *     réinitialisation — donc un e-mail, un code, une attente ;
 *   · **AUT-03 — les règles.** Les contraintes n'apparaissaient qu'APRÈS la
 *     soumission, dans un message d'erreur. On ne découvre pas les règles
 *     d'un formulaire en échouant : on les lit avant d'écrire.
 *
 * Le composant est **client**, alors que le formulaire qui l'entoure reste un
 * formulaire serveur : le bouton et le compteur n'ajoutent aucune dépendance
 * au chemin d'envoi, qui continue de fonctionner sans JavaScript. C'est
 * délibéré — le portail promet le fonctionnement sans JS (cf. `forms.ts`).
 *
 * Les règles affichées sont **celles que le serveur applique**, pas une
 * invention d'interface : `MIN_LENGTH` est importé de `auth/password`, seule
 * source de vérité. Une règle affichée qui ne correspondrait pas au contrôle
 * serveur serait pire que pas de règle du tout.
 * ───────────────────────────────────────────────────────────────────────── */

/** La jauge ne prétend pas mesurer l'entropie : elle compte trois signaux
 *  lisibles par un client (longueur, variété, mots de passe trop communs),
 *  et son verdict est toujours doublé d'un texte — jamais d'une couleur seule. */
type Strength = { score: 0 | 1 | 2 | 3; label: string };

const COMMON = /^(motdepasse|password|azerty|qwerty|123456|maison|bonjour|soleil|amour)/i;

function strengthOf(value: string, min: number): Strength {
  if (!value) return { score: 0, label: "" };
  const variety = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((re) => re.test(value)).length;
  if (value.length < min) return { score: 1, label: "Trop court" };
  if (COMMON.test(value) || variety <= 1) return { score: 1, label: "Trop devinable" };
  if (value.length >= min + 6 && variety >= 3) return { score: 3, label: "Solide" };
  return { score: 2, label: "Correct" };
}

export function PasswordField({
  id,
  name,
  label,
  hint,
  autoComplete,
  required = true,
  minLength,
  showRules = false,
  defaultValue,
}: {
  id: string;
  name: string;
  label: string;
  hint?: React.ReactNode;
  autoComplete: string;
  required?: boolean;
  /** Longueur minimale appliquée par le serveur. */
  minLength?: number;
  /** Afficher les règles et la jauge (inscription), ou seulement l'œil (connexion). */
  showRules?: boolean;
  defaultValue?: string;
}) {
  const [visible, setVisible] = React.useState(false);
  const [value, setValue] = React.useState(defaultValue ?? "");
  const strength = React.useMemo(() => strengthOf(value, minLength ?? 0), [value, minLength]);

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-small font-semibold text-ardoise-800">
        {label}
        {required ? (
          <>
            <span className="ml-1 text-bordeaux-700" aria-hidden="true">
              *
            </span>
            <span className="sr-only"> (obligatoire)</span>
          </>
        ) : null}
      </label>

      {/* ══ LA BOÎTE DE L'ŒIL DOIT FAIRE LA LARGEUR DU CHAMP ═══════════════
       * Mesuré avant correction : le champ « Mot de passe » mesurait 298 px
       * de large quand l'e-mail en faisait 506, et l'œil se posait à
       * **253 px à droite** de son propre champ — hors du cadre, dans le
       * vide de la carte. Le champ rétrécissait de 118 px et le bouton
       * n'était plus un suffixe : il flottait.
       *
       * La cause n'était pas le padding (48 px étaient bien réservés) mais
       * l'enveloppe : `flex` dimensionne ses enfants à leur contenu, et
       * `w-full` sur l'input se résout alors contre une largeur... indéfinie.
       * La boîte est donc simplement `relative` : l'input prend la largeur
       * disponible, et l'œil se cale sur `right-0.5` DANS cette largeur.
       */}
      <div className="relative">
        <Input
          id={id}
          name={name}
          type={visible ? "text" : "password"}
          autoComplete={autoComplete}
          required={required}
          defaultValue={defaultValue}
          /* Les règles sont décrites par `aria-describedby` : un lecteur
           * d'écran les annonce à l'arrivée dans le champ, sans attendre une
           * erreur. L'alerte de robustesse est une région polie : elle ne
           * coupe pas la frappe. */
          aria-describedby={showRules ? `${id}-regles` : hint ? `${id}-aide` : undefined}
          onChange={showRules ? (e) => setValue(e.target.value) : undefined}
          className="pr-12"
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-pressed={visible}
          aria-controls={id}
          /* 44 × 44 : c'est une cible au doigt, au même titre que le champ. */
          className="absolute right-1 top-1/2 flex size-11 -translate-y-1/2 items-center justify-center rounded-full text-ardoise-500 transition-colors hover:bg-lin-100 hover:text-ardoise-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700"
        >
          <span className="sr-only">{visible ? "Masquer le mot de passe" : "Afficher le mot de passe"}</span>
          {visible ? (
            <svg width="19" height="19" viewBox="0 0 20 20" stroke="currentColor" strokeWidth="1.5" fill="none" aria-hidden="true">
              <path d="M2.5 10s2.8-4.5 7.5-4.5S17.5 10 17.5 10s-2.8 4.5-7.5 4.5S2.5 10 2.5 10Z" />
              <circle cx="10" cy="10" r="2.2" />
              <path d="m3.5 3.5 13 13" />
            </svg>
          ) : (
            <svg width="19" height="19" viewBox="0 0 20 20" stroke="currentColor" strokeWidth="1.5" fill="none" aria-hidden="true">
              <path d="M2.5 10s2.8-4.5 7.5-4.5S17.5 10 17.5 10s-2.8 4.5-7.5 4.5S2.5 10 2.5 10Z" />
              <circle cx="10" cy="10" r="2.2" />
            </svg>
          )}
        </button>
      </div>

      {hint && !showRules ? (
        <p id={`${id}-aide`} className="text-caption leading-snug text-ardoise-500">
          {hint}
        </p>
      ) : null}

      {showRules ? (
        <div id={`${id}-regles`} className="space-y-1.5">
          <p className="text-caption leading-snug text-ardoise-500">
            {minLength && minLength > 0 ? `${minLength} caractères minimum. ` : ""}Une phrase de plusieurs mots est plus
            sûre qu'un mot compliqué, et plus facile à retenir.
          </p>
          {/* La jauge est décorative ; tout ce qu'elle dit est écrit à côté.
            * Trois segments atteignables — un quatrième vide laisserait croire
            * qu'on peut toujours faire mieux, y compris quand c'est déjà bien. */}
          {value.length > 0 ? (
            <p className="flex items-center gap-2 text-caption" aria-live="polite">
              <span aria-hidden="true" className="flex items-center gap-1">
                {[0, 1, 2].map((i) => (
                  <span
                    key={i}
                    className={cn(
                      "h-1 w-7 rounded-full transition-colors",
                      i < strength.score
                        ? strength.score >= 3
                          ? "bg-sauge-600"
                          : strength.score === 2
                            ? "bg-laiton-500"
                            : "bg-bordeaux-700/70"
                        : "bg-lin-300",
                    )}
                  />
                ))}
              </span>
              <span className="font-medium text-ardoise-700">{strength.label}</span>
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
