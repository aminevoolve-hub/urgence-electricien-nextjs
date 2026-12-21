import { z } from "zod";
import { staffRoute, unwrap } from "@/lib/route";

const schema = z.object({
  customerId: z.uuid(),
  rewardId: z.uuid(),
  idempotencyKey: z.string().min(8).max(100),
  branchId: z.uuid().optional(),
  purchaseAmount: z.number().nonnegative().max(10_000_000).optional(),
});

export const POST = staffRoute("rewards.redeem", schema, async ({ body, db }) =>
  unwrap(await db.rpc("redeem_reward", {
    p_customer_id: body.customerId,
    p_reward_id: body.rewardId,
    p_idempotency_key: body.idempotencyKey,
    p_branch_id: body.branchId ?? null,
    p_purchase_amount_mad: body.purchaseAmount ?? null,
  })), { pushAfter: true });
