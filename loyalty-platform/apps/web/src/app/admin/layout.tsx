import Link from "next/link";
import { BarChart3, Building2, Cog, FileClock, Gift, LayoutDashboard, LogOut, Megaphone, Plug, Receipt, ScanLine, Sparkles, Users, UserCog } from "lucide-react";
import { requireStaff } from "@/lib/auth";
import { getBrand } from "@/lib/brand";
import { Logotype } from "@/components/logo";

const NAV = [
  { href: "/admin", label: "Tableau de bord", icon: LayoutDashboard, perm: "reports.view" },
  { href: "/admin/transactions", label: "Transactions", icon: Receipt, perm: "transactions.view" },
  { href: "/admin/customers", label: "Clients", icon: Users, perm: "customers.manage" },
  { href: "/admin/rewards", label: "Récompenses", icon: Gift, perm: "rewards.manage" },
  { href: "/admin/promotions", label: "Promotions", icon: Sparkles, perm: "promotions.manage" },
  { href: "/admin/campaigns", label: "Campagnes", icon: Megaphone, perm: "campaigns.manage" },
  { href: "/admin/reports", label: "Rapports", icon: BarChart3, perm: "reports.view" },
  { href: "/admin/branches", label: "Succursales", icon: Building2, perm: "branches.manage" },
  { href: "/admin/staff", label: "Équipe", icon: UserCog, perm: "staff.manage" },
  { href: "/admin/settings", label: "Paramètres", icon: Cog, perm: "settings.manage" },
  { href: "/admin/integrations", label: "Intégration POS", icon: Plug, perm: "api_keys.manage" },
  { href: "/admin/audit", label: "Journal d'audit", icon: FileClock, perm: "audit.view" },
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const [ctx, brand] = await Promise.all([requireStaff("reports.view"), getBrand()]);
  const items = NAV.filter((n) => ctx.permissions.has(n.perm));
  return (
    <div className="flex min-h-dvh">
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col bg-brand text-white lg:flex">
        <div className="px-6 pt-7 pb-8">
          <Logotype className="h-9 w-auto text-[#F7F3E0]" title={brand.appName} />
          <div className="font-type mt-3 text-[11px] tracking-[0.14em] text-white/60">FIDÉLITÉ · {ctx.branch ? ctx.branch.name.toUpperCase() : ctx.organization.name.toUpperCase()}</div>
        </div>
        <nav className="flex flex-1 flex-col gap-0.5 overflow-y-auto px-3 text-sm">
          {items.map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} className="flex items-center gap-3 rounded-full px-3 py-2 text-white/80 hover:bg-white/10 hover:text-white">
              <Icon className="size-4" aria-hidden />{label}
            </Link>
          ))}
          <Link href="/cashier" className="mt-4 flex items-center gap-3 rounded-full bg-accent px-4 py-2.5 font-medium text-on-accent hover:brightness-105">
            <ScanLine className="size-4" aria-hidden />Ouvrir la caisse
          </Link>
        </nav>
        <div className="flex items-center justify-between border-t border-white/10 px-6 py-4 text-xs text-white/60">
          <span>{ctx.fullName ?? ctx.username}<br />{ctx.role}</span>
          <form action="/auth/signout" method="post"><button aria-label="Déconnexion" className="rounded p-2 hover:bg-white/10"><LogOut className="size-4" /></button></form>
        </div>
      </aside>
      <div className="min-w-0 flex-1">
        <nav className="flex gap-1 overflow-x-auto border-b border-line bg-surface px-3 py-2 text-sm lg:hidden">
          {items.map(({ href, label }) => <Link key={href} href={href} className="whitespace-nowrap rounded-full px-3 py-1.5 text-muted hover:bg-black/5">{label}</Link>)}
        </nav>
        <main className="mx-auto max-w-6xl px-4 py-8 lg:px-8">{children}</main>
      </div>
    </div>
  );
}
