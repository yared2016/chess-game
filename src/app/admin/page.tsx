import { Metadata } from "next";
import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { PortalGuard } from "@/components/auth/portal-guard";
import { AdminPortal } from "@/components/portal/admin-portal";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin Operations Console | Abay Chess",
  description: "Dedicated non-player operations console for Abay Chess staff administrators.",
};

export default async function AdminPage() {
  const { userId } = await auth();
  if (!userId) {
    redirect("/admin/sign-in");
  }

  return (
    <PortalGuard requiredRole="admin">
      {(session) => <AdminPortal session={session} />}
    </PortalGuard>
  );
}
