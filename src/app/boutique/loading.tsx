import { Skeleton } from "@/shared/ui";

export default function BoutiqueLoading() {
  return (
    <div role="status" aria-live="polite" aria-busy="true" className="shell py-10">
      <span className="sr-only">Chargement du comptoir…</span>
      <div aria-hidden="true">
        <Skeleton className="h-4 w-48" />
        <Skeleton className="mt-6 h-10 w-80 max-w-full" />
        <Skeleton className="mt-3 h-4 w-2/3 max-w-xl" />
        <div className="mt-8 flex gap-2 overflow-hidden">
          {Array.from({ length: 6 }).map((_, index) => (
            <Skeleton key={index} className="h-11 w-32 shrink-0 rounded-pill" />
          ))}
        </div>
        <div className="mt-10 grid grid-cols-1 gap-x-5 gap-y-8 min-[360px]:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, index) => (
            <div key={index}>
              <Skeleton className="aspect-[3/2] w-full rounded-lg" />
              <Skeleton className="mt-3 h-5 w-3/4" />
              <Skeleton className="mt-2 h-4 w-1/2" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
