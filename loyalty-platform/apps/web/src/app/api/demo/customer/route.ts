import { NextResponse } from "next/server";
import { demoOpen, demoToken } from "@/lib/demo";

/** Gives the customer app a single-use token for the shared demo customer (never staff). */
const headers = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "POST, OPTIONS", "Cache-Control": "no-store" };

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers });
}

export async function POST() {
  if (!demoOpen()) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404, headers });
  try {
    return NextResponse.json({ token_hash: await demoToken("customer") }, { headers });
  } catch (e) {
    console.error("[demo]", e);
    return NextResponse.json({ error: "UNKNOWN" }, { status: 500, headers });
  }
}
