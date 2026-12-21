import { NextResponse, after } from "next/server";
import { createHash } from "node:crypto";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { errorCode, errorMessage } from "@/lib/errors";
import { dispatchPendingNotifications } from "@/lib/push";

/**
 * POS integration (optional). Authenticated with an organization API key created
 * in Admin → Intégration POS. Points are computed by the database from the amount.
 *
 * POST /api/v1/pos/transactions
 * Authorization: Bearer lk_xxxxxxxx.secret
 * Idempotency-Key: <unique per sale, e.g. the receipt UUID>
 * { "customer": "LYL1.… | ABCDE-23456", "amount_mad": 80, "receipt_number": "T-1029", "branch_code": "CASA-OVILLAGE" }
 */
const schema = z.object({
  customer: z.string().trim().min(5).max(200),
  amount_mad: z.number().positive().max(10_000_000),
  receipt_number: z.string().trim().max(64).optional(),
  branch_code: z.string().trim().max(20).optional(),
});

function err(code: string, status: number) {
  return NextResponse.json({ ok: false, error: { code, message: errorMessage(code, "en") } }, { status });
}

export async function POST(req: Request) {
  const auth = req.headers.get("authorization") ?? "";
  const key = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  const [prefix] = key.split(".");
  if (!/^lk_[0-9a-f]{8}\.[A-Za-z0-9_-]{20,}$/.test(key)) return err("API_KEY_INVALID", 401);
  const idem = req.headers.get("idempotency-key") ?? "";
  if (idem.length < 8 || idem.length > 100) return err("IDEMPOTENCY_KEY_REQUIRED", 400);

  const db = createAdminClient();
  const { data: k } = await db.from("api_keys").select("id, key_hash, revoked_at").eq("key_prefix", prefix).maybeSingle();
  const expected = "\\x" + createHash("sha256").update(key).digest("hex");
  if (!k || k.revoked_at || String(k.key_hash) !== expected) return err("API_KEY_INVALID", 401);

  let body: z.infer<typeof schema>;
  try { body = schema.parse(await req.json()); } catch { return err("INVALID_QUERY", 400); }

  const { data, error } = await db.rpc("pos_award_points", {
    p_api_key_id: k.id, p_customer_query: body.customer, p_amount_mad: body.amount_mad,
    p_idempotency_key: `pos:${k.id}:${idem}`, p_branch_code: body.branch_code ?? null, p_external_ref: body.receipt_number ?? null,
  });
  if (error) {
    const code = errorCode(error);
    return err(code, code === "CUSTOMER_NOT_FOUND" ? 404 : code === "RATE_LIMITED" ? 429 : code.startsWith("DUPLICATE") ? 409 : code === "UNKNOWN" ? 500 : 422);
  }
  after(() => dispatchPendingNotifications(50).catch(() => {}));
  const d = data as { transaction_id: string; points: number; balance: number; replayed: boolean; created_at: string; branch_name: string };
  return NextResponse.json({ ok: true, data: { transaction_id: d.transaction_id, points_earned: d.points, new_balance: d.balance, branch: d.branch_name, replayed: d.replayed, created_at: d.created_at } }, { status: d.replayed ? 200 : 201 });
}
