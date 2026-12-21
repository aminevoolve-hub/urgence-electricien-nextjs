"use client";
import { useActionState } from "react";
import { signIn, type LoginState } from "./actions";
import { Button, Field, Input, Notice } from "@/components/ui";
import { errorMessage } from "@/lib/errors";

export function LoginForm({ next }: { next?: string }) {
  const [state, action, pending] = useActionState<LoginState, FormData>(signIn, undefined);
  return (
    <form action={action} className="mt-8 flex flex-col gap-4">
      <input type="hidden" name="next" value={next ?? ""} />
      <Field label="Identifiant ou e-mail">
        <Input name="identifier" autoComplete="username" autoCapitalize="none" required autoFocus />
      </Field>
      <Field label="Mot de passe">
        <Input name="password" type="password" autoComplete="current-password" required />
      </Field>
      {state?.error && <Notice tone="danger">{errorMessage(state.error)}</Notice>}
      <Button type="submit" size="lg" disabled={pending}>{pending ? "Connexion…" : "Se connecter"}</Button>
    </form>
  );
}
