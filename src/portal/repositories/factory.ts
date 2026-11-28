import { env } from "@/core/config/env";
import { createApiPortalRepositories, createPortalApiTransport } from "./api";
import { createMockPortalRepositories } from "./mock";
import type {
  PortalApiTransport,
  PortalAvailabilityRepository,
  PortalButcheryRepository,
  PortalDataSource,
  PortalFavouritesRepository,
  PortalRepositories,
} from "./contracts";

export type PortalRepositoryFactoryOptions = {
  /** Tests may inject a contract transport; runtime API mode uses the server fetch transport. */
  transport?: PortalApiTransport;
  baseUrl?: string;
  timeoutMs?: number;
  /** Injection réservée à un contrat de favoris qualifié ou à un harness stub. */
  favourites?: PortalFavouritesRepository;
  /** Pas de source stock qualifiée : seul un harness ou une future intégration peut l'injecter. */
  availability?: PortalAvailabilityRepository;
  /** Aucune route API d'atelier n'est qualifiée : injection limitée au contrat/harness. */
  butchery?: PortalButcheryRepository;
};

/**
 * Portal composition root. Pages/actions ask for repositories, never inspect
 * `env.useServerApi` and never import a fixture or an API adapter directly.
 */
export function createPortalRepositories(
  source: PortalDataSource = env.dataSource,
  options: PortalRepositoryFactoryOptions = {},
): PortalRepositories {
  if (source === "mock") return createMockPortalRepositories();
  const transport = options.transport ?? createPortalApiTransport(
    options.baseUrl ?? env.apiBaseUrl,
    options.timeoutMs ?? env.apiTimeoutMs,
  );
  return createApiPortalRepositories(transport, {
    favourites: options.favourites,
    availability: options.availability,
    butchery: options.butchery,
  });
}

let singleton: PortalRepositories | null = null;

/** La source est choisie ici une fois pour le processus serveur. */
export function portalRepositories(): PortalRepositories {
  if (!singleton) singleton = createPortalRepositories(env.dataSource);
  return singleton;
}

/** Réinitialisation explicite réservée aux harnesses de test. */
export function resetPortalRepositoryFactoryForTests(): void {
  singleton = null;
}
