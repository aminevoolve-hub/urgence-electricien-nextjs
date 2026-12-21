import { requireStaff } from "@/lib/auth";
import { getBrand } from "@/lib/brand";
import { StaffHeader } from "@/components/staff-header";

export default async function CashierLayout({ children }: { children: React.ReactNode }) {
  const [ctx, brand] = await Promise.all([requireStaff("customers.lookup"), getBrand()]);
  const links = [
    { href: "/cashier", label: "Caisse" },
    { href: "/cashier/history", label: "Historique" },
    ...(ctx.isOrgAdmin || ctx.permissions.has("reports.view") ? [{ href: "/admin", label: "Administration" }] : []),
  ];
  return (
    <>
      <StaffHeader ctx={ctx} brand={brand} links={links} />
      <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
    </>
  );
}
