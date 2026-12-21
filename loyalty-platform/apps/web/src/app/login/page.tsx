import { redirect } from "next/navigation";
import { getStaffContext, homeFor } from "@/lib/auth";
import { getBrand } from "@/lib/brand";
import { LoginForm } from "./login-form";

export const metadata = { title: "Connexion" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const ctx = await getStaffContext();
  if (ctx) redirect(homeFor(ctx));
  const [{ next }, brand] = await Promise.all([searchParams, getBrand()]);
  return (
    <main className="grid min-h-dvh lg:grid-cols-2">
      <section className="relative hidden overflow-hidden bg-brand p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="font-display text-2xl">{brand.appName}</div>
        <div>
          <p className="font-display text-5xl leading-tight">Chaque tasse<br />compte.</p>
          <p className="mt-4 max-w-sm text-white/70">Portail caisse et administration du programme de fidélité — toutes les succursales, un seul compte client.</p>
        </div>
        <div aria-hidden className="absolute -right-24 -bottom-24 size-96 rounded-full border-[40px] border-accent/30" />
        <p className="text-xs text-white/50">{brand.orgName}</p>
      </section>
      <section className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm animate-rise">
          <h1 className="text-3xl font-semibold">Connexion</h1>
          <p className="mt-1 text-sm text-muted">Caissiers, managers et administrateurs.</p>
          <LoginForm next={next} />
        </div>
      </section>
    </main>
  );
}
