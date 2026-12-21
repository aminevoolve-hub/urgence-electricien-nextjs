export type OpeningHours = Partial<Record<"mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun", [string, string][]>>;
export const DAY_KEYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;

function minutes(hhmm: string) { const [h, m] = hhmm.split(":").map(Number); return h * 60 + m; }

/** Is the branch open at `now`? Hours are local Moroccan time (the device clock is used). */
export function isOpenNow(hours: OpeningHours | null | undefined, now = new Date()): boolean | null {
  if (!hours || Object.keys(hours).length === 0) return null;
  const slots = hours[DAY_KEYS[now.getDay()]] ?? [];
  const t = now.getHours() * 60 + now.getMinutes();
  return slots.some(([from, to]) => {
    const a = minutes(from), b = minutes(to);
    return b > a ? t >= a && t < b : t >= a || t < b; // handles past-midnight closing
  });
}

export function todayHours(hours: OpeningHours | null | undefined, now = new Date()): string | null {
  const slots = hours?.[DAY_KEYS[now.getDay()]];
  if (!slots || slots.length === 0) return null;
  return slots.map(([a, b]) => `${a}–${b}`).join(", ");
}
