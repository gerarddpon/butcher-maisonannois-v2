"use client";

import * as React from "react";
import type { Store } from "@/core/domain/fulfilment";
import { cn } from "@/shared/lib/cn";
import { Button, StatusDot } from "@/shared/ui";
import { IconPhone } from "@/shared/ui/icons";

/* Fiches boutiques — trois colonnes, une par comptoir.
 *  Refonte : plus de cartes dans des cartes ; chaque boutique est une fiche
 *  posée sur le lin, avec un tableau d'horaires aéré dont le jour courant est
 *  mis en avant, les services en pastilles et un appel à l'action unique. */
export function StoresPage({ stores }: { stores: Store[] }) {
  const today = new Date().getDay();
  return (
    <div className="shell-wide py-10 lg:py-14">
      <header className="max-w-2xl">
        <p className="overline text-bordeaux-700">Val-d'Oise</p>
        <h1 className="mt-2 font-serif text-h1 leading-tight text-ardoise-900">Nos boutiques</h1>
        <p className="measure mt-3 text-lead leading-relaxed text-ardoise-600">
          Trois comptoirs, un seul atelier. Le Click &amp; Collect est disponible dans les trois boutiques, aux horaires
          d'ouverture.
        </p>
      </header>

      {/* `minmax(0,1fr)` et non `1fr` : une cellule de grille refuse par défaut
        * de rétrécir sous son contenu (`min-width: auto`). À 320 px en confort
        * 150 %, la cellule mesurait 349 px dans un conteneur de 260 et ne
        * descendait pas — la page débordait de 59 px. La même cause que la
        * rangée des produits d'exception ; le même remède. */}
      <ul className="mt-10 grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-3">
        {stores.map((store) => (
          <li
            key={store.id}
            id={store.slug}
            className="flex h-full scroll-mt-28 flex-col zone-block p-5 sm:p-6"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-h3 leading-tight text-ardoise-900">{store.name}</h2>
                <p className="mt-1.5 text-caption leading-relaxed text-ardoise-500">
                  {store.address.line1}
                  <br />
                  {store.address.postalCode} {store.address.city}
                </p>
              </div>
              {/* Une phrase actionnable remplace le point + « Fermé » :
                * « Fermé · ouvre mardi à 8h » permet de décider maintenant. */}
              <StatusDot tone={store.openNow ? "success" : "outline"} className="shrink-0">
                {store.statusLabel ?? (store.openNow ? "Ouvert" : "Fermé")}
              </StatusDot>
            </div>

            <p className="mt-3 text-caption leading-relaxed text-ardoise-600">{store.pickupInstructions}</p>

            {/* `table-fixed` : sans lui, le navigateur dimensionne les colonnes
              * d'après leur contenu minimal, et un tableau ne se replie pas
              * comme un paragraphe. Mesuré à 320 px en confort 150 % : la
              * colonne des jours occupait 168 px des 289 disponibles, et la
              * carte débordait de 29 px. Avec `table-fixed` et `w-full`, les
              * deux colonnes se partagent la largeur et le texte se replie.
              * À 100 %, le tableau garde exactement la même apparence. */}
            <table className="mt-5 w-full table-fixed text-caption">
              <caption className="sr-only">Horaires d'ouverture — {store.name}</caption>
              <tbody>
                {store.hours.map((slot) => {
                  const isToday = slot.weekday === today;
                  return (
                    <tr key={slot.weekday} className={cn(isToday && "text-ardoise-900")}>
                      <th
                        scope="row"
                        className={cn(
                          /* Une cellule d'en-tête de ligne refuse par défaut de
                           * rétrécir (`min-width: auto`) : à 320 px en confort
                           * 150 %, la colonne des jours gardait 168 px et le
                           * tableau poussait la carte de 29 px hors de l'écran.
                           * `break-words` laisse « Mercredi » se replier plutôt
                           * que de pousser. */
                          "min-w-0 break-words py-1 text-left font-normal capitalize",
                          isToday ? "font-semibold text-ardoise-900" : "text-ardoise-500",
                        )}
                      >
                        {slot.label}
                        {isToday && <span className="ml-1.5 text-small tracking-[0.1em] text-bordeaux-700">aujourd'hui</span>}
                      </th>
                      <td className={cn("py-1 text-right tabular-nums", isToday ? "font-semibold text-ardoise-900" : "text-ardoise-600")}>
                        {slot.open === "Fermé" ? (
                          <span className="text-ardoise-400">Fermé</span>
                        ) : (
                          <>
                            {slot.open.replace(":", "h")} – {slot.close.replace(":", "h")}
                            {slot.breakFrom ? (
                              <span className="block text-ardoise-400">
                                coupure {slot.breakFrom.replace(":", "h")} – {slot.breakTo?.replace(":", "h")}
                              </span>
                            ) : null}
                          </>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {/* ── LE MOT INSÉCABLE, ET LE CORRECTIF INCOMPLET ──────────────
              * Le correctif précédent posait `min-w-0` sur les DEUX camps
              * pour éviter un débordement à 320 px. Il réglait le symptôme et
              * en créait un autre : `min-w-0` autorise une boîte à rétrécir
              * sous son contenu, mais « Stationnement » est UN seul mot — il
              * ne peut pas se replier. Mesuré sur `/boutiques` à 1 280 px :
              * la boîte du terme tombait à 58 px pour un mot qui en demande
              * 85, et le texte débordait de sa boîte pour s'écraser sur la
              * valeur : « StationnementParking gratuit de la place… ».
              *
              * La bonne répartition n'est pas symétrique, parce que les deux
              * contenus ne sont pas de même nature :
              *   · le TERME est une étiquette courte et insécable → il garde
              *     sa largeur (`shrink-0`) ;
              *   · la VALEUR est une phrase qui se replie → elle absorbe la
              *     contrainte (`min-w-0`).
              * Et si la colonne devient vraiment trop étroite pour les deux,
              * c'est la RANGÉE qui passe à la ligne (`flex-wrap`), pas le mot
              * qui se coupe en deux.
              *
              * Un `min-w-0` symétrique traite deux contenus différents comme
              * s'ils étaient identiques. C'est là qu'était l'erreur. */}
            <dl className="mt-4 space-y-1 border-t border-lin-200 pt-3 text-caption">
              <div className="flex flex-wrap justify-between gap-x-3 gap-y-0.5">
                <dt className="shrink-0 text-ardoise-500">Stationnement</dt>
                <dd className="min-w-0 text-right text-ardoise-700">{store.parking}</dd>
              </div>
            </dl>

            <p className="mt-3 flex flex-wrap gap-1.5">
              {store.services.map((service) => (
                <span
                  key={service}
                  className="rounded-pill bg-white/70 px-2.5 py-1 text-small font-medium tracking-[0.02em] text-ardoise-600"
                >
                  {service}
                </span>
              ))}
            </p>

            <div className="mt-auto flex flex-col gap-2 pt-5">
              <a
                href={`tel:${store.phone.replace(/\s/g, "")}`}
                className="press inline-flex h-11 items-center justify-center gap-2 rounded-pill bg-ardoise-900 px-4 text-small font-semibold tabular-nums text-lin-50 transition-colors hover:bg-ardoise-800"
              >
                <IconPhone size={15} />
                {store.phone}
              </a>
              <Button
                variant="secondary"
                size="sm"
                fullWidth
                onClick={() =>
                  window.open(
                    `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                      `${store.address.line1} ${store.address.postalCode} ${store.address.city}`,
                    )}`,
                    "_blank",
                    "noreferrer",
                  )
                }
              >
                Itinéraire
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
