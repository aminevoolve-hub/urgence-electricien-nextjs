import Link from "next/link";
import { RANGE_PRESETS } from "@/lib/range";
import { cx } from "@/components/ui";

export function RangePicker({ current, base, extra = {} }: { current: string; base: string; extra?: Record<string, string> }) {
  return (
    <div className="flex gap-1 rounded-xl border border-line bg-surface p-1 text-sm">
      {RANGE_PRESETS.map((p) => (
        <Link key={p.key} href={{ pathname: base, query: { ...extra, range: p.key } }}
          className={cx("rounded-lg px-3 py-1", current === p.key ? "bg-brand text-white" : "text-muted hover:text-ink")}>
          {p.key}
        </Link>
      ))}
    </div>
  );
}
