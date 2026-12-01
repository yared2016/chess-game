"use client";

import Link from "next/link";
import { useAuth } from "@clerk/nextjs";
import { cn, focusRing } from "@/lib/ui";

export function FooterAuthLinks() {
  const { isLoaded, isSignedIn } = useAuth();

  if (!isLoaded || isSignedIn) {
    return null;
  }

  return (
    <div className="flex flex-wrap gap-3 pt-1 text-xs font-semibold">
      <Link
        href="/sign-up"
        prefetch={false}
        className={cn("text-primary hover:underline underline-offset-4", focusRing)}
      >
        Create free account
      </Link>
      <span aria-hidden className="text-muted-foreground/50">·</span>
      <Link
        href="/sign-in"
        prefetch={false}
        className={cn("text-muted-foreground hover:text-foreground", focusRing)}
      >
        Sign in
      </Link>
    </div>
  );
}
