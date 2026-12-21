import { z } from "zod";
import { staffRoute, unwrap } from "@/lib/route";

const schema = z.object({ amount: z.number().positive().max(10_000_000), branchId: z.uuid().optional() });

export const POST = staffRoute("transactions.earn", schema, async ({ body, ctx, db }) =>
  unwrap(await db.rpc("preview_earn", { p_org: ctx.organization.id, p_amount_mad: body.amount, p_branch_id: body.branchId ?? null })),
);
