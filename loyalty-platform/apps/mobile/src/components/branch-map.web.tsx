import type { Branch } from "@/lib/brand";

/** Maps are native-only; the web preview shows the list without a map. */
export function BranchMap(_props: { branches: Branch[]; height?: number; onSelect?: (b: Branch) => void }) {
  return null;
}
