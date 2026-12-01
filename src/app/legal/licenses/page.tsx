import { permanentRedirect } from "next/navigation";

export default function LicensesPage() {
  permanentRedirect("/legal#legal-attributions");
}
