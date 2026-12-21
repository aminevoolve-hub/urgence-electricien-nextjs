import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card, PageHeader } from "@/components/ui";
import { BranchForm, type BranchRow } from "@/components/branch-form";

export default async function BranchPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireStaff("branches.manage");
  const { id } = await params;
  const db = await createClient();
  const { data: managers } = await db.from("memberships").select("user_id, username, profiles(full_name)")
    .eq("organization_id", ctx.organization.id).in("role", ["manager", "admin", "owner"]).eq("is_active", true)
    .returns<{ user_id: string; username: string; profiles: { full_name: string | null } | null }[]>();
  const opts = (managers ?? []).map((m) => ({ user_id: m.user_id, name: m.profiles?.full_name ?? m.username }));
  let branch: BranchRow = {};
  if (id !== "new") {
    const { data } = await db.from("branches").select("*").eq("id", id).eq("organization_id", ctx.organization.id).maybeSingle();
    if (!data) notFound();
    branch = data;
  }
  return (
    <>
      <PageHeader title={id === "new" ? "Nouvelle succursale" : branch.name!} />
      <Card><BranchForm b={branch} managers={opts} /></Card>
    </>
  );
}
