"use client";
import { useActionState, type ReactNode } from "react";
import { Button, Notice, cx } from "@/components/ui";
import type { ActionState } from "@/app/admin/actions";

export function ActionForm({ action, children, submitLabel = "Enregistrer", className, variant = "primary" }: {
  action: (state: ActionState, form: FormData) => Promise<ActionState>;
  children: ReactNode; submitLabel?: string; className?: string; variant?: "primary" | "danger" | "accent" | "secondary";
}) {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(action, null);
  return (
    <form action={formAction} className={cx("flex flex-col gap-4", className)}>
      {children}
      {state?.error && <Notice tone="danger">{state.error}</Notice>}
      {state?.ok && <Notice tone="success">{state.ok}</Notice>}
      {state?.secret && (
        <code className="block select-all break-all rounded-xl border border-accent bg-accent/10 p-3 text-sm">{state.secret}</code>
      )}
      <div><Button type="submit" variant={variant} disabled={pending}>{pending ? "…" : submitLabel}</Button></div>
    </form>
  );
}
