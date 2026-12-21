export type Range = { from: Date; to: Date; key: string; label: string };

const PRESETS: Record<string, { days: number; label: string }> = {
  "7d": { days: 7, label: "7 derniers jours" },
  "30d": { days: 30, label: "30 derniers jours" },
  "90d": { days: 90, label: "90 derniers jours" },
  "365d": { days: 365, label: "12 derniers mois" },
};

/** Parses ?range=30d or ?from=YYYY-MM-DD&to=YYYY-MM-DD (inclusive). */
export function parseRange(sp: { range?: string; from?: string; to?: string }, fallback = "30d"): Range {
  const iso = /^\d{4}-\d{2}-\d{2}$/;
  if (sp.from && sp.to && iso.test(sp.from) && iso.test(sp.to)) {
    const from = new Date(sp.from + "T00:00:00Z");
    const to = new Date(new Date(sp.to + "T00:00:00Z").getTime() + 86_400_000);
    if (to > from && to.getTime() - from.getTime() <= 3 * 366 * 86_400_000) return { from, to, key: "custom", label: `${sp.from} → ${sp.to}` };
  }
  const key = sp.range && PRESETS[sp.range] ? sp.range : fallback;
  const to = new Date(Math.ceil(Date.now() / 86_400_000) * 86_400_000);
  return { from: new Date(to.getTime() - PRESETS[key].days * 86_400_000), to, key, label: PRESETS[key].label };
}

export function isoDaysAgo(days: number): string {
  return new Date(Date.now() - days * 86_400_000).toISOString();
}

export const RANGE_PRESETS = Object.entries(PRESETS).map(([key, v]) => ({ key, label: v.label }));
