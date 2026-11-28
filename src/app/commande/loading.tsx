import * as React from "react";
import { Skeleton } from "@/shared/ui";

export default function CheckoutLoading() {
  return (
    <div role="status" aria-live="polite" aria-busy="true" className="shell py-10 sm:py-14">
      <span className="sr-only">Chargement de la commande…</span>
      <div aria-hidden="true">
        <div className="flex items-center gap-3">
          {[0, 1, 2].map((index) => (
            <React.Fragment key={index}>
              <Skeleton className="h-8 w-8 rounded-full" />
              <Skeleton className="h-3 w-24" />
              {index < 2 ? <Skeleton className="h-px flex-1" /> : null}
            </React.Fragment>
          ))}
        </div>
        <Skeleton className="mt-8 h-8 w-1/2 max-w-[24rem]" />
        <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <div className="space-y-4">
            {[0, 1, 2, 3].map((index) => (
              <div key={index}>
                <Skeleton className="h-3 w-28" />
                <Skeleton className="mt-2 h-11 w-full rounded-control" />
              </div>
            ))}
            <Skeleton className="mt-6 h-12 w-56 rounded-pill" />
          </div>
          <div className="rounded-lg border border-lin-200 bg-white p-4">
            <Skeleton className="h-5 w-1/2" />
            <Skeleton className="mt-5 h-3 w-full" />
            <Skeleton className="mt-3 h-3 w-4/5" />
            <Skeleton className="mt-5 h-3 w-full" />
            <Skeleton className="mt-3 h-3 w-2/3" />
          </div>
        </div>
      </div>
    </div>
  );
}
