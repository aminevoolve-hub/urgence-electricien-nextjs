import { redirect } from "next/navigation";
import { getStaffContext, homeFor } from "@/lib/auth";
import { getBrand } from "@/lib/brand";
import { Logotype } from "@/components/logo";
import { demoOpen } from "@/lib/demo";
import { DemoEntry } from "./demo-entry";
import { LoginForm } from "./login-form";

export const metadata = { title: "Connexion" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const ctx = await getStaffContext();
  if (ctx) redirect(homeFor(ctx));
  const [{ next }] = await Promise.all([searchParams, getBrand()]);
  return (
    <main className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
      <section className="relative flex flex-col overflow-hidden bg-brand px-6 pt-6 pb-10 text-on-brand lg:p-12">
        <Logotype className="h-10 w-auto self-start lg:h-12" />
        <div className="mt-10 lg:mt-auto">
          <p className="font-type text-xs tracking-[0.18em] opacity-80">CAISSE · FIDÉLITÉ · ADMINISTRATION</p>
          <p className="font-display mt-4 text-5xl leading-[0.95] lg:text-7xl">Chaque tasse<br />compte.</p>
          <p className="mt-4 max-w-sm text-lg text-accent">Un tampon par achat, une carte pour toutes les adresses.</p>
        </div>
        <div className="relative mt-10 hidden lg:block lg:mt-auto">
          <span className="font-hand absolute -top-6 left-40 z-10 -rotate-6 rounded-full bg-accent px-5 py-1.5 text-xl text-on-accent shadow-md">coffee &amp; chocolate, slowly.</span>
          {/* eslint-disable-next-line @next/next/no-img-element -- static brand SVG */}
          <img src="/brand/cat-cup.svg" alt="" className="w-72" />
        </div>
      </section>
      <section className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm animate-rise">
          <h1 className="text-4xl">Connexion</h1>
          <p className="mt-2 text-muted">Caissiers, managers et administrateurs.</p>
          {demoOpen() ? (
            <>
              <DemoEntry />
              <details className="mt-8 border-t border-line pt-5">
                <summary className="cursor-pointer text-sm text-muted">Se connecter avec un identifiant</summary>
                <LoginForm next={next} />
              </details>
            </>
          ) : <LoginForm next={next} />}
        </div>
      </section>
    </main>
  );
}
