import { Metadata } from "next";
import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { ProtectedAdminPortal } from "@/components/portal/admin-portal";
import { NOINDEX_ROBOTS } from "@/lib/seo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin Operations Console",
  description: "Dedicated non-player operations console for Abay Chess staff administrators.",
  robots: NOINDEX_ROBOTS,
};

export default async function AdminPage() {
  const { userId } = await auth();
  if (!userId) {
    redirect("/admin/sign-in");
  }

  return <ProtectedAdminPortal />;
}
