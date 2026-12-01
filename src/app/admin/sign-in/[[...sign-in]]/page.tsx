import { Metadata } from "next";
import { PortalSignIn } from "@/components/auth/portal-sign-in";
import { NOINDEX_ROBOTS } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Admin Sign In",
  description: "Dedicated authentication for Abay Chess staff administrators.",
  robots: NOINDEX_ROBOTS,
};

export default function AdminSignInPage() {
  return <PortalSignIn portal="admin" />;
}
