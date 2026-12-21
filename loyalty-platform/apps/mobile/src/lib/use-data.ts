import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import type { Txn } from "@/components/txn-row";
import { TXN_SELECT } from "@/components/txn-row";
import type { CustomerReward } from "@/components/reward-card";
import { useAuth } from "./auth";
import { supabase } from "./supabase";

/** Small data hook: loads when the screen gains focus, exposes pull-to-refresh. */
function useFocusedQuery<T>(load: () => Promise<T | null>, initial: T) {
  const [data, setData] = useState<T>(initial);
  const [refreshing, setRefreshing] = useState(false);

  useFocusEffect(useCallback(() => {
    let active = true;
    load().then((v) => { if (active && v !== null) setData(v); });
    return () => { active = false; };
  }, [load]));

  const refresh = useCallback(async () => {
    setRefreshing(true);
    const v = await load();
    if (v !== null) setData(v);
    setRefreshing(false);
  }, [load]);

  return { data, refreshing, refresh };
}

export function useTransactions(limit = 50) {
  const { customer } = useAuth();
  const id = customer?.id;
  const load = useCallback(async () => {
    if (!id) return null;
    const { data } = await supabase.from("loyalty_transactions").select(TXN_SELECT)
      .eq("customer_id", id).order("created_at", { ascending: false }).limit(limit);
    return (data as unknown as Txn[]) ?? [];
  }, [id, limit]);
  return useFocusedQuery<Txn[]>(load, []);
}

export function useRewards() {
  const { customer } = useAuth();
  const id = customer?.id;
  // Re-evaluate eligibility whenever the balance changes.
  const balance = customer?.loyalty_accounts?.points_balance;
  const load = useCallback(async () => {
    if (!id) return null;
    void balance;
    const { data } = await supabase.rpc("rewards_for_customer", { p_customer_id: id });
    return ((data as CustomerReward[]) ?? []).sort((a, b) => a.points_cost - b.points_cost);
  }, [id, balance]);
  return useFocusedQuery<CustomerReward[]>(load, []);
}

export type Notification = { id: string; kind: string; title: string; body: string; created_at: string; read_at: string | null };

export function useNotifications() {
  const { customer } = useAuth();
  const id = customer?.id;
  const load = useCallback(async () => {
    if (!id) return null;
    const { data } = await supabase.from("notifications").select("id, kind, title, body, created_at, read_at")
      .eq("customer_id", id).order("created_at", { ascending: false }).limit(100);
    return (data as Notification[]) ?? [];
  }, [id]);
  return useFocusedQuery<Notification[]>(load, []);
}
