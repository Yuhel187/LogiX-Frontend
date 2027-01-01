"use client";

import * as React from "react";
import Link from "next/link";
import { AlertTriangle, Home, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useTranslation } from "@/lib/i18n";

export default function GlobalAppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const { t } = useTranslation();

  React.useEffect(() => {
    console.error("Application error occurred:", error);
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-6">
      <div className="flex max-w-md flex-col items-center rounded-2xl border border-border/80 bg-card p-8 text-center shadow-md">
        <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-destructive/10 text-destructive">
          <AlertTriangle className="h-7 w-7" />
        </div>
        <h1 className="text-xl font-bold text-foreground">
          {t("errors.workspaceTitle")}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          {t("errors.workspaceDesc")}
        </p>
        {error.digest ? (
          <p className="mt-2 rounded bg-muted px-2 py-1 font-mono text-[11px] text-muted-foreground">
            {t("errors.referenceCode")}: {error.digest}
          </p>
        ) : null}
        <div className="mt-6 flex w-full flex-wrap items-center justify-center gap-3">
          <Button
            variant="outline"
            onClick={() => reset()}
            className="min-w-32 flex-1 gap-2"
          >
            <RefreshCw className="h-4 w-4" />
            <span>{t("errors.retry")}</span>
          </Button>
          <Button asChild className="min-w-32 flex-1 gap-2">
            <Link href="/">
              <Home className="h-4 w-4" />
              <span>{t("errors.backHome")}</span>
            </Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
