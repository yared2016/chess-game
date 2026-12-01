import { Metadata } from "next";
import { PortalSignIn } from "@/components/auth/portal-sign-in";
import { NOINDEX_ROBOTS } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Owner Sign In",
  description: "Dedicated authentication for the Abay Chess platform owner.",
  robots: NOINDEX_ROBOTS,
};

export default function OwnerSignInPage() {
  return <PortalSignIn portal="owner" />;
}
