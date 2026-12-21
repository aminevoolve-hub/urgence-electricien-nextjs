import type { Session } from "@supabase/supabase-js";
import { useFocusEffect } from "expo-router";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { config } from "./config";
import { supabase } from "./supabase";

export type Customer = {
  id: string; organization_id: string; member_code: string; full_name: string; phone: string | null; email: string | null;
  birth_date: string | null; preferred_branch_id: string | null; locale: "fr" | "ar" | "en";
  status: "active" | "suspended" | "deleted"; marketing_consent: boolean;
  notify_points: boolean; notify_rewards: boolean; notify_offers: boolean; created_at: string;
  loyalty_accounts: { points_balance: number; lifetime_earned: number; lifetime_redeemed: number; visits_count: number } | null;
};

type Ctx = {
  session: Session | null;
  /** true until the stored session has been read */
  initializing: boolean;
  customer: Customer | null;
  /** Re-reads the customer profile and balance (balance is always server-computed). */
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<Ctx | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [initializing, setInitializing] = useState(true);
  const [customer, setCustomer] = useState<Customer | null>(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setInitializing(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  const refresh = useCallback(async () => {
    if (!session) return;
    const { data } = await supabase
      .from("customers")
      .select("id, organization_id, member_code, full_name, phone, email, birth_date, preferred_branch_id, locale, status, marketing_consent, notify_points, notify_rewards, notify_offers, created_at, loyalty_accounts(points_balance, lifetime_earned, lifetime_redeemed, visits_count), organizations!inner(slug)")
      .eq("user_id", session.user.id)
      .eq("organizations.slug", config.orgSlug)
      .maybeSingle();
    setCustomer((data as unknown as Customer) ?? null);
  }, [session]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- async: state is only set once the request resolves
    refresh();
  }, [refresh]);

  // Live balance: refresh when a new notification arrives (points earned/redeemed).
  useEffect(() => {
    if (!customer?.id) return;
    const channel = supabase
      .channel(`notif-${customer.id}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications", filter: `customer_id=eq.${customer.id}` }, () => refresh())
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [customer?.id, refresh]);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    setCustomer(null);
  }, []);

  // A signed-out user never sees a stale profile.
  const current = session ? customer : null;
  const value = useMemo<Ctx>(() => ({ session, initializing, customer: current, refresh, signOut }), [session, initializing, current, refresh, signOut]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth outside AuthProvider");
  return ctx;
}

/** Re-read the balance whenever the screen gains focus (works even without Realtime). */
export function useRefreshOnFocus() {
  const { refresh } = useAuth();
  useFocusEffect(useCallback(() => { refresh(); }, [refresh]));
}
