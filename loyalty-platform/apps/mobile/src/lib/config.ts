/**
 * Runtime configuration. Only public values live here (the anon key is safe to
 * ship: every table is protected by row-level security and every points
 * operation is a server-side function).
 */
function required(name: string, value: string | undefined): string {
  if (!value) throw new Error(`Missing ${name}. Copy .env.example to .env and fill it in.`);
  return value;
}

export const config = {
  supabaseUrl: required("EXPO_PUBLIC_SUPABASE_URL", process.env.EXPO_PUBLIC_SUPABASE_URL),
  supabaseAnonKey: required("EXPO_PUBLIC_SUPABASE_ANON_KEY", process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY),
  /** Organization (tenant) this build of the app belongs to. */
  orgSlug: process.env.EXPO_PUBLIC_ORG_SLUG ?? "quince",
  /** Enable SMS one-time codes (requires an SMS provider configured in Supabase Auth). */
  phoneOtp: process.env.EXPO_PUBLIC_ENABLE_PHONE_OTP === "true",
  /** Demo builds only: portal that hands out the shared demo customer session (no password). */
  demoUrl: process.env.EXPO_PUBLIC_DEMO_URL || null,
};
