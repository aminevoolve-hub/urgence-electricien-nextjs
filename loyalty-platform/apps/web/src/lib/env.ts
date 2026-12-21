function required(name: string, value: string | undefined): string {
  if (!value) throw new Error(`Missing environment variable ${name}`);
  return value;
}

// NEXT_PUBLIC_* must be referenced literally so Next.js can inline them.
export const publicEnv = {
  supabaseUrl: () => required("NEXT_PUBLIC_SUPABASE_URL", process.env.NEXT_PUBLIC_SUPABASE_URL),
  supabaseAnonKey: () => required("NEXT_PUBLIC_SUPABASE_ANON_KEY", process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY),
  defaultOrgSlug: () => process.env.NEXT_PUBLIC_DEFAULT_ORG_SLUG ?? "quince",
};

export const serverEnv = {
  serviceRoleKey: () => required("SUPABASE_SERVICE_ROLE_KEY", process.env.SUPABASE_SERVICE_ROLE_KEY),
  cronSecret: () => process.env.CRON_SECRET ?? "",
  expoAccessToken: () => process.env.EXPO_ACCESS_TOKEN ?? "",
};
