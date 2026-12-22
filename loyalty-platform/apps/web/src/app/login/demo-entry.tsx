"use client";
import { useActionState } from "react";
import { enterDemo, type LoginState } from "./actions";
import { Button, Notice } from "@/components/ui";
import { errorMessage } from "@/lib/errors";

export function DemoEntry() {
  const [state, action, pending] = useActionState<LoginState, FormData>(enterDemo, undefined);
  return (
    <form action={action} className="mt-8 flex flex-col gap-3">
      <Button type="submit" name="role" value="admin" size="lg" disabled={pending}>Ouvrir l&apos;administration</Button>
      <Button type="submit" name="role" value="cashier" size="lg" variant="secondary" disabled={pending}>Ouvrir la caisse</Button>
      <p className="text-sm text-muted">{pending ? "Ouverture…" : "Démo ouverte, sans mot de passe. N'y entrez pas de vraies données."}</p>
      {state?.error && <Notice tone="danger">{errorMessage(state.error)}</Notice>}
    </form>
  );
}
