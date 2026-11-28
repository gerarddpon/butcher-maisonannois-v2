"use client";

import * as React from "react";
import { Input } from "@/shared/ui/field";
import { IconScan } from "@/shared/ui/icons";

/**
 * Le champ « Numéro de commande » de la capture 17.
 *
 * Trois choses s'y jouent, et c'est la capture qui les dicte :
 *
 *   1. **Le repère de visée, dans le cadre, à droite** (§7 ①). La capture y
 *      place un petit carré à coins — le signe qu'on peut viser le QR du
 *      ticket. On le dessine au même endroit, à la même taille utile.
 *
 *   2. **Le bouton ne ment pas.** Il n'y a pas de caméra dans un navigateur de
 *      bureau, et un faux scanner qui dirait « caméra indisponible » serait un
 *      mensonge de plus. Il **place le curseur** dans le champ et nomme la
 *      forme attendue : « Saisir le numéro du ticket (CMD, quatre chiffres) ».
 *      Un repère qu'on peut atteindre au clavier et qui fait quelque chose de
 *      vrai vaut mieux qu'une décoration.
 *
 *   3. **L'exemple reste visible une fois la saisie commencée.** C'était le
 *      défaut d'origine : `placeholder` disparaît exactement quand on en a
 *      besoin. L'indication persistante sous le libellé porte le format ;
 *      le `placeholder` ne fait que répéter l'exemple de la capture.
 *
 * Le champ reste un vrai `input` de formulaire : même nom, même action, même
 * anti-énumération. Aucune validation ici ne dit si un numéro existe.
 */
export function TrackReferenceField() {
  const ref = React.useRef<HTMLInputElement>(null);

  return (
    <Input
      ref={ref}
      id="reference"
      name="reference"
      required
      placeholder="(ex : CMD-2483)"
      autoComplete="off"
      autoCapitalize="characters"
      spellCheck={false}
      className="uppercase placeholder:normal-case"
      suffixAction={{
        label: "Saisir le numéro du ticket : CMD suivi de quatre chiffres",
        onClick: () => ref.current?.focus(),
        icon: <IconScan size={18} />,
      }}
    />
  );
}
