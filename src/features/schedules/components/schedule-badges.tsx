"use client";

import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Loader2,
  PauseCircle,
  PlayCircle,
  Slash,
  XCircle,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { useTranslation } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import {
  SCHEDULE_RUN_STATUSES,
  SCHEDULE_STATUSES,
  SCHEDULE_TASK_MODES,
  type ScheduleRunStatus,
  type ScheduleStatus,
  type ScheduleTaskMode,
} from "../schemas/schedule.schema";

export function ScheduleStatusBadge({ status }: { status: ScheduleStatus }) {
  const { t } = useTranslation();

  switch (status) {
    case SCHEDULE_STATUSES.ACTIVE:
      return (
        <Badge
          variant="outline"
          className="gap-1 border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
        >
          <PlayCircle className="size-3" />
          <span>{t("schedules.statuses.ACTIVE")}</span>
        </Badge>
      );
    case SCHEDULE_STATUSES.PAUSED:
      return (
        <Badge
          variant="outline"
          className="gap-1 border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-400"
        >
          <PauseCircle className="size-3" />
          <span>{t("schedules.statuses.PAUSED")}</span>
        </Badge>
      );
    case SCHEDULE_STATUSES.COMPLETED:
      return (
        <Badge
          variant="outline"
          className="gap-1 border-blue-500/35 bg-blue-500/10 text-blue-700 dark:text-blue-400"
        >
          <CheckCircle2 className="size-3" />
          <span>{t("schedules.statuses.COMPLETED")}</span>
        </Badge>
      );
    case SCHEDULE_STATUSES.DISABLED:
      return (
        <Badge variant="destructive" className="gap-1">
          <AlertTriangle className="size-3" />
          <span>{t("schedules.statuses.DISABLED")}</span>
        </Badge>
      );
    case SCHEDULE_STATUSES.CANCELED:
    default:
      return (
        <Badge variant="secondary" className="gap-1 text-muted-foreground">
          <Slash className="size-3" />
          <span>{t("schedules.statuses.CANCELED")}</span>
        </Badge>
      );
  }
}

export function ScheduleTaskModeBadge({ mode }: { mode: ScheduleTaskMode }) {
  const { t } = useTranslation();

  if (mode === SCHEDULE_TASK_MODES.REMINDER) {
    return (
      <Badge
        variant="outline"
        className="rounded-md px-2.5 py-1 text-[11px] font-medium tracking-tight leading-none border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400"
      >
        {t("schedules.modes.REMINDER")}
      </Badge>
    );
  }

  return (
    <Badge
      variant="outline"
      className="rounded-md px-2.5 py-1 text-[11px] font-medium tracking-tight leading-none border-primary/25 bg-primary/10 text-primary"
    >
      {t("schedules.modes.AGENT_PROMPT")}
    </Badge>
  );
}

export function ScheduleRunStatusBadge({
  status,
  className,
}: {
  status: ScheduleRunStatus | string;
  className?: string;
}) {
  const { t } = useTranslation();

  switch (status) {
    case SCHEDULE_RUN_STATUSES.SUCCEEDED:
      return (
        <Badge
          variant="outline"
          className={cn(
            "gap-1 border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
            className,
          )}
        >
          <CheckCircle2 className="size-3" />
          <span>{t("schedules.runStatuses.SUCCEEDED")}</span>
        </Badge>
      );
    case SCHEDULE_RUN_STATUSES.RUNNING:
      return (
        <Badge
          variant="outline"
          className={cn(
            "gap-1 border-blue-500/35 bg-blue-500/10 text-blue-700 dark:text-blue-400",
            className,
          )}
        >
          <Loader2 className="size-3 animate-spin" />
          <span>{t("schedules.runStatuses.RUNNING")}</span>
        </Badge>
      );
    case SCHEDULE_RUN_STATUSES.TIMED_OUT:
      return (
        <Badge
          variant="outline"
          className={cn(
            "gap-1 border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-400",
            className,
          )}
        >
          <Clock className="size-3" />
          <span>{t("schedules.runStatuses.TIMED_OUT")}</span>
        </Badge>
      );
    case SCHEDULE_RUN_STATUSES.FAILED:
    default:
      return (
        <Badge variant="destructive" className={cn("gap-1", className)}>
          <XCircle className="size-3" />
          <span>{t("schedules.runStatuses.FAILED")}</span>
        </Badge>
      );
  }
}
