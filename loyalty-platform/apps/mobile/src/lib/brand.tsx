import AsyncStorage from "@react-native-async-storage/async-storage";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { config } from "./config";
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
  loyalty: { mad_per_point: number; points_per_step: number; min_purchase_mad: number; points_expiry_months: number | null; welcome_bonus_points: number };
  branches: Branch[];
  promotions: Promotion[];
};

export type Theme = {
  primary: string; onPrimary: string; accent: string; background: string; surface: string;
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

/** Neutral defaults used until the organization's branding has loaded. */
export function buildTheme(b?: AppConfig["branding"] | null): Theme {
  const primary = b?.primary_color && HEX.test(b.primary_color) ? b.primary_color : "#1F2937";
  const accent = b?.secondary_color && HEX.test(b.secondary_color) ? b.secondary_color : "#B08D57";
  const background = b?.background_color && HEX.test(b.background_color) ? b.background_color : "#F7F5F2";
  const dark = luminance(background) < 0.25;
  return {
    primary,
    onPrimary: luminance(primary) > 0.5 ? "#111111" : "#FFFFFF",
    accent,
    background,
    surface: dark ? "#1E1E1E" : "#FFFFFF",
    text: dark ? "#F5F5F5" : "#1C1917",
    muted: dark ? "#A8A29E" : "#78716C",
    border: dark ? "#333333" : "#E7E1D8",
    success: "#15803D",
    danger: "#B91C1C",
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
