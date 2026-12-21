import type { Locale } from "./i18n";

const INTL: Record<Locale, string> = { fr: "fr-MA", ar: "ar-MA", en: "en-GB" };

export function formatNumber(n: number, locale: Locale) {
  return new Intl.NumberFormat(INTL[locale] + "-u-nu-latn").format(n);
}

export function formatMad(n: number, locale: Locale) {
  const v = new Intl.NumberFormat(INTL[locale] + "-u-nu-latn", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }).format(n);
  return locale === "ar" ? `${v} د.م.` : `${v} MAD`;
}

export function formatDate(iso: string, locale: Locale, withTime = true) {
  return new Intl.DateTimeFormat(INTL[locale] + "-u-nu-latn", {
    day: "numeric", month: "short", year: "numeric",
    ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
  }).format(new Date(iso));
}

/** Pick the best translation from an i18n JSON column ({fr, ar, en}). */
export function pickI18n(v: Record<string, string> | null | undefined, locale: Locale): string {
  if (!v) return "";
  return v[locale] || v.fr || v.en || v.ar || Object.values(v)[0] || "";
}

/** Distance in kilometres between two coordinates (haversine). */
export function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371, rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function formatDistance(km: number, locale: Locale) {
  return km < 1 ? `${Math.round(km * 1000)} m` : `${formatNumber(Math.round(km * 10) / 10, locale)} km`;
}
