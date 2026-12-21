import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { getStaffContext } from "@/lib/auth";
import { publicEnv } from "@/lib/env";

export type Brand = {
  appName: string; orgName: string; logoUrl: string | null;
  primary: string; accent: string; background: string;
};

const FALLBACK: Brand = { appName: "Loyalty", orgName: "Loyalty", logoUrl: null, primary: "#2F2A24", accent: "#B08D57", background: "#F6F1EA" };

/** Brand of the signed-in staff member's organization, else of the default organization. */
export const getBrand = cache(async (): Promise<Brand> => {
  try {
    const supabase = await createClient();
    const ctx = await getStaffContext();
    const slug = ctx?.organization.slug ?? publicEnv.defaultOrgSlug();
    const { data } = await supabase.rpc("get_public_app_config", { p_slug: slug });
    if (!data) return FALLBACK;
    const b = (data as { branding: Record<string, string | null>; organization: { name: string } });
    return {
      appName: b.branding.app_name ?? FALLBACK.appName,
      orgName: b.organization.name,
      logoUrl: b.branding.logo_url,
      primary: b.branding.primary_color ?? FALLBACK.primary,
      accent: b.branding.secondary_color ?? FALLBACK.accent,
      background: b.branding.background_color ?? FALLBACK.background,
    };
  } catch {
    return FALLBACK;
  }
});
