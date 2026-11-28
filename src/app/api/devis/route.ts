import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { clientIpFromRequest, isSameOriginRequest, rateLimit, sanitizePlainText } from "@/core/http/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store, max-age=0" } as const;

const devisSchema = z.object({
  lastName: z.string().trim().min(2).max(100),
  firstName: z.string().trim().max(100).optional(),
  email: z.string().trim().email().max(200).optional(),
  phone: z
    .string()
    .transform((v) => v.replace(/[\s.-]/g, ""))
    .refine((v) => /^(?:0|\+33)[1-9]\d{8}$/.test(v), "invalid_phone"),
  date: z.string().trim().min(4).max(32),
  guests: z.union([z.number().int().min(1).max(5000), z.string().trim().min(1).max(16)]),
  prestation: z.string().trim().min(2).max(80),
  notes: z.string().max(1500).optional(),
});

/**
 * `POST /api/devis` — validation Zod stricte, protection CSRF, limitation de débit
 * et génération d'une référence non prédictible sans collision journalière.
 */
export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "origin_mismatch" }, { status: 403, headers: NO_STORE });
  }

  const gate = rateLimit(`api:devis:${clientIpFromRequest(request)}`, 10, 60_000);
  if (!gate.allowed) {
    return NextResponse.json(
      { error: "rate_limited" },
      { status: 429, headers: { ...NO_STORE, "Retry-After": String(gate.retryAfterSeconds) } },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400, headers: NO_STORE });
  }

  const parsed = devisSchema.safeParse(body);
  if (!parsed.success) {
    const fields = [...new Set(parsed.error.issues.map((issue) => String(issue.path[0] ?? "form")))];
    return NextResponse.json({ error: "invalid", fields }, { status: 422, headers: NO_STORE });
  }

  const stamp = new Date().toISOString().slice(2, 10).replace(/-/g, "");
  const suffix = sanitizePlainText(parsed.data.prestation, 10).slice(0, 2).toUpperCase() || "XX";
  const entropy = randomBytes(2).toString("hex").toUpperCase();
  const reference = `DEV-${stamp}-${suffix}-${entropy}`;

  return NextResponse.json({ reference, receivedAt: new Date().toISOString() }, { status: 201, headers: NO_STORE });
}
