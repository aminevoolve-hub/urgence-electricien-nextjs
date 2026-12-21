import { z } from "zod";
import { staffRoute, unwrap } from "@/lib/route";

// NOTE: there is deliberately no "points" field. Points are computed in the database.
const schema = z.object({
  customerId: z.uuid(),
  amount: z.number().positive().max(10_000_000).refine((n) => Math.round(n * 100) === n * 100, "2 decimals max"),
  idempotencyKey: z.string().min(8).max(100),
  branchId: z.uuid().optional(),
  externalRef: z.string().trim().max(64).optional(),
  confirmDuplicate: z.boolean().optional(),
});

export const POST = staffRoute("transactions.earn", schema, async ({ body, db }) =>
  unwrap(await db.rpc("award_points", {
    p_customer_id: body.customerId,
    p_amount_mad: body.amount,
    p_idempotency_key: body.idempotencyKey,
    p_branch_id: body.branchId ?? null,
    p_external_ref: body.externalRef || null,
    p_confirm_duplicate: body.confirmDuplicate ?? false,
    p_note: null,
  })), { pushAfter: true });
