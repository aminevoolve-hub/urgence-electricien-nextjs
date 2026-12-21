import Link from "next/link";
import { LogOut } from "lucide-react";
import type { StaffContext } from "@/lib/auth";
import type { Brand } from "@/lib/brand";

export function StaffHeader({ ctx, brand, links }: { ctx: StaffContext; brand: Brand; links: { href: string; label: string }[] }) {
  return (
    <header className="sticky top-0 z-20 border-b border-line bg-surface/90 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4">
        <div className="flex items-center gap-6">
          <Link href="/" className="font-display text-lg font-semibold">{brand.appName}</Link>
          <nav className="flex gap-1 text-sm">
            {links.map((l) => <Link key={l.href} href={l.href} className="rounded-lg px-3 py-1.5 text-muted hover:bg-black/5 hover:text-ink">{l.label}</Link>)}
          </nav>
        </div>
        <div className="flex items-center gap-3 text-sm">
          <span className="hidden text-muted sm:inline">{ctx.fullName ?? ctx.username} · {ctx.role}{ctx.branch ? ` · ${ctx.branch.name}` : ""}</span>
          <form action="/auth/signout" method="post">
            <button className="grid size-9 place-items-center rounded-lg hover:bg-black/5" aria-label="Déconnexion" title="Déconnexion"><LogOut className="size-4" /></button>
          </form>
        </div>
      </div>
    </header>
  );
}
