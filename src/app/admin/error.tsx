"use client";

import { useEffect } from "react";
import Link from "next/link";
import { ShieldAlert, RefreshCw, LogIn } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";

export default function AdminPortalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[admin-portal-error]", error);
  }, [error]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-background px-4">
      <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 text-center space-y-4">
        <div className="mx-auto flex size-12 items-center justify-center rounded-xl bg-destructive/10 text-destructive">
          <ShieldAlert className="size-6" />
        </div>
        <div className="space-y-1">
          <h1 className="text-lg font-bold">Admin Console Error</h1>
          <p className="text-xs text-muted-foreground font-mono break-all">
            {error?.message || "Unexpected administrative error"}
          </p>
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          <Button size="sm" onClick={reset} className="gap-1.5">
            <RefreshCw className="size-3.5" /> Retry
          </Button>
          <Link href="/admin/sign-in" className={buttonVariants({ variant: "outline", size: "sm" })}>
            <LogIn className="size-3.5 mr-1.5" /> Admin Sign In
          </Link>
        </div>
      </div>
    </div>
  );
}
