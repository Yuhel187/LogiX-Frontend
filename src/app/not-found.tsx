"use client";

import Link from "next/link";
import { FileQuestion, Home } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useTranslation } from "@/lib/i18n";

export default function RootNotFound() {
  const { t } = useTranslation();

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-6">
      <div className="flex max-w-md flex-col items-center rounded-2xl border border-border/80 bg-card p-8 text-center shadow-md">
        <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
          <FileQuestion className="h-7 w-7" />
        </div>
        <span className="text-4xl font-extrabold tracking-tight text-primary">
          404
        </span>
        <h1 className="mt-2 text-xl font-bold text-foreground">
          {t("errors.notFoundTitle")}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          {t("errors.notFoundDesc")}
        </p>
        <div className="mt-6 flex w-full items-center justify-center">
          <Button asChild className="gap-2">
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
