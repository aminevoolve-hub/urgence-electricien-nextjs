import AsyncStorage from "@react-native-async-storage/async-storage";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { config } from "./config";
import { useI18n } from "./i18n";
import type { OpeningHours } from "./hours";
import { supabase } from "./supabase";

/**
 * Everything brand- and tenant-specific comes from the database
 * (get_public_app_config) — nothing is hardcoded in the app. The last config
 * is cached so the app opens instantly and works offline.
 */
export type I18nText = Record<string, string>;

export type Branch = {
  id: string; code: string; name: string; address_line: string | null; city: string | null;
  latitude: number | null; longitude: number | null; phone: string | null; email: string | null;
  opening_hours: OpeningHours | null;
};

export type Promotion = {
  id: string; type: string; title_i18n: I18nText; description_i18n: I18nText | null;
  multiplier: number | null; bonus_points: number | null; banner_image_url: string | null; ends_at: string | null;
};

export type AppConfig = {
  organization: { id: string; slug: string; name: string; currency: string; default_locale: string; timezone: string };
  branding: {
    app_name: string | null; logo_url: string | null; primary_color: string | null; secondary_color: string | null;
    background_color: string | null; font_heading: string | null; font_body: string | null;
    support_email: string | null; support_phone: string | null; terms_url: string | null; privacy_url: string | null;
  };
  loyalty: { earn_mode?: "spend" | "visit"; mad_per_point: number; points_per_step: number; min_purchase_mad: number; points_expiry_months: number | null; welcome_bonus_points: number };
  branches: Branch[];
  promotions: Promotion[];
};

export type Theme = {
  primary: string; onPrimary: string; accent: string; onAccent: string; background: string; surface: string;
  text: string; muted: string; border: string; success: string; danger: string;
};

const HEX = /^#[0-9a-f]{6}$/i;

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function mix(a: string, b: string, t: number) {
  const ch = (h: string, i: number) => parseInt(h.slice(i, i + 2), 16);
  return "#" + [1, 3, 5].map((i) => Math.round(ch(a, i) * t + ch(b, i) * (1 - t)).toString(16).padStart(2, "0")).join("");
}

/**
 * Derives the full palette from the organization's three colours: ink, muted
 * text and hairlines are tinted with the primary so they belong to the brand
 * (Quince: nuit #2A0414 on crème #F7F3E0) instead of a generic grey.
 * Defaults (used before the config has loaded) are Quince's own.
 */
export function buildTheme(b?: AppConfig["branding"] | null): Theme {
  const primary = b?.primary_color && HEX.test(b.primary_color) ? b.primary_color : "#640A35";
  const accent = b?.secondary_color && HEX.test(b.secondary_color) ? b.secondary_color : "#F2C14E";
  const background = b?.background_color && HEX.test(b.background_color) ? b.background_color : "#F7F3E0";
  const dark = luminance(background) < 0.25;
  const text = dark ? mix(background, "#FFFFFF", 0.08) : mix(primary, "#000000", 0.42);
  return {
    primary,
    onPrimary: luminance(primary) > 0.4 ? text : dark ? "#FFFFFF" : background,
    accent,
    onAccent: luminance(accent) > 0.4 ? mix(primary, "#000000", 0.42) : "#FFFFFF",
    background,
    surface: dark ? mix(background, "#FFFFFF", 0.9) : mix(background, "#FFFFFF", 0.35),
    text,
    muted: mix(text, background, 0.68),
    border: dark ? mix(background, "#FFFFFF", 0.8) : mix(primary, background, 0.12),
    success: dark ? "#4ADE80" : "#3F6212",
    danger: dark ? "#F87171" : "#B4233C",
  };
}

type Ctx = {
  config: AppConfig | null;
  theme: Theme;
  appName: string;
  error: unknown;
  reload: () => Promise<void>;
};

const BrandContext = createContext<Ctx | null>(null);
const CACHE_KEY = `app.config.${config.orgSlug}`;

export function BrandProvider({ children }: { children: ReactNode }) {
  const [cfg, setCfg] = useState<AppConfig | null>(null);
  const [error, setError] = useState<unknown>(null);
  const { setEarnMode } = useI18n();

  const reload = useCallback(async () => {
    const { data, error } = await supabase.rpc("get_public_app_config", { p_slug: config.orgSlug });
    if (error || !data) { setError(error ?? new Error("ORG_NOT_FOUND")); return; }
    setError(null);
    setCfg(data as AppConfig);
    AsyncStorage.setItem(CACHE_KEY, JSON.stringify(data));
  }, []);

  useEffect(() => {
    AsyncStorage.getItem(CACHE_KEY).then((cached) => {
      if (cached) setCfg((current) => current ?? (JSON.parse(cached) as AppConfig));
    });
    // eslint-disable-next-line react-hooks/set-state-in-effect -- async: state is only set once the request resolves
    reload();
  }, [reload]);

  // Wording follows the organization's rule: "tampons" for a stamp card, "points" otherwise.
  const earnMode = cfg?.loyalty.earn_mode === "visit" ? "visit" : "spend";
  useEffect(() => { setEarnMode(earnMode); }, [earnMode, setEarnMode]);

  const value = useMemo<Ctx>(() => ({
    config: cfg,
    theme: buildTheme(cfg?.branding),
    appName: cfg?.branding.app_name || cfg?.organization.name || "",
    error,
    reload,
  }), [cfg, error, reload]);

  return <BrandContext.Provider value={value}>{children}</BrandContext.Provider>;
}

export function useBrand() {
  const ctx = useContext(BrandContext);
  if (!ctx) throw new Error("useBrand outside BrandProvider");
  return ctx;
}
