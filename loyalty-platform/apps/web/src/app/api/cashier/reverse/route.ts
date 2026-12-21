import { z } from "zod";
import { staffRoute, unwrap } from "@/lib/route";

const schema = z.object({ transactionId: z.uuid(), reason: z.string().trim().min(3).max(500) });

export const POST = staffRoute("transactions.reverse", schema, async ({ body, db }) =>
  unwrap(await db.rpc("reverse_transaction", { p_transaction_id: body.transactionId, p_reason: body.reason })),
  { pushAfter: true });
