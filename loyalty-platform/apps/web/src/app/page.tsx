import { redirect } from "next/navigation";
import { getStaffContext, homeFor } from "@/lib/auth";

export default async function Home() {
  const ctx = await getStaffContext();
  redirect(ctx ? homeFor(ctx) : "/login");
}
