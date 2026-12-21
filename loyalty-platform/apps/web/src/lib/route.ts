import "server-only";
import { after } from "next/server";
import type { z } from "zod";
import { fail, langFrom, ok, sameOrigin } from "@/lib/api";
import { staffOrNull, type StaffContext } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { dispatchPendingNotifications } from "@/lib/push";

type Supabase = Awaited<ReturnType<typeof createClient>>;

/**
 * Wraps a staff JSON endpoint: same-origin check, auth + permission, body
 * validation, uniform errors. The handler talks to Supabase AS THE USER, so
 * the database re-checks every permission (defence in depth).
 */
export function staffRoute<S extends z.ZodType>(
  permission: string,
  schema: S,
  handler: (args: { body: z.infer<S>; ctx: StaffContext; db: Supabase }) => Promise<unknown>,
  opts: { pushAfter?: boolean } = {},
) {
  return async (req: Request) => {
    const lang = langFrom(req);
    if (!sameOrigin(req)) return fail("FORBIDDEN", lang);
    const ctx = await staffOrNull(permission);
    if (!ctx) return fail("FORBIDDEN", lang);
    let json: unknown;
    try { json = await req.json(); } catch { return fail("INVALID_QUERY", lang); }
    const parsed = schema.safeParse(json);
    if (!parsed.success) return fail("INVALID_QUERY", lang);
    try {
      const db = await createClient();
      const data = await handler({ body: parsed.data, ctx, db });
      if (opts.pushAfter) after(() => dispatchPendingNotifications(50).catch((e) => console.error("[push]", e)));
      return ok(data);
    } catch (e) {
      return fail(e, lang);
    }
  };
}

export function unwrap<T>(res: { data: T | null; error: unknown }): T {
  if (res.error) throw res.error;
  return res.data as T;
}
