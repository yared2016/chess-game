// src/app/(protected)/play/page.tsx
import { ModePicker } from "@/components/play/mode-picker";

export const dynamic = "force-dynamic";

export default function PlayPage() {
  return <ModePicker />;
}
