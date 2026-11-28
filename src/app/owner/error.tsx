"use client";

import { useEffect } from "react";
import Link from "next/link";
import { Crown, RefreshCw, LogIn } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";

export default function OwnerPortalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[owner-portal-error]", error);
  }, [error]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-background px-4">
      <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 text-center space-y-4">
        <div className="mx-auto flex size-12 items-center justify-center rounded-xl bg-amber-500/10 text-amber-500">
          <Crown className="size-6" />
        </div>
        <div className="space-y-1">
          <h1 className="text-lg font-bold">Owner Dashboard Error</h1>
          <p className="text-xs text-muted-foreground font-mono break-all">
            {error?.message || "Unexpected governance error"}
          </p>
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          <Button size="sm" onClick={reset} className="gap-1.5">
            <RefreshCw className="size-3.5" /> Retry
          </Button>
          <Link href="/owner/sign-in" className={buttonVariants({ variant: "outline", size: "sm" })}>
            <LogIn className="size-3.5 mr-1.5" /> Owner Sign In
          </Link>
        </div>
      </div>
    </div>
  );
}
