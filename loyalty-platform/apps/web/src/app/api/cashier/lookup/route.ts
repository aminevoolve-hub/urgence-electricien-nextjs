import { z } from "zod";
import { staffRoute, unwrap } from "@/lib/route";

const schema = z.object({ query: z.string().trim().min(4).max(200), branchId: z.uuid().optional() });

export const POST = staffRoute("customers.lookup", schema, async ({ body, ctx, db }) => {
  const customer = unwrap(await db.rpc("staff_lookup_customer", { p_org: ctx.organization.id, p_query: body.query })) as { customer_id: string };
  const rewards = unwrap(await db.rpc("rewards_for_customer", {
    p_customer_id: customer.customer_id, p_branch_id: body.branchId ?? ctx.branch?.id ?? null,
  }));
  return { customer, rewards };
});
