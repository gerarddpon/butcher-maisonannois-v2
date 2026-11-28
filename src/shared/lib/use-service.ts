"use client";

import * as React from "react";

/** Hook de lecture asynchrone : état loading / error / data homogène.
 *  Les composants ne parlent jamais à fetch, seulement aux services. */
export function useServiceQuery<T>(
  loader: () => Promise<T>,
  deps: React.DependencyList = [],
  options: { enabled?: boolean } = {},
): { data: T | null; loading: boolean; error: string | null; reload: () => void } {
  const [data, setData] = React.useState<T | null>(null);
  const [loading, setLoading] = React.useState(options.enabled !== false);
  const [error, setError] = React.useState<string | null>(null);
  const [tick, setTick] = React.useState(0);

  React.useEffect(() => {
    if (options.enabled === false) return;
    let alive = true;
    setLoading(true);
    setError(null);
    loader()
      .then((result) => {
        if (alive) setData(result);
      })
      .catch(() => {
        if (alive) setError("Impossible de charger les informations. Vérifiez votre connexion.");
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick, options.enabled]);

  return { data, loading, error, reload: () => setTick((t) => t + 1) };
}
