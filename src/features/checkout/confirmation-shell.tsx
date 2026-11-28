"use client";

import * as React from "react";
import Link from "next/link";
import type { Store } from "@/core/domain/fulfilment";
import { orderService } from "@/services/order-service";
import { OrderConfirmation } from "./order-confirmation";
import { Skeleton } from "@/shared/ui";

export function ConfirmationShell({ reference, stores }: { reference?: string; stores: Store[] }) {
  const [order, setOrder] = React.useState<Awaited<ReturnType<typeof orderService.getOrder>>>(null);
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    if (!reference) {
      setLoading(false);
      return;
    }
    orderService
      .getOrder(reference)
      .then(setOrder)
      .finally(() => setLoading(false));
  }, [reference]);

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12">
        <Skeleton className="h-10 w-2/3" />
        <Skeleton className="mt-4 h-4 w-1/2" />
        <Skeleton className="mt-8 h-64 w-full rounded" />
      </div>
    );
  }

  if (!order) {
    return (
      <div className="mx-auto max-w-xl px-4 py-24 text-center">
        <h1 className="font-serif text-h2 text-ardoise-900">Commande introuvable</h1>
        <p className="mt-2 text-small text-ardoise-600">
          Ce lien n'est plus valide, ou la commande n'existe pas. Une référence de commande suffit à la retrouver ; un compte
          les garde toutes.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-x-5 gap-y-2">
          <Link
            href="/track"
            className="inline-flex min-h-12 items-center rounded-md bg-bordeaux-700 px-5 text-small font-semibold text-lin-50"
          >
            Retrouver avec une référence
          </Link>
          <Link href="/account/orders" className="link-action inline-flex min-h-12 items-center text-small font-medium text-ardoise-800">
            Voir mes commandes dans mon compte
          </Link>
        </div>
      </div>
    );
  }

  return <OrderConfirmation order={order} store={stores.find((store) => store.id === order.storeId) ?? stores[0]!} />;
}
