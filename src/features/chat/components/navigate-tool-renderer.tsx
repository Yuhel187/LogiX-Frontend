"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ArrowUpRight, CheckCircle2, Loader2 } from "lucide-react";
import { z } from "zod";

export const NAVIGATE_UI_PARAMS_SCHEMA = z.object({
  path: z.string(),
  label: z.string().optional(),
  reason: z.string().optional(),
});

export type NavigateUIParams = z.infer<typeof NAVIGATE_UI_PARAMS_SCHEMA>;

export function isSafeInternalPath(path: unknown): path is string {
  if (typeof path !== "string") return false;
  const trimmed = path.trim();
  if (!trimmed || !trimmed.startsWith("/")) return false;
  if (trimmed.startsWith("//") || trimmed.includes("..") || trimmed.includes(":")) {
    return false;
  }
  return true;
}

function parseNavigationResult(result: unknown): {
  status?: string;
  path?: string;
  label?: string;
} | null {
  if (typeof result === "string") {
    try {
      const parsed: unknown = JSON.parse(result);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed as { status?: string; path?: string; label?: string };
      }
    } catch {
      return null;
    }
    return null;
  }
  if (result && typeof result === "object" && !Array.isArray(result)) {
    return result as { status?: string; path?: string; label?: string };
  }
  return null;
}

export interface NavigateToolCardProps {
  parameters: Partial<NavigateUIParams>;
  status: "inProgress" | "executing" | "complete";
  result: string | undefined;
  autoNavigate: boolean;
}

export function NavigateToolCard({
  parameters,
  status,
  result,
  autoNavigate,
}: NavigateToolCardProps) {
  const router = useRouter();
  const initialStatusRef = React.useRef(status);
  const navigatedRef = React.useRef(false);

  const parsedResult =
    status === "complete" ? parseNavigationResult(result) : null;
  const isRejectedResult =
    parsedResult !== null &&
    typeof parsedResult.status === "string" &&
    parsedResult.status !== "navigate";

  const candidatePath =
    (typeof parsedResult?.path === "string" ? parsedResult.path : undefined) ??
    parameters.path;
  const safePath = isSafeInternalPath(candidatePath)
    ? candidatePath.trim()
    : null;

  const displayLabel =
    (typeof parsedResult?.label === "string" && parsedResult.label.trim()) ||
    (typeof parameters.label === "string" && parameters.label.trim()) ||
    safePath ||
    "";

  React.useEffect(() => {
    if (
      !autoNavigate ||
      isRejectedResult ||
      status !== "complete" ||
      initialStatusRef.current === "complete" ||
      navigatedRef.current ||
      !safePath
    ) {
      return;
    }
    navigatedRef.current = true;
    router.push(safePath);
  }, [autoNavigate, isRejectedResult, router, safePath, status]);

  if (isRejectedResult) {
    return null;
  }

  if (status !== "complete") {
    return (
      <div className="my-1.5 flex items-center gap-2 rounded-lg border border-border/80 bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
        <Loader2 className="size-3.5 shrink-0 animate-spin text-primary" />
        <span className="truncate">
          Đang chuyển đến{" "}
          <span className="font-medium text-foreground">
            {displayLabel || "trang đích"}
          </span>
          …
        </span>
      </div>
    );
  }

  if (!safePath) {
    return null;
  }

  const didAutoNavigate =
    autoNavigate && initialStatusRef.current !== "complete";

  return (
    <div className="my-1.5 flex items-center justify-between gap-2 rounded-lg border border-primary/25 bg-primary/5 px-3 py-2 text-xs">
      <div className="flex min-w-0 items-center gap-2">
        <CheckCircle2 className="size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
        <span className="truncate text-foreground">
          {didAutoNavigate ? "Đã mở " : ""}
          <span className="font-semibold">{displayLabel}</span>
          {displayLabel !== safePath ? (
            <span className="ml-1.5 font-mono text-[11px] text-muted-foreground">
              {safePath}
            </span>
          ) : null}
        </span>
      </div>
      <button
        type="button"
        onClick={() => router.push(safePath)}
        className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md border border-primary/30 bg-background px-2.5 py-1 text-[11px] font-semibold text-primary transition-colors hover:bg-primary/10"
      >
        <span>{didAutoNavigate ? "Mở lại" : "Mở trang"}</span>
        <ArrowUpRight className="size-3" />
      </button>
    </div>
  );
}
