"use client";

import * as React from "react";
import Link from "next/link";
import { env } from "@/core/config/env";
import { Button, Input } from "@/shared/ui";
import { IconPhone } from "@/shared/ui/icons";

/* Page 404 — utile, pas décorative : recherche, rayons et téléphone.
 *
 * Ce composant vivait dans `account-overview.tsx`, à côté de la vue d'ensemble
 * de l'ancien `/compte`. `/compte` ayant été décommissionné au profit de
 * `/account` (Décision #1), la vue d'ensemble est partie avec lui ; la page
 * 404, elle, sert encore — d'où ce fichier séparé. Un composant survit à la
 * page qui l'hébergeait, il ne doit pas mourir avec elle. */
/* Page 404 — utile, pas décorative : recherche, rayons et téléphone. */
export function NotFoundContent({
  suggestions,
}: {
  suggestions: { label: string; href: string; description?: string }[];
}) {
  const [query, setQuery] = React.useState("");
  return (
    <div className="mx-auto max-w-3xl px-5 py-20 text-center">
      <p className="overline text-laiton-700">Erreur 404</p>
      <h1 className="mt-3 font-serif text-h1 leading-tight text-ardoise-900">Cette page a quitté le comptoir</h1>
      <p className="measure mx-auto mt-4 text-lead leading-relaxed text-ardoise-600">
        Le lien est peut-être ancien. Voici les portes d'entrée les plus utiles — ou appelez-nous au {env.brand.phone}, du
        sur les horaires publiés du comptoir : vous nous joignez sans passer par un formulaire.
      </p>

      <form action="/boutique" className="mx-auto mt-8 flex max-w-md gap-2" role="search">
        {/* Un seul champ porte `name="q"`. La version précédente en postait deux
          * sur le même nom (un champ d'étiquette masqué + le champ visible) :
          * le premier gagnait à la soumission, et la recherche perdait la
          * saisie affichée à l'écran. L'étiquette est maintenant portée par le
          * champ visible, en `sr-only`. */}
        <label htmlFor="notfound-search" className="sr-only">
          Rechercher un produit
        </label>
        <Input
          id="notfound-search"
          name="q"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="côte de bœuf, merguez…"
          className="flex-1"
          aria-label="Rechercher un produit"
        />
        <Button type="submit" variant="primary">
          Chercher
        </Button>
      </form>

      <ul className="mx-auto mt-10 grid gap-x-6 gap-y-1 text-left sm:grid-cols-2">
        {suggestions.map((item) => (
          <li key={item.href}>
            <Link href={item.href} className="group flex items-center justify-between gap-3 border-t border-lin-200 py-4">
              <span>
                <span className="block text-small font-semibold text-ardoise-900 transition-colors group-hover:text-bordeaux-700">
                  {item.label}
                </span>
                {item.description && <span className="mt-0.5 block text-caption text-ardoise-500">{item.description}</span>}
              </span>
              <span aria-hidden="true" className="shrink-0 text-ardoise-300 transition-colors group-hover:text-bordeaux-700">
                →
              </span>
            </Link>
          </li>
        ))}
      </ul>

      <div className="mt-10 zone-block px-6 py-8 text-center">
        <p className="text-h3 text-ardoise-900">Besoin d'un conseil humain ?</p>
        <p className="mx-auto mt-2 max-w-[34rem] text-small leading-relaxed text-ardoise-600">
          Un boucher vous répond en direct, sans robot.
        </p>
        <a
          href={`tel:${env.brand.phone.replace(/\s/g, "")}`}
          className="press mt-5 inline-flex h-12 items-center gap-2 rounded-pill bg-ardoise-900 px-5 text-small font-semibold tabular-nums text-lin-50 transition-colors hover:bg-ardoise-800"
        >
          <IconPhone size={15} />
          {env.brand.phone}
        </a>
      </div>
    </div>
  );
}

