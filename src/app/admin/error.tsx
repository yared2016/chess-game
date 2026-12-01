"use client";

import { useEffect } from "react";
import { ShieldAlert, RefreshCw, LogIn } from "lucide-react";
import { Button } from "@/components/ui/button";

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

  const handleRetry = () => {
    reset();
    if (typeof window !== "undefined") {
      window.location.reload();
    }
  };

  const handleGoSignIn = () => {
    if (typeof window !== "undefined") {
      window.location.assign("/admin/sign-in");
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-background px-4">
      <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 text-center space-y-4">
        <div className="mx-auto flex size-12 items-center justify-center rounded-xl bg-destructive/10 text-destructive">
          <ShieldAlert className="size-6" />
        </div>
        <div className="space-y-1">
          <h1 className="text-lg font-bold">Admin Console Error</h1>
          <p className="text-xs text-muted-foreground font-mono break-all">
            {process.env.NODE_ENV === "development"
              ? error?.message || "Unexpected administrative error"
              : error?.digest
                ? `Unexpected administrative error (Ref: ${error.digest})`
                : "Unexpected administrative error"}
          </p>
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          <Button size="sm" onClick={handleRetry} className="gap-1.5">
            <RefreshCw className="size-3.5" /> Reload Page
          </Button>
          <Button size="sm" variant="outline" onClick={handleGoSignIn} className="gap-1.5">
            <LogIn className="size-3.5" /> Admin Sign In
          </Button>
        </div>
      </div>
    </div>
  );
}
