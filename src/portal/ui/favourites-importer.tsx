"use client";

/**
 * Reprise du carnet d'un visiteur (F-15, revu Décision #5).
 * ────────────────────────────────────────────────────────────────────────────
 * Ce composant lisait le `localStorage` pour proposer un import. Il ne le fait
 * plus : depuis que les favoris vivent au serveur, il n'y a plus rien à lire
 * dans le navigateur, et proposer un import laisserait croire le contraire.
 *
 * Ce qu'il fait maintenant, et qui est vrai : il **explique** que le carnet est
 * désormais suivi par la Maison, et que les pièces gardées avant cette évolution
 * peuvent être reprises depuis « Garder sur tous mes appareils » sur la fiche
 * produit.
 *
 * Il n'est pas supprimé pour autant : la page Favoris du portail n'a pas à
 * changer de structure dans une passe de refonte visuelle (Règle B, pas
 * d'élargissement de périmètre). Il deviendra un encart d'explication, plus un
 * formulaire — c'est un retrait, pas une reconstruction.
 */

import * as React from "react";

export function FavouritesImporter() {
  const [ready, setReady] = React.useState(false);
  React.useEffect(() => setReady(true), []);

  return (
    <div className="space-y-3">
      <p className="text-small leading-relaxed text-ardoise-700">
        {ready
          ? "Vos favoris sont suivis par la Maison : le cœur d'une fiche produit les enregistre dans votre compte, et vous les retrouvez sur n'importe quel appareil. Il n'y a plus rien à importer."
          : "Vos favoris sont suivis par la Maison et vous suivent d'un appareil à l'autre."}
      </p>
      <p className="text-small leading-relaxed text-ardoise-600">
        Rien n'est conservé dans le navigateur, et aucun e-mail n'est envoyé au sujet d'un favori.
      </p>
    </div>
  );
}
