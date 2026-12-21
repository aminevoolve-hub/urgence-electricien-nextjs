import "server-only";
import { NextResponse } from "next/server";
import { errorCode, errorMessage, type Lang } from "@/lib/errors";

export function ok<T>(data: T, init?: number) {
  return NextResponse.json({ ok: true, data }, { status: init ?? 200 });
}

const STATUS: Record<string, number> = {
  FORBIDDEN: 403, NOT_AUTHENTICATED: 401, RATE_LIMITED: 429, CUSTOMER_NOT_FOUND: 404, TRANSACTION_NOT_FOUND: 404,
  REWARD_NOT_FOUND: 404, DUPLICATE_SUSPECTED: 409, DUPLICATE_RECEIPT: 409, IDEMPOTENCY_CONFLICT: 409,
  ALREADY_REVERSED: 409, API_KEY_INVALID: 401, UNKNOWN: 500, NETWORK: 503,
};

export function fail(err: unknown, lang: Lang = "fr") {
  const code = typeof err === "string" ? err : errorCode(err);
  if (code === "UNKNOWN") console.error("[api] unexpected error", err);
  return NextResponse.json({ ok: false, error: { code, message: errorMessage(code, lang) } }, { status: STATUS[code] ?? 400 });
}

export function langFrom(req: Request): Lang {
  const l = req.headers.get("x-lang") ?? "";
  return l === "ar" || l === "en" ? l : "fr";
}

/** Reject cross-site form posts to cookie-authenticated JSON endpoints. */
export function sameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return true; // same-origin fetch from older browsers / server-side
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  try { return Boolean(host) && new URL(origin).host === host; }
  catch { return false; }
}
