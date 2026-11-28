import { NextResponse, type NextRequest } from "next/server";

const SESSION_COOKIE = "ma_portal_sid";

const PUBLIC_ACCOUNT_PREFIXES = [
  "/account/login",
  "/account/register",
  "/account/reset",
  "/account/verify",
  "/account/oauth",
];

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

function buildCsp(isDev: boolean): string {
  const scriptSrc = isDev ? "'self' 'unsafe-inline' 'unsafe-eval'" : "'self' 'unsafe-inline'";
  return [
    "default-src 'self'",
    `script-src ${scriptSrc}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data:",
    "connect-src 'self' data: blob: https:",
    "frame-ancestors 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
  ].join("; ");
}

function isAllowedOrigin(request: NextRequest): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!host) return false;
  try {
    return new URL(origin).host.toLowerCase() === host.toLowerCase();
  } catch {
    return false;
  }
}

export function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  /* Protection CSRF en bordure sur toutes les routes API mutantes. */
  if (pathname.startsWith("/api/") && MUTATING_METHODS.has(request.method) && !isAllowedOrigin(request)) {
    return NextResponse.json(
      { error: "Origine de requête non autorisée.", code: "CSRF_ORIGIN_MISMATCH" },
      { status: 403, headers: { "Cache-Control": "no-store, max-age=0" } },
    );
  }

  /* Garde rapide des routes privées `/account/**` avant exécution RSC.
   * La vérification cryptographique de session reste exécutée côté serveur
   * via `requireCustomer()` (défense en profondeur). */
  if (
    pathname.startsWith("/account") &&
    !PUBLIC_ACCOUNT_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))
  ) {
    const hasSessionCookie = Boolean(request.cookies.get(SESSION_COOKIE)?.value);
    if (!hasSessionCookie) {
      const loginUrl = new URL("/account/login", request.url);
      loginUrl.searchParams.set("suite", `${pathname}${search}`);
      return NextResponse.redirect(loginUrl);
    }
  }

  const response = NextResponse.next();
  const isDev = process.env.NODE_ENV !== "production";

  response.headers.set("Content-Security-Policy", buildCsp(isDev));
  response.headers.set("X-Frame-Options", "SAMEORIGIN");
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set(
    "Referrer-Policy",
    pathname.startsWith("/account") || pathname.startsWith("/track")
      ? "no-referrer"
      : "strict-origin-when-cross-origin",
  );
  response.headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=(self)");
  if (request.nextUrl.protocol === "https:") {
    response.headers.set("Strict-Transport-Security", "max-age=63072000; includeSubDomains; preload");
  }

  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg|fonts/|images/).*)"],
};
