import { Skeleton } from "@/shared/ui";

export default function ProductLoading() {
  return (
    <div role="status" aria-live="polite" aria-busy="true" className="shell py-8 pb-24">
      <span className="sr-only">Chargement de la fiche produit…</span>
      <div aria-hidden="true">
        <Skeleton className="h-4 w-64 max-w-full" />
        <div className="mt-8 grid gap-10 lg:grid-cols-2">
          <div>
            <Skeleton className="aspect-[3/2] w-full rounded-xl" />
            <div className="mt-3 flex gap-2">
              {Array.from({ length: 3 }).map((_, index) => (
                <Skeleton key={index} className="aspect-[3/2] w-20 rounded-xs" />
              ))}
            </div>
          </div>
          <div className="space-y-4">
            <Skeleton className="h-5 w-36 rounded-pill" />
            <Skeleton className="h-10 w-4/5" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="mt-4 h-36 w-full rounded-lg" />
            <Skeleton className="h-14 w-full rounded-pill" />
          </div>
        </div>
      </div>
    </div>
  );
}
