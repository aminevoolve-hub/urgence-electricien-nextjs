import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { serverEnv } from "@/lib/env";

type Claimed = { notification_id: string; customer_id: string; title: string; body: string; data: Record<string, unknown>; tokens: string[] };
type Ticket = { status: "ok" | "error"; id?: string; message?: string; details?: { error?: string } };

const EXPO_URL = "https://exp.host/--/api/v2/push/send";

/**
 * Sends pending notifications through the Expo Push API.
 * Notifications are claimed atomically in the database (lease), so concurrent
 * dispatcher runs (cron + post-transaction trigger) never double-send.
 */
export async function dispatchPendingNotifications(limit = 200): Promise<{ sent: number; failed: number; skipped: number }> {
  const db = createAdminClient();
  const { data, error } = await db.rpc("claim_pending_notifications", { p_limit: limit });
  if (error) throw error;
  const items = (data ?? []) as Claimed[];
  const stats = { sent: 0, failed: 0, skipped: 0 };

  const messages: { to: string; title: string; body: string; data: Record<string, unknown>; sound: "default"; notificationId: string }[] = [];
  for (const n of items) {
    if (n.tokens.length === 0) {
      await db.rpc("mark_notification_push", { p_id: n.notification_id, p_status: "skipped", p_error: "no device" });
      stats.skipped++;
      continue;
    }
    for (const to of n.tokens) {
      messages.push({ to, title: n.title, body: n.body, data: { ...n.data, notification_id: n.notification_id }, sound: "default", notificationId: n.notification_id });
    }
  }

  const outcome = new Map<string, { ok: boolean; error?: string }>();
  for (let i = 0; i < messages.length; i += 100) {
    const batch = messages.slice(i, i + 100);
    try {
      const res = await fetch(EXPO_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          ...(serverEnv.expoAccessToken() ? { Authorization: `Bearer ${serverEnv.expoAccessToken()}` } : {}),
        },
        body: JSON.stringify(batch.map((m) => ({ to: m.to, title: m.title, body: m.body, data: m.data, sound: m.sound }))),
      });
      const json = (await res.json()) as { data?: Ticket[] };
      const tickets = json.data ?? [];
      for (let j = 0; j < batch.length; j++) {
        const t = tickets[j];
        const prev = outcome.get(batch[j].notificationId);
        if (t?.status === "ok") outcome.set(batch[j].notificationId, { ok: true });
        else {
          if (t?.details?.error === "DeviceNotRegistered") await db.rpc("delete_push_token", { p_token: batch[j].to });
          if (!prev?.ok) outcome.set(batch[j].notificationId, { ok: false, error: t?.message ?? `HTTP ${res.status}` });
        }
      }
    } catch (e) {
      // network failure: leave as pending, the lease expires and the next run retries
      for (const m of batch) if (!outcome.has(m.notificationId)) outcome.set(m.notificationId, { ok: false, error: "retry:" + String(e) });
    }
  }

  for (const [id, o] of outcome) {
    if (o.ok) { await db.rpc("mark_notification_push", { p_id: id, p_status: "sent", p_error: null }); stats.sent++; }
    else if (o.error?.startsWith("retry:")) { /* keep pending */ }
    else { await db.rpc("mark_notification_push", { p_id: id, p_status: "failed", p_error: o.error ?? null }); stats.failed++; }
  }
  return stats;
}
