import Link from "next/link";
import { LogOut } from "lucide-react";
import type { StaffContext } from "@/lib/auth";
import type { Brand } from "@/lib/brand";
import { Logotype } from "@/components/logo";

export function StaffHeader({ ctx, brand, links }: { ctx: StaffContext; brand: Brand; links: { href: string; label: string }[] }) {
  return (
    <header className="sticky top-0 z-20 bg-brand text-on-brand">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4">
        <div className="flex items-center gap-6">
          <Link href="/" aria-label={brand.appName}><Logotype className="h-7 w-auto" title={brand.appName} /></Link>
          <nav className="flex gap-1 text-sm">
            {links.map((l) => <Link key={l.href} href={l.href} className="rounded-full px-3 py-1.5 opacity-80 hover:bg-white/10 hover:opacity-100">{l.label}</Link>)}
          </nav>
        </div>
        <div className="flex items-center gap-3 text-sm">
          <span className="hidden opacity-75 sm:inline">{ctx.fullName ?? ctx.username} · {ctx.role}{ctx.branch ? ` · ${ctx.branch.name}` : ""}</span>
          <form action="/auth/signout" method="post">
            <button className="grid size-9 place-items-center rounded-full hover:bg-white/10" aria-label="Déconnexion" title="Déconnexion"><LogOut className="size-4" /></button>
          </form>
        </div>
      </div>
    </header>
  );
}
