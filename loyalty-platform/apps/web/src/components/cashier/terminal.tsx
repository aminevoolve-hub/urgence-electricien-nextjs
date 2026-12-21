"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, Gift, Loader2, RotateCcw, Search, Sparkles, UserRound } from "lucide-react";
import { Badge, Button, Field, Input, Notice, Select, cx } from "@/components/ui";
import { getDict, unitFor, type Dict } from "./i18n";
import { Scanner } from "./scanner";
import { errorMessage, type Lang } from "@/lib/errors";
import { formatMad, formatNumber, parseMad, previewPoints, type EarnRule } from "@/lib/loyalty";

type Customer = {
  customer_id: string; full_name: string; member_code: string; status: string; phone_masked: string | null;
  points_balance: number; lifetime_earned: number; visits_count: number; member_since: string;
};
type Reward = {
  reward_id: string; name_i18n: Record<string, string>; description_i18n: Record<string, string>;
  points_cost: number; eligible: boolean; block_reason: string | null; points_missing: number; type: string;
};
type TxnResult = { transaction_id: string; points: number; balance: number; customer_name: string; reward_name?: string; replayed?: boolean };
type Preview = { amount: number; points: number; multiplier: number; promotion_id: string | null; below_minimum: boolean; min_purchase_mad: number };
type ApiResult<T> = { ok: true; data: T } | { ok: false; error: { code: string; message: string } };

const newKey = () => crypto.randomUUID();

async function call<T>(path: string, body: unknown, lang: Lang): Promise<ApiResult<T>> {
  try {
    const res = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json", "x-lang": lang }, body: JSON.stringify(body) });
    return (await res.json()) as ApiResult<T>;
  } catch {
    return { ok: false, error: { code: "NETWORK", message: errorMessage("NETWORK", lang) } };
  }
}

