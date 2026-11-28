import { env, isMock } from "@/core/config/env";

/**
 * Client HTTP unique. Les services l'appellent ; les composants jamais.
 * En mode « mock », aucune requête réseau n'est émise : les services lisent
 * le jeu de démonstration. Pour basculer sur le backend réel, il suffit de
 * changer NEXT_PUBLIC_DATA_SOURCE=api — aucun composant ne change.
 */

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

type RequestOptions = {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: unknown;
  signal?: AbortSignal;
  /** Jeton de session (stocké hors composants). */
  token?: string;
  cache?: RequestCache;
};

const withTimeout = (ms: number, external?: AbortSignal): AbortSignal => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  timer.unref?.();
  external?.addEventListener("abort", () => controller.abort(), { once: true });
  return controller.signal;
};

export async function http<T>(path: string, options: RequestOptions = {}): Promise<T> {
  if (isMock) {
    throw new ApiError("Le client HTTP ne doit pas être appelé en mode démonstration.", 0, "MOCK_MODE");
  }

  const response = await fetch(`${env.apiBaseUrl}${path}`, {
    method: options.method ?? "GET",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
      "X-Maison-Client": "storefront",
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
    signal: withTimeout(env.apiTimeoutMs, options.signal),
    cache: options.cache ?? "no-store",
  });

  if (!response.ok) {
    throw await toApiError(response);
  }

  /* 204 et 205 n'ont pas de corps : `response.json()` lèverait. Une réponse
   * vide est un succès sans valeur, pas une erreur de format. */
  if (response.status === 204 || response.status === 205) return undefined as T;

  const text = await response.text();
  if (!text.trim()) return undefined as T;
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new ApiError("Réponse illisible du serveur.", 502, "INVALID_JSON");
  }
}

/* ── Erreurs : un seul format, deux sources ────────────────────────────────
 * Le serveur simulé et l'API réelle doivent lever la **même** erreur pour que
 * les écrans n'aient qu'un cas à traiter. Trois règles :
 *
 *   · un corps JSON `{ message, code }` est honoré ;
 *   · un corps HTML (page d'erreur d'un proxy) ne devient jamais un message
 *     affiché au client — il fuiterait des détails d'infrastructure ;
 *   · un message d'erreur n'est jamais construit à partir d'une réponse
 *     distante sans troncature : un serveur bavard ne doit pas remplir l'écran.
 */
const MAX_MESSAGE = 180;

async function toApiError(response: Response): Promise<ApiError> {
  const fallback = defaultMessageFor(response.status);
  let message = fallback;
  let code: string | undefined;
  const contentType = response.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    const payload = (await response.json().catch(() => ({}))) as { message?: unknown; code?: unknown };
    if (typeof payload.message === "string" && payload.message.trim()) {
      message = payload.message.trim().slice(0, MAX_MESSAGE);
    }
    if (typeof payload.code === "string") code = payload.code;
  }
  return new ApiError(message, response.status, code);
}

function defaultMessageFor(status: number): string {
  if (status === 400) return "La demande n'a pas pu être comprise.";
  if (status === 401) return "Votre session a expiré. Reconnectez-vous.";
  if (status === 403) return "Vous n'avez pas accès à cette information.";
  if (status === 404) return "Cette information n'existe pas ou n'existe plus.";
  if (status === 409) return "Cette action a déjà été effectuée.";
  if (status === 413) return "Le fichier est trop volumineux.";
  if (status === 415) return "Ce format de fichier n'est pas accepté.";
  if (status === 422) return "Certaines informations sont incomplètes.";
  if (status === 429) return "Trop de demandes en peu de temps. Réessayez dans un instant.";
  if (status >= 500) return "Le service est momentanément indisponible. Réessayez dans un instant.";
  return "Une erreur réseau est survenue.";
}

/** Latence simulée : rend les états de chargement crédibles en démonstration. */
export const simulateLatency = (ms = 260): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));
