import * as React from "react";
import { Skeleton } from "@/shared/ui";

export default function CartLoading() {
  return (
    <div role="status" aria-live="polite" aria-busy="true" className="shell py-10 sm:py-14">
      <span className="sr-only">Chargement du panier…</span>
      <div aria-hidden="true">
        <Skeleton className="h-3 w-20" />
        <Skeleton className="mt-4 h-9 w-1/2 max-w-[22rem]" />
        <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <div className="rounded-lg border border-lin-200 bg-white p-4">
            {[0, 1, 2].map((index) => (
              <div key={index} className="flex gap-4 border-b border-lin-100 py-4 first:pt-0 last:border-0 last:pb-0">
                <Skeleton className="h-20 w-20 shrink-0" />
                <div className="min-w-0 flex-1">
                  <Skeleton className="h-4 w-3/5" />
                  <Skeleton className="mt-2 h-3 w-2/5" />
                  <Skeleton className="mt-4 h-8 w-28" />
                </div>
                <Skeleton className="h-4 w-16 shrink-0" />
              </div>
            ))}
          </div>
          <div className="rounded-lg border border-lin-200 bg-white p-4">
            <Skeleton className="h-5 w-1/2" />
            <Skeleton className="mt-5 h-3 w-full" />
            <Skeleton className="mt-3 h-3 w-4/5" />
            <Skeleton className="mt-5 h-4 w-full" />
            <Skeleton className="mt-6 h-11 w-full rounded-pill" />
            <Skeleton className="mt-3 h-3 w-3/4" />
          </div>
        </div>
      </div>
    </div>
  );
}