export function Terminal(props: {
  rule: EarnRule;
  branches: { id: string; name: string }[] | null; // non-null for org admins (must pick a branch)
  fixedBranch: string | null;
}) {
  const [lang, setLang] = useState<Lang>("fr");
  const t: Dict = getDict(lang, props.rule.earnMode);
  useEffect(() => {
    const saved = localStorage.getItem("cashier-lang") as Lang | null;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- hydrate persisted preference once
    if (saved === "ar" || saved === "en" || saved === "fr") setLang(saved);
  }, []);
  useEffect(() => {
    localStorage.setItem("cashier-lang", lang);
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
  }, [lang]);

  const [branchId, setBranchId] = useState("");
  useEffect(() => {
    const saved = localStorage.getItem("cashier-branch");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- hydrate persisted preference once
    if (saved && props.branches?.some((b) => b.id === saved)) setBranchId(saved);
  }, [props.branches]);
  useEffect(() => { if (branchId) localStorage.setItem("cashier-branch", branchId); }, [branchId]);
  const branchParam = props.branches ? branchId || undefined : undefined;

  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [rewards, setRewards] = useState<Reward[]>([]);
  const [tab, setTab] = useState<"earn" | "redeem">("earn");
  const [amount, setAmount] = useState("");
  const [receipt, setReceipt] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [duplicate, setDuplicate] = useState(false);
  const [pendingReward, setPendingReward] = useState<Reward | null>(null);
  const [purchase, setPurchase] = useState("");
  const [done, setDone] = useState<{ kind: "earn" | "redeem"; result: TxnResult } | null>(null);
  // One idempotency key per attempted operation: kept across retries, renewed after success.
  const earnKey = useRef(newKey());
  const redeemKey = useRef(newKey());
  const manualRef = useRef<HTMLInputElement>(null);

  const reset = useCallback(() => {
    setCustomer(null); setRewards([]); setAmount(""); setReceipt(""); setPreview(null); setError(null);
    setDuplicate(false); setPendingReward(null); setPurchase(""); setDone(null); setTab("earn"); setQuery("");
    earnKey.current = newKey(); redeemKey.current = newKey();
    setTimeout(() => manualRef.current?.focus(), 0);
  }, []);

  const lookup = useCallback(async (value: string) => {
    const q = value.trim();
    if (q.length < 4 || busy) return;
    if (props.branches && !branchId) { setError(errorMessage("BRANCH_REQUIRED", lang)); return; }
    setBusy(true); setError(null);
    const r = await call<{ customer: Customer; rewards: Reward[] }>("/api/cashier/lookup", { query: q, branchId: branchParam }, lang);
    setBusy(false);
    if (!r.ok) { setError(r.error.message); return; }
    setCustomer(r.data.customer); setRewards(r.data.rewards); setTab("earn");
    earnKey.current = newKey(); redeemKey.current = newKey();
  }, [busy, props.branches, branchId, branchParam, lang]);

  const amountValue = useMemo(() => parseMad(amount), [amount]);
  const localPoints = amountValue ? previewPoints(amountValue, props.rule) : 0;

  // Authoritative preview from the server (includes active promotions), debounced.
  useEffect(() => {
    if (!amountValue || !customer) return;
    const id = setTimeout(async () => {
      const r = await call<Omit<Preview, "amount">>("/api/cashier/preview", { amount: amountValue, branchId: branchParam }, lang);
      if (r.ok) setPreview({ ...r.data, amount: amountValue });
    }, 250);
    return () => clearTimeout(id);
  }, [amountValue, customer, branchParam, lang]);

  async function submitEarn(confirmDuplicate = false) {
    if (!customer || !amountValue || busy) return;
    setBusy(true); setError(null);
    const r = await call<TxnResult>("/api/cashier/earn", {
      customerId: customer.customer_id, amount: amountValue, idempotencyKey: earnKey.current,
      branchId: branchParam, externalRef: receipt.trim() || undefined, confirmDuplicate,
    }, lang);
    setBusy(false);
    if (!r.ok) {
      if (r.error.code === "DUPLICATE_SUSPECTED") { setDuplicate(true); return; }
      setError(r.error.message); return;
    }
    setDuplicate(false);
    earnKey.current = newKey();
    setDone({ kind: "earn", result: r.data });
  }

  async function submitRedeem() {
    if (!customer || !pendingReward || busy) return;
    setBusy(true); setError(null);
    const purchaseValue = purchase ? parseMad(purchase) : null;
    const r = await call<TxnResult>("/api/cashier/redeem", {
      customerId: customer.customer_id, rewardId: pendingReward.reward_id, idempotencyKey: redeemKey.current,
      branchId: branchParam, purchaseAmount: purchaseValue ?? undefined,
    }, lang);
    setBusy(false);
    if (!r.ok) { setError(r.error.message); return; }
    redeemKey.current = newKey();
    setPendingReward(null);
    setDone({ kind: "redeem", result: r.data });
  }

  const livePreview = preview && preview.amount === amountValue ? preview : null;
  const shownPoints = livePreview?.points ?? localPoints;
  const name = (r: Reward) => r.name_i18n[lang] ?? r.name_i18n.fr ?? Object.values(r.name_i18n)[0];

  return (
    <div className="mx-auto w-full max-w-5xl">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        {props.branches ? (
          <label className="flex items-center gap-2 text-sm">
            <span className="text-muted">{t.branch}</span>
            <Select value={branchId} onChange={(e) => setBranchId(e.target.value)} className="w-56">
              <option value="">{t.choose}</option>
              {props.branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </Select>
          </label>
        ) : <span className="text-sm text-muted">{t.branch} · <b className="text-ink">{props.fixedBranch}</b></span>}
        <div className="flex gap-1 rounded-xl border border-line bg-surface p-1 text-sm" role="group" aria-label="Language">
          {(["fr", "ar", "en"] as Lang[]).map((l) => (
            <button key={l} onClick={() => setLang(l)} className={cx("rounded-lg px-3 py-1", lang === l ? "bg-brand text-white" : "text-muted")}>
              {l === "ar" ? "ع" : l.toUpperCase()}
            </button>
          ))}
        </div>
      </div>

      {done ? (
        <SuccessView t={t} done={done} onNext={reset} />
      ) : !customer ? (
        <div className="grid gap-6 md:grid-cols-2">
          <section className="rounded-2xl border border-line bg-surface p-5">
            <h2 className="mb-4 text-xl font-semibold">{t.identify}</h2>
            <Scanner t={t} onResult={lookup} paused={busy} />
          </section>
          <section className="rounded-2xl border border-line bg-surface p-5">
            <h2 className="mb-4 text-xl font-semibold">{t.manual}</h2>
            {/* Handheld USB/Bluetooth scanners type the payload + Enter here too */}
            <form onSubmit={(e) => { e.preventDefault(); lookup(query); }} className="flex flex-col gap-3">
              <Input ref={manualRef} value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t.manualPlaceholder}
                autoFocus autoComplete="off" autoCapitalize="characters" className="h-14 text-lg" dir="ltr" />
              <Button type="submit" size="lg" disabled={busy || query.trim().length < 4}>
                {busy ? <Loader2 className="size-5 animate-spin" /> : <Search className="size-5" />}{t.search}
              </Button>
            </form>
            {error && <div className="mt-4"><Notice tone="danger">{error}</Notice></div>}
          </section>
        </div>
      ) : (
        <div className="grid gap-6 md:grid-cols-[320px_1fr]">
          <aside className="animate-rise rounded-2xl bg-brand p-6 text-white">
            <div className="flex items-center gap-3">
              <div className="grid size-12 place-items-center rounded-full bg-white/10"><UserRound className="size-6" /></div>
              <div>
                <div className="font-display text-xl">{customer.full_name}</div>
                <div className="text-xs text-white/60" dir="ltr">{customer.member_code}{customer.phone_masked ? ` · ${customer.phone_masked}` : ""}</div>
              </div>
            </div>
            <div className="mt-8 text-xs uppercase tracking-widest text-white/60">{t.balance}</div>
            <div className="font-display text-6xl tabular">{formatNumber(customer.points_balance)}</div>
            <div className="text-sm text-accent">{unitFor(t, customer.points_balance)}</div>
            <div className="mt-6 text-xs text-white/60">{formatNumber(customer.visits_count)} {t.visits} · {t.memberSince} {new Date(customer.member_since).toLocaleDateString(lang === "ar" ? "ar-MA" : "fr-MA")}</div>
            {customer.status !== "active" && <div className="mt-4"><Badge tone="danger">{customer.status}</Badge></div>}
            <Button variant="ghost" className="mt-6 w-full text-white hover:bg-white/10" onClick={reset}><RotateCcw className="size-4" />{t.change}</Button>
          </aside>

          <section className="rounded-2xl border border-line bg-surface p-5">
            <div className="mb-5 flex gap-2 border-b border-line">
              {(["earn", "redeem"] as const).map((k) => (
                <button key={k} onClick={() => { setTab(k); setError(null); }}
                  className={cx("-mb-px border-b-2 px-4 py-2 text-sm font-medium", tab === k ? "border-accent text-ink" : "border-transparent text-muted")}>
                  {k === "earn" ? t.earnTab : `${t.redeemTab} (${rewards.filter((r) => r.eligible).length})`}
                </button>
              ))}
            </div>

            {tab === "earn" ? (
              <form onSubmit={(e) => { e.preventDefault(); submitEarn(false); }} className="flex flex-col gap-4">
                <Field label={t.amount}>
                  <Input inputMode="decimal" value={amount} onChange={(e) => { setAmount(e.target.value); setDuplicate(false); }}
                    autoFocus placeholder="0,00" className="h-16 text-3xl font-semibold tabular" dir="ltr" />
                </Field>
                <div className="flex flex-wrap gap-2">
                  {[30, 50, 80, 100, 150, 200].map((v) => (
                    <button type="button" key={v} onClick={() => setAmount(String(v))} className="rounded-lg border border-line px-3 py-1.5 text-sm tabular hover:border-accent">{v}</button>
                  ))}
                </div>
                <Field label={t.receipt}><Input value={receipt} onChange={(e) => setReceipt(e.target.value)} maxLength={64} dir="ltr" /></Field>

                <div className="flex items-center justify-between rounded-xl bg-accent/10 p-4">
                  <div>
                    <div className="text-xs uppercase tracking-wider text-muted">{t.willEarn}</div>
                    <div className="font-display text-4xl tabular">+{formatNumber(shownPoints)}</div>
                  </div>
                  <div className="text-end text-xs text-muted">
                    {livePreview?.promotion_id && <Badge tone="accent"><Sparkles className="me-1 size-3" />{t.promoApplied} ×{livePreview.multiplier}</Badge>}
                    {amountValue && amountValue < props.rule.minPurchaseMad && <div>{t.belowMin}: {formatMad(props.rule.minPurchaseMad)}</div>}
                    <div className="mt-1">{props.rule.earnMode === "visit"
                      ? `${props.rule.pointsPerStep} ${unitFor(t, props.rule.pointsPerStep)} ${t.perPurchase}`
                      : `${formatMad(props.rule.madPerPoint)} = ${props.rule.pointsPerStep} pt`}</div>
                  </div>
                </div>

                {duplicate && (
                  <div role="alertdialog" className="rounded-xl border border-warning/40 bg-warning/10 p-4 text-sm">
                    <b>{t.duplicateTitle}</b>
                    <p className="mt-1">{errorMessage("DUPLICATE_SUSPECTED", lang)}</p>
                    <div className="mt-3 flex gap-2">
                      <Button type="button" variant="accent" onClick={() => submitEarn(true)} disabled={busy}>{t.duplicateConfirm}</Button>
                      <Button type="button" variant="secondary" onClick={() => setDuplicate(false)}>{t.cancel}</Button>
                    </div>
                  </div>
                )}
                {error && <Notice tone="danger">{error}</Notice>}
                <Button type="submit" size="lg" disabled={busy || !amountValue || shownPoints <= 0 || duplicate || customer.status !== "active"}>
                  {busy ? <><Loader2 className="size-5 animate-spin" />{t.processing}</> : <><Check className="size-5" />{t.confirmEarn}</>}
                </Button>
              </form>
            ) : (
              <div className="flex flex-col gap-3">
                {rewards.map((r) => (
                  <div key={r.reward_id} className={cx("flex items-center justify-between gap-3 rounded-xl border p-4", r.eligible ? "border-line" : "border-line opacity-60")}>
                    <div className="flex items-center gap-3">
                      <div className="grid size-10 place-items-center rounded-full bg-accent/15 text-brand"><Gift className="size-5" /></div>
                      <div>
                        <div className="font-medium">{name(r)}</div>
                        <div className="text-xs text-muted tabular">
                          {r.points_cost} {unitFor(t, r.points_cost)}{!r.eligible && r.points_missing > 0 ? ` · ${r.points_missing} ${t.missing}` : ""}
                          {!r.eligible && r.points_missing === 0 && r.block_reason ? ` · ${errorMessage(r.block_reason, lang)}` : ""}
                        </div>
                      </div>
                    </div>
                    <Button variant={r.eligible ? "accent" : "secondary"} size="sm" disabled={!r.eligible} onClick={() => { setPendingReward(r); setError(null); }}>{t.redeem}</Button>
                  </div>
                ))}
                {pendingReward && (
                  <div role="alertdialog" className="rounded-xl border border-accent/40 bg-accent/10 p-4">
                    <div className="font-medium">{t.redeemConfirm}: {name(pendingReward)} (−{pendingReward.points_cost} {unitFor(t, pendingReward.points_cost)})</div>
                    <Field label={t.purchase} className="mt-3"><Input inputMode="decimal" value={purchase} onChange={(e) => setPurchase(e.target.value)} dir="ltr" /></Field>
                    <div className="mt-3 flex gap-2">
                      <Button variant="accent" onClick={submitRedeem} disabled={busy}>{busy ? t.processing : t.confirm}</Button>
                      <Button variant="secondary" onClick={() => setPendingReward(null)}>{t.cancel}</Button>
                    </div>
                  </div>
                )}
                {error && <Notice tone="danger">{error}</Notice>}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

function SuccessView({ t, done, onNext }: { t: Dict; done: { kind: "earn" | "redeem"; result: TxnResult }; onNext: () => void }) {
  useEffect(() => {
    const id = setTimeout(onNext, 30_000);
    return () => clearTimeout(id);
  }, [onNext]);
  const r = done.result;
  return (
    <section className="mx-auto max-w-md rounded-3xl border border-line bg-surface p-10 text-center" role="status">
      <div className="mx-auto grid size-20 animate-pop place-items-center rounded-full bg-success text-white"><Check className="size-10" /></div>
      <h2 className="mt-6 text-2xl font-semibold">{t.success}</h2>
      <p className="mt-1 text-muted">{r.customer_name}</p>
      <div className="mt-6 font-display text-5xl tabular">
        {done.kind === "earn" ? `+${formatNumber(r.points)}` : formatNumber(r.points)}
      </div>
      <div className="text-sm text-muted">{done.kind === "earn" ? (r.points === 1 ? t.earnedOne : t.earned) : `${t.redeemed}${r.reward_name ? ` — ${r.reward_name}` : ""}`}</div>
      <div className="mt-6 rounded-xl bg-black/[.03] p-3 text-sm">{t.newBalance}: <b className="tabular">{formatNumber(r.balance)} {unitFor(t, r.balance)}</b></div>
      <Button size="lg" className="mt-8 w-full" onClick={onNext} autoFocus>{t.nextCustomer}</Button>
    </section>
  );
}
