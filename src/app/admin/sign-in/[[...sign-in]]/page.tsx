import { Metadata } from "next";
import { PortalSignIn } from "@/components/auth/portal-sign-in";

export const metadata: Metadata = {
  title: "Admin Sign In | Abay Chess",
  description: "Dedicated authentication for Abay Chess staff administrators.",
};

export default function AdminSignInPage() {
  return <PortalSignIn portal="admin" />;
}
