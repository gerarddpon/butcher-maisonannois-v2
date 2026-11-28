"use client";

import * as React from "react";
import Link from "next/link";
import type { FaqEntry, PageContent } from "@/services/content-service";
import { cn } from "@/shared/lib/cn";
import { env } from "@/core/config/env";
import { AccordionTrigger } from "@/shared/ui";
import { IconPhone, IconSearch } from "@/shared/ui/icons";
import { anchorId } from "@/core/http/anchor-id";

/* FAQ interactive : reçoit ses entrées pré-rendues depuis le composant serveur
 * (supprime le double appel client et la course d'ancre au chargement). */
export function FaqPage({
  page,
  hoursLabel,
  entries,
}: {
  page: PageContent;
  hoursLabel: string;
  entries: FaqEntry[];
}) {
  const [query, setQuery] = React.useState("");

  const categories = [...new Set(entries.map((entry) => entry.category))];
  const normalized = query.trim().toLowerCase();
  const visible = entries.filter(
    (entry) => !normalized || `${entry.question} ${entry.answer}`.toLowerCase().includes(normalized),
  );

  return (
    <div className="shell-wide py-10 lg:py-14">
      <header className="max-w-2xl">
        <p className="overline text-bordeaux-700">{page.overline}</p>
        <h1 className="mt-2 font-serif text-h1 leading-tight text-ardoise-900">{page.title}</h1>
        <p className="measure mt-3 text-lead leading-relaxed text-ardoise-600">{page.intro}</p>
      </header>

      <div className="mt-8 flex flex-wrap items-end justify-between gap-4 border-b border-lin-200 pb-6">
        <div className="w-full max-w-sm">
          <label htmlFor="faq-search" className="sr-only">
            Filtrer les questions
          </label>
          <div className="relative">
            <input
              id="faq-search"
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Arrhes, pesée, créneau…"
              className="h-12 w-full rounded-pill border border-lin-400 bg-white pl-11 pr-4 text-body text-ardoise-900 placeholder:text-ardoise-400 focus-visible:border-ardoise-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700"
            />
            <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ardoise-400">
              <IconSearch size={17} />
            </span>
          </div>
        </div>
        <p aria-live="polite" className="text-caption tabular-nums text-ardoise-500">
          {visible.length} question{visible.length > 1 ? "s" : ""} sur {entries.length}
        </p>
      </div>

      {visible.length === 0 && (
        <div className="mt-12 zone-block px-6 py-10 text-center">
          <p className="text-h3 text-ardoise-900">Aucune réponse ne correspond</p>
          <p className="measure-tight mx-auto mt-2 text-small leading-relaxed text-ardoise-600">
            Appelez-nous au {env.brand.phone} ({hoursLabel.toLowerCase()}) : nous répondons en direct.
          </p>
        </div>
      )}

      <div className="mt-10 grid gap-10 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-16">
        <nav aria-label="Sommaire des questions" className="hidden lg:sticky lg:top-28 lg:block lg:self-start">
          <p className="text-small font-semibold tracking-[0.02em] text-ardoise-500">Sur cette page</p>
          <ul className="mt-3.5 space-y-0.5">
            {categories.map((category) => {
              const nombre = visible.filter((entry) => entry.category === category).length;
              if (nombre === 0) return null;
              return (
                <li key={category}>
                  <a
                    href={`#faq-${anchorId(category)}`}
                    className="group flex min-h-9 items-center gap-2.5 py-1.5 text-small text-ardoise-600 transition-colors hover:text-ardoise-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700"
                  >
                    <span
                      aria-hidden="true"
                      className="h-px w-4 shrink-0 rounded-full bg-lin-400 transition-all duration-200 group-hover:w-6 group-hover:bg-bordeaux-700"
                    />
                    <span className="underline decoration-lin-400 decoration-1 underline-offset-4 transition-colors group-hover:decoration-bordeaux-700">
                      {category}
                    </span>
                    <span className="ml-auto tabular-nums text-caption text-ardoise-400">{nombre}</span>
                  </a>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="max-w-[46rem]">
          {categories.map((category, index) => {
            const group = visible.filter((entry) => entry.category === category);
            if (group.length === 0) return null;
            return (
              <section
                key={category}
                id={`faq-${anchorId(category)}`}
                aria-labelledby={`faq-${anchorId(category)}-titre`}
                className={cn("scroll-mt-32", index > 0 && "mt-8")}
              >
                <h2
                  id={`faq-${anchorId(category)}-titre`}
                  className="text-small font-semibold tracking-[0.02em] text-ardoise-500"
                >
                  {category}
                </h2>
                <ul className="mt-2.5">
                  {group.map((entry: FaqEntry) => (
                    <li key={entry.id} className="border-t border-lin-200 last:border-b">
                      <details className="group">
                        <AccordionTrigger className="min-h-14 py-4 text-body font-medium leading-snug text-ardoise-900 hover:text-bordeaux-700">
                          {entry.question}
                        </AccordionTrigger>
                        <p className="measure pb-5 text-small leading-relaxed text-ardoise-600">{entry.answer}</p>
                      </details>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      </div>

      <div className="mt-14 flex flex-wrap items-center justify-between gap-5 zone-block px-6 py-7">
        <div>
          <p className="text-h3 leading-tight text-ardoise-900">Vous ne trouvez pas votre réponse ?</p>
          <p className="measure-tight mt-1.5 text-small leading-relaxed text-ardoise-600">
            Un boucher vous répond au téléphone : {hoursLabel.toLowerCase()}.
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <a
            href={`tel:${env.brand.phone.replace(/\s/g, "")}`}
            className="press inline-flex h-12 items-center gap-2 rounded-pill bg-ardoise-900 px-5 text-small font-semibold tabular-nums text-lin-50 transition-colors hover:bg-ardoise-800"
          >
            <IconPhone size={15} />
            {env.brand.phone}
          </a>
          <Link
            href="/boutiques"
            className="press inline-flex h-12 items-center rounded-pill border border-lin-400 bg-white px-5 text-small font-medium text-ardoise-800 transition-colors hover:border-ardoise-900"
          >
            Voir les boutiques
          </Link>
        </div>
      </div>
    </div>
  );
}
