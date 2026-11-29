import { Metadata } from "next";
import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { ProtectedOwnerPortal } from "@/components/portal/owner-portal";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Owner Executive Dashboard | Abay Chess",
  description: "Dedicated non-player executive governance, solvency, and staff control dashboard.",
};

export default async function OwnerPage() {
  const { userId } = await auth();
  if (!userId) {
    redirect("/owner/sign-in");
  }

  return <ProtectedOwnerPortal />;
}
