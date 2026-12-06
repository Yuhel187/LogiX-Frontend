"use client";

import * as React from "react";
import {
  AlertCircle,
  Check,
  Copy,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { MarkdownContent } from "@/components/shared/markdown-content";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { isApiError } from "@/lib/api";
import { useTranslation } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { listScheduleRunsApi } from "../api/schedules.api";
import {
  describeCronExpression,
  SCHEDULE_STATUSES,
  SCHEDULE_TYPES,
  type ScheduleItem,
  type ScheduleRunItem,
} from "../schemas/schedule.schema";
import {
  ScheduleRunStatusBadge,
  ScheduleStatusBadge,
  ScheduleTaskModeBadge,
} from "./schedule-badges";

export interface ScheduleRunsSheetProps {
  schedule: ScheduleItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  canManage?: boolean;
  onPause: (schedule: ScheduleItem) => Promise<void>;
  onResume: (schedule: ScheduleItem) => Promise<void>;
  onRequestCancel: (schedule: ScheduleItem) => void;
  busyActionId: string | null;
}

function formatDateTime(iso: string | null | undefined, locale: string): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat(locale === "en" ? "en-US" : "vi-VN", {
    dateStyle: "short",
    timeStyle: "medium",
  }).format(date);
}

export function ScheduleRunsSheet({
  schedule,
  open,
  onOpenChange,
  canManage = false,
  onPause,
  onResume,
  onRequestCancel,
  busyActionId,
}: ScheduleRunsSheetProps) {
  const { t, locale } = useTranslation();

  const [runs, setRuns] = React.useState<ScheduleRunItem[]>([]);
  const [loadedKey, setLoadedKey] = React.useState<string>("");
  const [error, setError] = React.useState<string | null>(null);
  const [refreshNonce, setRefreshNonce] = React.useState(0);
  const [copiedThreadId, setCopiedThreadId] = React.useState(false);

  const activeKey =
    open && schedule ? `${schedule.scheduleId}:${refreshNonce}` : "";
  const isLoading = Boolean(activeKey && loadedKey !== activeKey);

  React.useEffect(() => {
    if (!activeKey || !schedule) return;
    const controller = new AbortController();

    void listScheduleRunsApi(schedule.scheduleId, 20, controller.signal)
      .then((res) => {
        if (controller.signal.aborted) return;
        setRuns(res.items);
        setError(null);
        setLoadedKey(activeKey);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setError(
          isApiError(err) && err.status === 403
            ? t("admin.errors.forbidden")
            : err instanceof Error && err.message
              ? err.message
              : t("schedules.runs.loadError"),
        );
        setLoadedKey(activeKey);
      });

    return () => controller.abort();
  }, [activeKey, schedule, t]);

  const handleCopyThread = async (threadId: string) => {
    try {
      await navigator.clipboard.writeText(threadId);
      setCopiedThreadId(true);
      setTimeout(() => setCopiedThreadId(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  if (!schedule) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="w-[92vw] sm:!max-w-4xl" />
      </Dialog>
    );
  }

  const isBusy = busyActionId === schedule.scheduleId;
  const canPause = canManage && schedule.status === SCHEDULE_STATUSES.ACTIVE;
  const canResume = canManage && schedule.status === SCHEDULE_STATUSES.PAUSED;
  const canCancel =
    canManage &&
    (schedule.status === SCHEDULE_STATUSES.ACTIVE ||
      schedule.status === SCHEDULE_STATUSES.PAUSED);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[92vw] sm:!max-w-4xl max-h-[88vh] overflow-y-auto p-6 space-y-5">
        <DialogHeader className="space-y-2 pr-8">
          <div className="flex flex-wrap items-center gap-2">
            <ScheduleStatusBadge status={schedule.status} />
            <ScheduleTaskModeBadge mode={schedule.taskMode} />
          </div>
          <DialogTitle className="text-xl font-semibold leading-snug break-words">
            {schedule.name}
          </DialogTitle>
          <DialogDescription className="text-xs">
            {schedule.scheduleType === SCHEDULE_TYPES.CRON
              ? `${describeCronExpression(schedule.cronExpression, locale)} (${schedule.cronExpression}) · ${schedule.timezone}`
              : `${t("schedules.types.ONCE")} · ${formatDateTime(schedule.runAt ?? schedule.nextRunAt, locale)} · ${schedule.timezone}`}
          </DialogDescription>
        </DialogHeader>

        {/* Prompt / Content box */}
        <div className="rounded-lg border border-border/60 bg-muted/30 p-4 space-y-1.5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            {t("schedules.runs.promptLabel")}
          </p>
          <MarkdownContent content={schedule.prompt} variant="default" />
        </div>

        {/* Summary stats (3 columns) */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3 text-xs">
          <div className="rounded-lg border border-border/60 p-3">
            <span className="text-muted-foreground block text-[11px] mb-0.5">
              {t("schedules.table.nextRun")}
            </span>
            <span className="font-medium text-foreground">
              {formatDateTime(schedule.nextRunAt, locale)}
            </span>
          </div>
          <div className="rounded-lg border border-border/60 p-3">
            <span className="text-muted-foreground block text-[11px] mb-0.5">
              {t("schedules.table.runCount")}
            </span>
            <span className="font-medium font-mono text-foreground">
              {schedule.maxRuns
                ? `${schedule.runCount}/${schedule.maxRuns}`
                : schedule.runCount}
            </span>
          </div>
          <div className="rounded-lg border border-border/60 p-3 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <span className="text-muted-foreground block text-[11px] mb-0.5">
                Thread ID
              </span>
              <span className="block truncate font-mono text-foreground">
                {schedule.dedicatedThreadId ?? "—"}
              </span>
            </div>
            {schedule.dedicatedThreadId && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() =>
                  void handleCopyThread(schedule.dedicatedThreadId!)
                }
                className="size-7 cursor-pointer shrink-0"
              >
                {copiedThreadId ? (
                  <Check className="size-3.5 text-emerald-500" />
                ) : (
                  <Copy className="size-3.5" />
                )}
              </Button>
            )}
          </div>
        </div>

        {/* Action bar */}
        <div className="flex flex-wrap items-center gap-2">
          {canPause && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isBusy}
              onClick={() => void onPause(schedule)}
              className="gap-1.5 cursor-pointer"
            >
              <Pause className="size-3.5" />
              <span>{t("schedules.actions.pause")}</span>
            </Button>
          )}
          {canResume && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isBusy}
              onClick={() => void onResume(schedule)}
              className="gap-1.5 cursor-pointer"
            >
              <Play className="size-3.5" />
              <span>{t("schedules.actions.resume")}</span>
            </Button>
          )}
          {canCancel && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isBusy}
              onClick={() => onRequestCancel(schedule)}
              className="gap-1.5 text-destructive hover:text-destructive cursor-pointer"
            >
              <Trash2 className="size-3.5" />
              <span>{t("schedules.actions.cancel")}</span>
            </Button>
          )}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={isLoading}
            onClick={() => setRefreshNonce((n) => n + 1)}
            className="ml-auto gap-1.5 cursor-pointer"
          >
            <RefreshCw className={cn("size-3.5", isLoading && "animate-spin")} />
            <span>{t("schedules.actions.refresh")}</span>
          </Button>
        </div>

        {/* Runs timeline */}
        <div className="space-y-3 pt-2 border-t border-border/60">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            {t("schedules.runs.historyTitle")} ({runs.length})
          </h3>

          {isLoading && runs.length === 0 ? (
            <div className="flex items-center justify-center gap-2 py-12 text-muted-foreground">
              <Loader2 className="size-4 animate-spin" />
              <span className="text-xs">{t("schedules.runs.loading")}</span>
            </div>
          ) : error ? (
            <Alert variant="destructive">
              <AlertCircle className="size-4" />
              <AlertTitle>{t("schedules.runs.loadErrorTitle")}</AlertTitle>
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : runs.length === 0 ? (
            <p className="text-xs text-muted-foreground py-8 text-center">
              {t("schedules.runs.empty")}
            </p>
          ) : (
            <div className="space-y-3">
              {runs.map((run) => (
                <div
                  key={run.id}
                  className="rounded-lg border border-border/70 bg-card p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <ScheduleRunStatusBadge status={run.status} />
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <span>{formatDateTime(run.startedAt, locale)}</span>
                      {run.latencyMs !== null && (
                        <span className="font-mono">
                          ({(run.latencyMs / 1000).toFixed(1)}s)
                        </span>
                      )}
                    </div>
                  </div>

                  {run.outputSummary && (
                    <div className="rounded-md bg-muted/25 p-3.5 border border-border/40">
                      <MarkdownContent
                        content={run.outputSummary}
                        variant="default"
                      />
                    </div>
                  )}

                  {(run.errorCode || run.errorMessageSanitized) && (
                    <div className="rounded-md bg-destructive/10 border border-destructive/20 p-3 text-xs text-destructive space-y-0.5">
                      {run.errorCode && (
                        <p className="font-mono font-semibold text-[11px]">
                          {run.errorCode}
                        </p>
                      )}
                      {run.errorMessageSanitized && (
                        <p className="text-xs">{run.errorMessageSanitized}</p>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
