/**
 * Pure mirror of the database points rule, used ONLY to show an instant
 * preview while the cashier types. The authoritative computation is
 * public._compute_earn() in PostgreSQL; the server never accepts points from a client.
 */
/** Mirrors public._compute_earn; the server's figure is always the one recorded. */
export type EarnRule = { earnMode?: "spend" | "visit"; madPerPoint: number; pointsPerStep: number; minPurchaseMad: number; maxPointsPerTxn?: number };

export function previewPoints(amountMad: number, rule: EarnRule, multiplier = 1, bonus = 0): number {
  if (!Number.isFinite(amountMad) || amountMad <= 0 || amountMad < rule.minPurchaseMad) return 0;
  const base = rule.earnMode === "visit" ? rule.pointsPerStep : Math.floor(amountMad / rule.madPerPoint) * rule.pointsPerStep;
  const total = Math.floor(base * multiplier) + bonus;
  const best = Math.max(base, total);
  return rule.maxPointsPerTxn ? Math.min(best, rule.maxPointsPerTxn) : best;
}

/** Parses a cashier-typed amount ("80", "80,50", "1 200.5") into MAD with 2 decimals. */
export function parseMad(input: string): number | null {
  const cleaned = input.replace(/\s/g, "").replace(",", ".");
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(cleaned)) return null;
  const n = Number(cleaned);
  return n > 0 ? n : null;
}

export function formatMad(n: number | string | null | undefined, locale = "fr-MA"): string {
  const v = typeof n === "string" ? Number(n) : (n ?? 0);
  return new Intl.NumberFormat(locale, { style: "currency", currency: "MAD", maximumFractionDigits: 2 }).format(v);
}

export function formatNumber(n: number | string | null | undefined, locale = "fr-MA"): string {
  return new Intl.NumberFormat(locale).format(typeof n === "string" ? Number(n) : (n ?? 0));
}
