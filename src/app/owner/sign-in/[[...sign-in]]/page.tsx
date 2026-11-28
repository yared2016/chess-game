import { Metadata } from "next";
import { PortalSignIn } from "@/components/auth/portal-sign-in";

export const metadata: Metadata = {
  title: "Owner Sign In | Abay Chess",
  description: "Dedicated authentication for the Abay Chess platform owner.",
};

export default function OwnerSignInPage() {
  return <PortalSignIn portal="owner" />;
}
