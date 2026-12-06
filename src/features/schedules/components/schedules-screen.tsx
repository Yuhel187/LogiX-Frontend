"use client";

import * as React from "react";
import {
  Activity,
  AlertTriangle,
  CalendarClock,
  History,
  Loader2,
  Pause,
  PauseCircle,
  Play,
  PlayCircle,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/shared/page-header";
import { PageShell } from "@/components/shared/page-shell";
import { StatCard } from "@/components/shared/stat-card";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { isApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useTranslation } from "@/lib/i18n";
import { stripMarkdown } from "@/lib/markdown";
import { cn } from "@/lib/utils";
import { AGENT_SCHEDULE_PERMISSIONS } from "../constants/schedule-permissions";
import {
  cancelScheduleApi,
  listSchedulesApi,
  pauseScheduleApi,
  resumeScheduleApi,
} from "../api/schedules.api";
import {
  describeCronExpression,
  SCHEDULE_STATUSES,
  SCHEDULE_TYPES,
  type ScheduleItem,
} from "../schemas/schedule.schema";
import { CreateScheduleDialog } from "./create-schedule-dialog";
import {
  ScheduleRunStatusBadge,
  ScheduleStatusBadge,
  ScheduleTaskModeBadge,
} from "./schedule-badges";
import { ScheduleRunsSheet } from "./schedule-runs-sheet";

type FilterTab = "ALL" | "ACTIVE" | "PAUSED" | "COMPLETED" | "INACTIVE";

function formatShortDateTime(
  iso: string | null | undefined,
  locale: string,
): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat(locale === "en" ? "en-US" : "vi-VN", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(date);
}

export function SchedulesScreen() {
  const { t, locale } = useTranslation();
  const { activeTenant, hasPermission } = useAuth();
  const tenantId = activeTenant?.id ?? "";
  const canManage = hasPermission(AGENT_SCHEDULE_PERMISSIONS.MANAGE);

  const [items, setItems] = React.useState<ScheduleItem[]>([]);
  const [loadedScopeKey, setLoadedScopeKey] = React.useState<string>("");
  const [error, setError] = React.useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = React.useState(0);

  const [filterTab, setFilterTab] = React.useState<FilterTab>("ALL");
  const [searchQuery, setSearchQuery] = React.useState("");
  const [createOpen, setCreateOpen] = React.useState(false);
  const [selectedScheduleId, setSelectedScheduleId] = React.useState<
    string | null
  >(null);
  const [runsOpen, setRunsOpen] = React.useState(false);
  const [cancelTarget, setCancelTarget] = React.useState<ScheduleItem | null>(
    null,
  );
  const [busyActionId, setBusyActionId] = React.useState<string | null>(null);

  const scopeKey = tenantId ? `${tenantId}:${reloadNonce}` : "";
  const isLoading = Boolean(scopeKey && loadedScopeKey !== scopeKey);

  React.useEffect(() => {
    if (!scopeKey) return;
    const controller = new AbortController();

    void listSchedulesApi({ limit: 100 }, controller.signal)
      .then((res) => {
        if (controller.signal.aborted) return;
        setItems(res.items);
        setError(null);
        setLoadedScopeKey(scopeKey);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setError(
          isApiError(err) && err.status === 403
            ? t("admin.errors.forbidden")
            : err instanceof Error && err.message
              ? err.message
              : t("schedules.errors.loadFailed"),
        );
        setLoadedScopeKey(scopeKey);
      });

    return () => controller.abort();
  }, [scopeKey, t]);

  const effectiveItems = React.useMemo(
    () => (tenantId ? items : []),
    [tenantId, items],
  );

  const selectedSchedule = React.useMemo(
    () =>
      selectedScheduleId
        ? effectiveItems.find((s) => s.scheduleId === selectedScheduleId) ??
          null
        : null,
    [effectiveItems, selectedScheduleId],
  );

  const stats = React.useMemo(() => {
    let active = 0;
    let paused = 0;
    let totalRuns = 0;
    for (const item of effectiveItems) {
      if (item.status === SCHEDULE_STATUSES.ACTIVE) active += 1;
      else if (item.status === SCHEDULE_STATUSES.PAUSED) paused += 1;
      totalRuns += item.runCount;
    }
    return { active, paused, totalRuns };
  }, [effectiveItems]);

  const filteredItems = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return effectiveItems.filter((item) => {
      if (filterTab === "ACTIVE" && item.status !== SCHEDULE_STATUSES.ACTIVE) {
        return false;
      }
      if (filterTab === "PAUSED" && item.status !== SCHEDULE_STATUSES.PAUSED) {
        return false;
      }
      if (
        filterTab === "COMPLETED" &&
        item.status !== SCHEDULE_STATUSES.COMPLETED
      ) {
        return false;
      }
      if (
        filterTab === "INACTIVE" &&
        item.status !== SCHEDULE_STATUSES.CANCELED &&
        item.status !== SCHEDULE_STATUSES.DISABLED
      ) {
        return false;
      }
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.prompt.toLowerCase().includes(q) ||
        (item.cronExpression ?? "").toLowerCase().includes(q)
      );
    });
  }, [effectiveItems, filterTab, searchQuery]);

  const upsertItem = (updated: ScheduleItem) => {
    setItems((prev) => {
      const exists = prev.some((s) => s.scheduleId === updated.scheduleId);
      if (!exists) return [updated, ...prev];
      return prev.map((s) =>
        s.scheduleId === updated.scheduleId ? updated : s,
      );
    });
  };

  const handlePause = async (item: ScheduleItem) => {
    setBusyActionId(item.scheduleId);
    try {
      const updated = await pauseScheduleApi(item.scheduleId, item.version);
      upsertItem(updated);
      toast.success(t("schedules.messages.paused"));
    } catch (err) {
      toast.error(
        err instanceof Error && err.message
          ? err.message
          : t("schedules.errors.actionFailed"),
      );
    } finally {
      setBusyActionId(null);
    }
  };

  const handleResume = async (item: ScheduleItem) => {
    setBusyActionId(item.scheduleId);
    try {
      const updated = await resumeScheduleApi(item.scheduleId, item.version);
      upsertItem(updated);
      toast.success(t("schedules.messages.resumed"));
    } catch (err) {
      toast.error(
        err instanceof Error && err.message
          ? err.message
          : t("schedules.errors.actionFailed"),
      );
    } finally {
      setBusyActionId(null);
    }
  };

  const handleConfirmCancel = async () => {
    if (!cancelTarget) return;
    const target = cancelTarget;
    setBusyActionId(target.scheduleId);
    try {
      const updated = await cancelScheduleApi(
        target.scheduleId,
        target.version,
      );
      upsertItem(updated);
      toast.success(t("schedules.messages.canceled"));
      setCancelTarget(null);
    } catch (err) {
      toast.error(
        err instanceof Error && err.message
          ? err.message
          : t("schedules.errors.actionFailed"),
      );
    } finally {
      setBusyActionId(null);
    }
  };

  const openRunsSheet = (item: ScheduleItem) => {
    setSelectedScheduleId(item.scheduleId);
    setRunsOpen(true);
  };

  return (
    <PageShell>
      <PageHeader
        title={t("schedules.pageTitle")}
        description={t("schedules.pageDescription")}
        actions={
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setReloadNonce((n) => n + 1)}
              disabled={isLoading}
              className="gap-1.5 cursor-pointer"
            >
              <RefreshCw
                className={cn("size-4", isLoading && "animate-spin")}
              />
              <span>{t("schedules.actions.refresh")}</span>
            </Button>
            {canManage ? (
              <Button
                type="button"
                size="sm"
                onClick={() => setCreateOpen(true)}
                className="gap-1.5 cursor-pointer"
              >
                <Plus className="size-4" />
                <span>{t("schedules.actions.create")}</span>
              </Button>
            ) : null}
          </>
        }
      />

      {/* Summary Stats */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          title={t("schedules.stats.active")}
          value={stats.active}
          description={t("schedules.stats.activeDesc")}
          icon={PlayCircle}
          accentColor="emerald"
        />
        <StatCard
          title={t("schedules.stats.paused")}
          value={stats.paused}
          description={t("schedules.stats.pausedDesc")}
          icon={PauseCircle}
          accentColor="amber"
        />
        <StatCard
          title={t("schedules.stats.totalRuns")}
          value={stats.totalRuns}
          description={t("schedules.stats.totalRunsDesc")}
          icon={Activity}
          accentColor="blue"
        />
      </div>

      {/* Filters & Search */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex flex-wrap items-center rounded-lg border border-border bg-muted/40 p-1 w-fit gap-0.5">
          {(
            [
              { id: "ALL", label: t("schedules.tabs.all") },
              { id: "ACTIVE", label: t("schedules.tabs.active") },
              { id: "PAUSED", label: t("schedules.tabs.paused") },
              { id: "COMPLETED", label: t("schedules.tabs.completed") },
              { id: "INACTIVE", label: t("schedules.tabs.inactive") },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterTab(tab.id)}
              className={cn(
                "rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                filterTab === tab.id
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t("schedules.searchPlaceholder")}
            className="pl-9 h-9 text-sm"
          />
        </div>
      </div>

      {/* Schedules Table */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">{t("schedules.listTitle")}</CardTitle>
          <CardDescription>{t("schedules.listSubtitle")}</CardDescription>
        </CardHeader>

        <CardContent className="p-0">
          {isLoading && filteredItems.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 py-16 text-muted-foreground">
              <Loader2 className="size-5 animate-spin" />
              <span className="text-xs">{t("schedules.loading")}</span>
            </div>
          ) : error && filteredItems.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-3 py-14 px-6 text-center">
              <AlertTriangle className="size-6 text-destructive" />
              <p className="text-sm text-muted-foreground">{error}</p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setReloadNonce((n) => n + 1)}
              >
                {t("schedules.actions.retry")}
              </Button>
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-3 py-16 px-6 text-center">
              <CalendarClock className="size-8 text-muted-foreground/45" />
              <div className="space-y-1">
                <p className="text-sm font-medium text-foreground">
                  {t("schedules.emptyTitle")}
                </p>
                <p className="text-xs text-muted-foreground max-w-md">
                  {t("schedules.emptyDesc")}
                </p>
              </div>
              {canManage ? (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setCreateOpen(true)}
                  className="gap-1.5 cursor-pointer"
                >
                  <Plus className="size-4" />
                  <span>{t("schedules.actions.create")}</span>
                </Button>
              ) : null}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="min-w-[240px]">
                      {t("schedules.table.name")}
                    </TableHead>
                    <TableHead>{t("schedules.table.mode")}</TableHead>
                    <TableHead className="min-w-[180px]">
                      {t("schedules.table.timing")}
                    </TableHead>
                    <TableHead>{t("schedules.table.nextRun")}</TableHead>
                    <TableHead>{t("schedules.table.lastRun")}</TableHead>
                    <TableHead>{t("schedules.table.status")}</TableHead>
                    <TableHead className="text-right">
                      {t("schedules.table.actions")}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredItems.map((item) => {
                    const isBusy = busyActionId === item.scheduleId;
                    const canPause = item.status === SCHEDULE_STATUSES.ACTIVE;
                    const canResume = item.status === SCHEDULE_STATUSES.PAUSED;
                    const canCancel =
                      item.status === SCHEDULE_STATUSES.ACTIVE ||
                      item.status === SCHEDULE_STATUSES.PAUSED;

                    return (
                      <TableRow
                        key={item.scheduleId}
                        className="cursor-pointer hover:bg-muted/40"
                        onClick={() => openRunsSheet(item)}
                      >
                        <TableCell>
                          <div className="space-y-0.5 max-w-[320px]">
                            <p className="font-medium text-sm text-foreground truncate">
                              {item.name}
                            </p>
                            <p className="text-xs text-muted-foreground line-clamp-1">
                              {stripMarkdown(item.prompt)}
                            </p>
                          </div>
                        </TableCell>
                        <TableCell>
                          <ScheduleTaskModeBadge mode={item.taskMode} />
                        </TableCell>
                        <TableCell>
                          {item.scheduleType === SCHEDULE_TYPES.CRON ? (
                            <div className="space-y-0.5">
                              <p className="text-xs font-medium text-foreground">
                                {describeCronExpression(
                                  item.cronExpression,
                                  locale,
                                )}
                              </p>
                              <code className="text-[10px] font-mono text-muted-foreground">
                                {item.cronExpression}
                              </code>
                            </div>
                          ) : (
                            <span className="text-xs text-foreground">
                              {t("schedules.types.ONCE")}
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="text-xs text-foreground whitespace-nowrap">
                          {formatShortDateTime(item.nextRunAt, locale)}
                        </TableCell>
                        <TableCell>
                          {item.lastRunAt ? (
                            <div className="space-y-1">
                              <span className="block text-xs text-muted-foreground whitespace-nowrap">
                                {formatShortDateTime(item.lastRunAt, locale)}
                              </span>
                              {item.lastRunStatus && (
                                <ScheduleRunStatusBadge
                                  status={item.lastRunStatus}
                                  className="text-[10px]"
                                />
                              )}
                            </div>
                          ) : (
                            <span className="text-xs text-muted-foreground">
                              —
                            </span>
                          )}
                        </TableCell>
                        <TableCell>
                          <div className="space-y-1">
                            <ScheduleStatusBadge status={item.status} />
                            <p className="text-[11px] font-mono text-muted-foreground">
                              {item.maxRuns
                                ? `${item.runCount}/${item.maxRuns}`
                                : t("schedules.table.runsLabel", {
                                    count: item.runCount,
                                  })}
                            </p>
                          </div>
                        </TableCell>
                        <TableCell
                          className="text-right"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="inline-flex items-center justify-end gap-1">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              onClick={() => openRunsSheet(item)}
                              title={t("schedules.actions.viewRuns")}
                              className="size-8 cursor-pointer"
                            >
                              <History className="size-4" />
                            </Button>
                            {canManage && canPause && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                disabled={isBusy}
                                onClick={() => void handlePause(item)}
                                title={t("schedules.actions.pause")}
                                className="size-8 cursor-pointer"
                              >
                                <Pause className="size-4" />
                              </Button>
                            )}
                            {canManage && canResume && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                disabled={isBusy}
                                onClick={() => void handleResume(item)}
                                title={t("schedules.actions.resume")}
                                className="size-8 cursor-pointer"
                              >
                                <Play className="size-4" />
                              </Button>
                            )}
                            {canManage && canCancel && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                disabled={isBusy}
                                onClick={() => setCancelTarget(item)}
                                title={t("schedules.actions.cancel")}
                                className="size-8 text-destructive hover:text-destructive cursor-pointer"
                              >
                                <Trash2 className="size-4" />
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <CreateScheduleDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        onCreated={upsertItem}
      />

      <ScheduleRunsSheet
        schedule={selectedSchedule}
        open={runsOpen}
        onOpenChange={setRunsOpen}
        canManage={canManage}
        onPause={handlePause}
        onResume={handleResume}
        onRequestCancel={(sched) => setCancelTarget(sched)}
        busyActionId={busyActionId}
      />

      <AlertDialog
        open={cancelTarget !== null}
        onOpenChange={(next) => {
          if (!next) setCancelTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t("schedules.cancelDialog.title")}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t("schedules.cancelDialog.description", {
                name: cancelTarget?.name ?? "",
              })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busyActionId !== null}>
              {t("schedules.actions.cancelDialog")}
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={busyActionId !== null}
              onClick={(e) => {
                e.preventDefault();
                void handleConfirmCancel();
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {busyActionId !== null && (
                <Loader2 className="size-4 mr-1.5 animate-spin" />
              )}
              <span>{t("schedules.cancelDialog.confirm")}</span>
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </PageShell>
  );
}
