import { Skeleton } from "@/shared/ui";

export default function RecipesLoading() {
  return (
    <div role="status" aria-live="polite" aria-busy="true" className="shell-wide py-10 lg:py-14">
      <span className="sr-only">Chargement des recettes…</span>
      <div aria-hidden="true">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="mt-3 h-10 w-80 max-w-full" />
        <Skeleton className="mt-3 h-5 w-2/3 max-w-xl" />
        <div className="mt-10 grid gap-x-6 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index}>
              <Skeleton className="aspect-[3/2] w-full rounded-lg" />
              <Skeleton className="mt-3 h-4 w-1/3" />
              <Skeleton className="mt-2 h-5 w-3/4" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
