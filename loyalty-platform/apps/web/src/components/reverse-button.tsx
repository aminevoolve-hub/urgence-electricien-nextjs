"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Input } from "@/components/ui";

export function ReverseButton({ transactionId }: { transactionId: string }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  async function submit() {
    setBusy(true); setError(null);
    const res = await fetch("/api/cashier/reverse", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ transactionId, reason }) });
    const json = await res.json();
    setBusy(false);
    if (!json.ok) { setError(json.error.message); return; }
    setOpen(false);
    router.refresh();
  }

  if (!open) return <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>Annuler</Button>;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-2">
        <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Motif (obligatoire)" className="h-8 w-48" autoFocus />
        <Button size="sm" variant="danger" disabled={busy || reason.trim().length < 3} onClick={submit}>OK</Button>
        <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>×</Button>
      </div>
      {error && <span className="text-xs text-danger">{error}</span>}
    </div>
  );
}
