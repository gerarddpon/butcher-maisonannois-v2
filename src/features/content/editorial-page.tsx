"use client";

import * as React from "react";
import Link from "next/link";
import type { PageContent } from "@/services/content-service";
import { cn } from "@/shared/lib/cn";
import { env } from "@/core/config/env";
import { IconPhone } from "@/shared/ui/icons";

/* Gabarit des pages éditoriales et légales : sommaire latéral collant,
 * contenu mesuré à 68 caractères, date de mise à jour visible.
 *  Refonte : en-tête compact sur une seule bande, sommaire en filet discret
 *  avec repère laiton, sections séparées par un filet fin plutôt que par
 *  des titres empilés — la lecture respire sans devenir un document Word. */
export function EditorialPage({ page }: { page: PageContent }) {
  const [active, setActive] = React.useState(page.sections[0]?.id ?? "");
  const refs = React.useRef<Record<string, HTMLElement | null>>({});

  React.useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((entry) => entry.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (visible?.target.id) setActive(visible.target.id);
      },
      { rootMargin: "-140px 0px -60% 0px" },
    );
    Object.values(refs.current).forEach((node) => node && observer.observe(node));
    return () => observer.disconnect();
  }, [page.slug]);

  return (
    <div className="shell-wide py-10 lg:py-14">
      <header className="max-w-[46rem] border-b border-lin-200 pb-6">
        <p className="overline text-bordeaux-700">{page.overline}</p>
        <h1 className="mt-2 font-serif text-h1 leading-tight text-ardoise-900">{page.title}</h1>
        <p className="measure mt-3 text-lead leading-relaxed text-ardoise-600">{page.intro}</p>
        <p className="mt-4 text-caption tabular-nums text-ardoise-400">
          Mise à jour le{" "}
          {new Date(page.updatedAt).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })}
        </p>
      </header>

      <div className="mt-10 grid gap-10 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-16">
        {/* Sommaire */}
        <nav aria-label="Sommaire" className="lg:sticky lg:top-28 lg:self-start">
          <p className="text-small font-semibold tracking-[0.02em] text-ardoise-400">Sommaire</p>
          <ol className="mt-3.5 space-y-0.5">
            {page.sections.map((section) => (
              <li key={section.id}>
                <a
                  href={`#${section.id}`}
                  aria-current={active === section.id ? "true" : undefined}
                  className={cn(
                    "group flex items-center gap-2.5 rounded-xs py-1.5 pl-1 pr-2 text-small transition-colors",
                    active === section.id ? "font-semibold text-ardoise-900" : "text-ardoise-500 hover:text-ardoise-900",
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      "h-px w-4 shrink-0 rounded-full transition-all duration-200",
                      active === section.id ? "w-6 bg-bordeaux-700" : "bg-lin-300 group-hover:bg-ardoise-400",
                    )}
                  />
                  {section.title}
                </a>
              </li>
            ))}
          </ol>

          <div className="mt-8 zone-block p-4">
            <p className="text-small font-semibold text-ardoise-900">Une question ?</p>
            <p className="mt-1 text-caption leading-relaxed text-ardoise-600">
              Un boucher répond sur les horaires publiés du comptoir.
            </p>
            <a
              href={`tel:${env.brand.phone.replace(/\s/g, "")}`}
              className="mt-2.5 inline-flex min-h-11 items-center gap-1.5 text-caption font-semibold tabular-nums text-ardoise-900 hover:text-bordeaux-700"
            >
              <IconPhone size={13} />
              {env.brand.phone}
            </a>
            <Link href="/faq" className="link-action mt-1 flex text-caption font-medium text-ardoise-600">
              Voir la FAQ <span aria-hidden="true">→</span>
            </Link>
          </div>
        </nav>

        {/* Contenu */}
        <div className="max-w-[42rem]">
          {page.sections.map((section, index) => (
            <section
              key={section.id}
              id={section.id}
              ref={(node) => {
                refs.current[section.id] = node;
              }}
              className={cn("scroll-mt-32", index > 0 && "mt-10 border-t border-lin-200 pt-10")}
            >
              <h2 className="text-h3 leading-tight text-ardoise-900">{section.title}</h2>
              {section.paragraphs.map((paragraph) => (
                <p key={paragraph.slice(0, 24)} className="mt-3 text-body leading-relaxed text-ardoise-700">
                  {paragraph}
                </p>
              ))}
              {section.bullets && (
                <ul className="mt-4 space-y-2">
                  {section.bullets.map((bullet) => (
                    <li key={bullet} className="flex gap-3 text-body leading-relaxed text-ardoise-700">
                      <span aria-hidden="true" className="mt-2.5 h-px w-3 shrink-0 rounded-full bg-laiton-500" />
                      {bullet}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
