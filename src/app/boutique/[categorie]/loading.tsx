import { Skeleton } from "@/shared/ui";

export default function CategoryLoading() {
  return (
    <div role="status" aria-live="polite" aria-busy="true" className="shell py-8">
      <span className="sr-only">Chargement du rayon…</span>
      <div aria-hidden="true">
        <Skeleton className="h-4 w-52" />
        <div className="mt-5 flex items-center justify-between border-b border-lin-200 pb-4">
          <div>
            <Skeleton className="h-8 w-44" />
            <Skeleton className="mt-2 h-4 w-72 max-w-full" />
          </div>
          <Skeleton className="h-5 w-24" />
        </div>
        <div className="mt-8 grid gap-8 lg:grid-cols-[16rem_minmax(0,1fr)]">
          <div className="hidden space-y-4 lg:block">
            {Array.from({ length: 4 }).map((_, index) => (
              <Skeleton key={index} className="h-24 w-full rounded-md" />
            ))}
          </div>
          <div className="grid grid-cols-1 gap-x-5 gap-y-8 min-[360px]:grid-cols-2 md:grid-cols-3">
            {Array.from({ length: 6 }).map((_, index) => (
              <div key={index}>
                <Skeleton className="aspect-[3/2] w-full rounded-lg" />
                <Skeleton className="mt-3 h-5 w-3/4" />
                <Skeleton className="mt-2 h-4 w-1/2" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
