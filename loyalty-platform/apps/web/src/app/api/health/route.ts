import { NextResponse } from "next/server";

export function GET() {
  return NextResponse.json({ ok: true, service: "loyalty-web", time: new Date().toISOString() });
}
