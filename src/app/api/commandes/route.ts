import { NextResponse } from "next/server";
import { currentCustomer } from "@/portal/auth/session";
import { normalizeEmail } from "@/portal/auth/tokens";
import { clientIpFromRequest, isSameOriginRequest, rateLimit } from "@/core/http/security";
import { ingestOrder } from "@/portal/services/orders-ingest";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store, max-age=0" } as const;

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "origine-non-autorisee" }, { status: 403, headers: NO_STORE });
  }

  const ip = clientIpFromRequest(request);
  const gate = rateLimit(`api:commandes:${ip}`, 20, 60_000);
  if (!gate.allowed) {
    return NextResponse.json(
      { error: "trop-de-requetes" },
      { status: 429, headers: { ...NO_STORE, "Retry-After": String(gate.retryAfterSeconds) } },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "corps-illisible" }, { status: 400, headers: NO_STORE });
  }

  const order = (body as { order?: unknown })?.order;
  if (!order || typeof order !== "object") {
    return NextResponse.json({ error: "commande-manquante" }, { status: 400, headers: NO_STORE });
  }

  const candidateEmail = typeof (order as { customerEmail?: unknown }).customerEmail === "string"
    ? (order as { customerEmail: string }).customerEmail
    : "";
  const customer = await currentCustomer();

  /* Un compte connecté ne dépose que ses propres commandes. */
  if (customer && normalizeEmail(candidateEmail) !== normalizeEmail(customer.email)) {
    return NextResponse.json({ error: "commande-d-un-autre-compte" }, { status: 403, headers: NO_STORE });
  }

  const result = await ingestOrder(order);
  if (!result.ok) {
    const status = result.error === "conflit" ? 409 : 422;
    return NextResponse.json({ error: result.error }, { status, headers: NO_STORE });
  }

  return NextResponse.json(
    {
      reference: result.reference,
      created: result.created,
      invoiceNumber: result.invoiceNumber,
      wallet: result.wallet,
      pointsEarned: result.pointsEarned,
      compte: customer ? "connecte" : "invite",
    },
    { status: result.created ? 201 : 200, headers: NO_STORE },
  );
}
