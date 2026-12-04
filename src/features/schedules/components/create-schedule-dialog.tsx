"use client";

import * as React from "react";
import {
  AlertCircle,
  BellRing,
  CalendarClock,
  Clock,
  Loader2,
  Repeat,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useTranslation } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { createScheduleApi } from "../api/schedules.api";
import {
  buildCronFromPreset,
  describeCronExpression,
  formatLocalDateTimeToIso,
  SCHEDULE_TASK_MODES,
  SCHEDULE_TYPES,
  type CronPresetKind,
  type ScheduleItem,
  type ScheduleTaskMode,
  type ScheduleType,
} from "../schemas/schedule.schema";

export interface CreateScheduleDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (schedule: ScheduleItem) => void;
}

const DELAY_PRESETS = [
  { labelKey: "schedules.form.delays.m1", seconds: 60 },
  { labelKey: "schedules.form.delays.m5", seconds: 300 },
  { labelKey: "schedules.form.delays.m15", seconds: 900 },
  { labelKey: "schedules.form.delays.m30", seconds: 1800 },
  { labelKey: "schedules.form.delays.h1", seconds: 3600 },
] as const;

const TIMEZONES = [
  "Asia/Ho_Chi_Minh",
  "Asia/Singapore",
  "Asia/Tokyo",
  "UTC",
] as const;

function defaultDateTimeLocalValue(): string {
  const future = new Date(Date.now() + 30 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${future.getFullYear()}-${pad(future.getMonth() + 1)}-${pad(
    future.getDate(),
  )}T${pad(future.getHours())}:${pad(future.getMinutes())}`;
}

export function CreateScheduleDialog({
  open,
  onOpenChange,
  onCreated,
}: CreateScheduleDialogProps) {
  const { t, locale } = useTranslation();

  const [name, setName] = React.useState("");
  const [taskMode, setTaskMode] = React.useState<ScheduleTaskMode>(
    SCHEDULE_TASK_MODES.AGENT_PROMPT,
  );
  const [prompt, setPrompt] = React.useState("");
  const [scheduleType, setScheduleType] = React.useState<ScheduleType>(
    SCHEDULE_TYPES.CRON,
  );

  // ONCE fields
  const [onceMode, setOnceMode] = React.useState<"delay" | "datetime">("delay");
  const [delaySeconds, setDelaySeconds] = React.useState<number>(300);
  const [runAtLocal, setRunAtLocal] = React.useState<string>(() =>
    defaultDateTimeLocalValue(),
  );

  // CRON fields
  const [cronPreset, setCronPreset] = React.useState<CronPresetKind>("daily");
  const [cronTime, setCronTime] = React.useState("08:00");
  const [cronDow, setCronDow] = React.useState(1);
  const [cronDom, setCronDom] = React.useState(1);
  const [customCron, setCustomCron] = React.useState("0 8 * * *");
  const [maxRunsInput, setMaxRunsInput] = React.useState("");
  const [timezone, setTimezone] = React.useState("Asia/Ho_Chi_Minh");

  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const resetForm = React.useCallback(() => {
    setName("");
    setTaskMode(SCHEDULE_TASK_MODES.AGENT_PROMPT);
    setPrompt("");
    setScheduleType(SCHEDULE_TYPES.CRON);
    setOnceMode("delay");
    setDelaySeconds(300);
    setRunAtLocal(defaultDateTimeLocalValue());
    setCronPreset("daily");
    setCronTime("08:00");
    setCronDow(1);
    setCronDom(1);
    setCustomCron("0 8 * * *");
    setMaxRunsInput("");
    setTimezone("Asia/Ho_Chi_Minh");
    setErrorMsg(null);
  }, []);

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && !isSubmitting) {
      resetForm();
    }
    onOpenChange(nextOpen);
  };

  const generatedCron = React.useMemo(() => {
    const [hStr, mStr] = cronTime.split(":");
    return buildCronFromPreset(cronPreset, {
      hour: Number(hStr ?? 8),
      minute: Number(mStr ?? 0),
      dayOfWeek: cronDow,
      dayOfMonth: cronDom,
      customCron,
    });
  }, [cronPreset, cronTime, cronDow, cronDom, customCron]);

  const cronHumanDescription = React.useMemo(
    () => describeCronExpression(generatedCron, locale),
    [generatedCron, locale],
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const trimmedName = name.trim();
    const trimmedPrompt = prompt.trim();
    if (!trimmedName) {
      setErrorMsg(t("schedules.form.errors.nameRequired"));
      return;
    }
    if (!trimmedPrompt) {
      setErrorMsg(t("schedules.form.errors.promptRequired"));
      return;
    }

    let maxRuns: number | null = null;
    if (scheduleType === SCHEDULE_TYPES.CRON && maxRunsInput.trim()) {
      const parsed = Number.parseInt(maxRunsInput.trim(), 10);
      if (!Number.isInteger(parsed) || parsed < 1 || parsed > 1000) {
        setErrorMsg(t("schedules.form.errors.invalidMaxRuns"));
        return;
      }
      maxRuns = parsed;
    }

    let payloadDelaySeconds: number | null = null;
    let payloadRunAt: string | null = null;
    let payloadCron: string | null = null;

    if (scheduleType === SCHEDULE_TYPES.ONCE) {
      if (onceMode === "delay") {
        if (!Number.isInteger(delaySeconds) || delaySeconds < 30) {
          setErrorMsg(t("schedules.form.errors.minDelay"));
          return;
        }
        payloadDelaySeconds = delaySeconds;
      } else {
        const iso = formatLocalDateTimeToIso(runAtLocal);
        if (!iso) {
          setErrorMsg(t("schedules.form.errors.invalidRunAt"));
          return;
        }
        payloadRunAt = iso;
      }
    } else {
      if (!generatedCron || generatedCron.split(/\s+/).length !== 5) {
        setErrorMsg(t("schedules.form.errors.invalidCron"));
        return;
      }
      payloadCron = generatedCron;
    }

    setIsSubmitting(true);
    try {
      const created = await createScheduleApi({
        name: trimmedName,
        taskMode,
        prompt: trimmedPrompt,
        scheduleType,
        cronExpression: payloadCron,
        runAt: payloadRunAt,
        delaySeconds: payloadDelaySeconds,
        timezone,
        maxRuns,
      });
      toast.success(t("schedules.messages.created"));
      onCreated(created);
      resetForm();
      onOpenChange(false);
    } catch (err) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : t("schedules.form.errors.createFailed");
      setErrorMsg(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CalendarClock className="size-5 text-primary" />
            <span>{t("schedules.form.title")}</span>
          </DialogTitle>
          <DialogDescription>
            {t("schedules.form.description")}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          {errorMsg && (
            <Alert variant="destructive">
              <AlertCircle className="size-4" />
              <AlertTitle>{t("schedules.form.errorTitle")}</AlertTitle>
              <AlertDescription>{errorMsg}</AlertDescription>
            </Alert>
          )}

          {/* Task Mode selector */}
          <div className="space-y-2">
            <Label>{t("schedules.form.modeLabel")}</Label>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setTaskMode(SCHEDULE_TASK_MODES.AGENT_PROMPT)}
                className={cn(
                  "flex items-start gap-2.5 rounded-lg border p-3 text-left transition-all cursor-pointer",
                  taskMode === SCHEDULE_TASK_MODES.AGENT_PROMPT
                    ? "border-primary bg-primary/5 ring-1 ring-primary/30"
                    : "border-border hover:bg-muted/40",
                )}
              >
                <div className="mt-0.5 rounded-md bg-primary/10 p-1.5 text-primary shrink-0">
                  <Sparkles className="size-4" />
                </div>
                <div className="space-y-0.5">
                  <p className="text-xs font-semibold text-foreground">
                    {t("schedules.modes.AGENT_PROMPT")}
                  </p>
                  <p className="text-[11px] text-muted-foreground leading-snug">
                    {t("schedules.form.agentPromptDesc")}
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setTaskMode(SCHEDULE_TASK_MODES.REMINDER)}
                className={cn(
                  "flex items-start gap-2.5 rounded-lg border p-3 text-left transition-all cursor-pointer",
                  taskMode === SCHEDULE_TASK_MODES.REMINDER
                    ? "border-amber-500 bg-amber-500/5 ring-1 ring-amber-500/30"
                    : "border-border hover:bg-muted/40",
                )}
              >
                <div className="mt-0.5 rounded-md bg-amber-500/10 p-1.5 text-amber-600 dark:text-amber-400 shrink-0">
                  <BellRing className="size-4" />
                </div>
                <div className="space-y-0.5">
                  <p className="text-xs font-semibold text-foreground">
                    {t("schedules.modes.REMINDER")}
                  </p>
                  <p className="text-[11px] text-muted-foreground leading-snug">
                    {t("schedules.form.reminderDesc")}
                  </p>
                </div>
              </button>
            </div>
          </div>

          {/* Name */}
          <div className="space-y-1.5">
            <Label htmlFor="schedule-name">
              {t("schedules.form.nameLabel")}
            </Label>
            <Input
              id="schedule-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={200}
              placeholder={
                taskMode === SCHEDULE_TASK_MODES.REMINDER
                  ? t("schedules.form.reminderNamePlaceholder")
                  : t("schedules.form.namePlaceholder")
              }
            />
          </div>

          {/* Prompt / Reminder text */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="schedule-prompt">
                {taskMode === SCHEDULE_TASK_MODES.REMINDER
                  ? t("schedules.form.reminderContentLabel")
                  : t("schedules.form.promptLabel")}
              </Label>
              <span className="text-[11px] font-mono text-muted-foreground">
                {prompt.length}/1000
              </span>
            </div>
            <Textarea
              id="schedule-prompt"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              maxLength={1000}
              rows={3}
              placeholder={
                taskMode === SCHEDULE_TASK_MODES.REMINDER
                  ? t("schedules.form.reminderContentPlaceholder")
                  : t("schedules.form.promptPlaceholder")
              }
            />
          </div>

          {/* Schedule Type toggle */}
          <div className="space-y-2.5 rounded-lg border border-border/70 bg-muted/20 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <Label>{t("schedules.form.scheduleTypeLabel")}</Label>
              <div className="inline-flex rounded-md border border-border bg-background p-0.5">
                <button
                  type="button"
                  onClick={() => setScheduleType(SCHEDULE_TYPES.CRON)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer",
                    scheduleType === SCHEDULE_TYPES.CRON
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  <Repeat className="size-3.5" />
                  <span>{t("schedules.types.CRON")}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setScheduleType(SCHEDULE_TYPES.ONCE)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer",
                    scheduleType === SCHEDULE_TYPES.ONCE
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  <Clock className="size-3.5" />
                  <span>{t("schedules.types.ONCE")}</span>
                </button>
              </div>
            </div>

            {scheduleType === SCHEDULE_TYPES.ONCE ? (
              <div className="space-y-3 pt-1">
                <div className="flex gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant={onceMode === "delay" ? "secondary" : "ghost"}
                    onClick={() => setOnceMode("delay")}
                    className="h-7 text-xs cursor-pointer"
                  >
                    {t("schedules.form.onceDelayTab")}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={onceMode === "datetime" ? "secondary" : "ghost"}
                    onClick={() => setOnceMode("datetime")}
                    className="h-7 text-xs cursor-pointer"
                  >
                    {t("schedules.form.onceDatetimeTab")}
                  </Button>
                </div>

                {onceMode === "delay" ? (
                  <div className="space-y-2">
                    <div className="flex flex-wrap gap-1.5">
                      {DELAY_PRESETS.map((preset) => (
                        <Button
                          key={preset.seconds}
                          type="button"
                          size="sm"
                          variant={
                            delaySeconds === preset.seconds
                              ? "default"
                              : "outline"
                          }
                          onClick={() => setDelaySeconds(preset.seconds)}
                          className="h-7 text-xs cursor-pointer"
                        >
                          {t(preset.labelKey)}
                        </Button>
                      ))}
                    </div>
                    <div className="flex items-center gap-2">
                      <Label
                        htmlFor="delay-seconds"
                        className="text-xs text-muted-foreground shrink-0"
                      >
                        {t("schedules.form.customSecondsLabel")}
                      </Label>
                      <Input
                        id="delay-seconds"
                        type="number"
                        min={30}
                        max={2592000}
                        value={delaySeconds}
                        onChange={(e) =>
                          setDelaySeconds(
                            Number.parseInt(e.target.value || "30", 10),
                          )
                        }
                        className="h-8 w-32 text-xs font-mono"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <Label htmlFor="run-at-local" className="text-xs">
                      {t("schedules.form.runAtLabel")}
                    </Label>
                    <Input
                      id="run-at-local"
                      type="datetime-local"
                      value={runAtLocal}
                      onChange={(e) => setRunAtLocal(e.target.value)}
                      className="h-9 text-sm"
                    />
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-3 pt-1">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label className="text-xs">
                      {t("schedules.form.frequencyLabel")}
                    </Label>
                    <Select
                      value={cronPreset}
                      onValueChange={(v) => setCronPreset(v as CronPresetKind)}
                    >
                      <SelectTrigger className="h-9 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="daily">
                          {t("schedules.form.presets.daily")}
                        </SelectItem>
                        <SelectItem value="weekdays">
                          {t("schedules.form.presets.weekdays")}
                        </SelectItem>
                        <SelectItem value="weekly">
                          {t("schedules.form.presets.weekly")}
                        </SelectItem>
                        <SelectItem value="monthly">
                          {t("schedules.form.presets.monthly")}
                        </SelectItem>
                        <SelectItem value="hourly">
                          {t("schedules.form.presets.hourly")}
                        </SelectItem>
                        <SelectItem value="every30m">
                          {t("schedules.form.presets.every30m")}
                        </SelectItem>
                        <SelectItem value="every15m">
                          {t("schedules.form.presets.every15m")}
                        </SelectItem>
                        <SelectItem value="custom">
                          {t("schedules.form.presets.custom")}
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  {(cronPreset === "daily" ||
                    cronPreset === "weekdays" ||
                    cronPreset === "weekly" ||
                    cronPreset === "monthly") && (
                    <div className="space-y-1.5">
                      <Label htmlFor="cron-time" className="text-xs">
                        {t("schedules.form.timeLabel")}
                      </Label>
                      <Input
                        id="cron-time"
                        type="time"
                        value={cronTime}
                        onChange={(e) => setCronTime(e.target.value)}
                        className="h-9 text-xs font-mono"
                      />
                    </div>
                  )}

                  {cronPreset === "weekly" && (
                    <div className="space-y-1.5">
                      <Label className="text-xs">
                        {t("schedules.form.weekdayLabel")}
                      </Label>
                      <Select
                        value={String(cronDow)}
                        onValueChange={(v) => setCronDow(Number(v))}
                      >
                        <SelectTrigger className="h-9 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {[1, 2, 3, 4, 5, 6, 0].map((d) => (
                            <SelectItem key={d} value={String(d)}>
                              {t(`schedules.form.weekdays.${d}`)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  )}

                  {cronPreset === "monthly" && (
                    <div className="space-y-1.5">
                      <Label htmlFor="cron-dom" className="text-xs">
                        {t("schedules.form.dayOfMonthLabel")}
                      </Label>
                      <Input
                        id="cron-dom"
                        type="number"
                        min={1}
                        max={28}
                        value={cronDom}
                        onChange={(e) =>
                          setCronDom(Number.parseInt(e.target.value || "1", 10))
                        }
                        className="h-9 text-xs font-mono"
                      />
                    </div>
                  )}
                </div>

                {cronPreset === "custom" && (
                  <div className="space-y-1.5">
                    <Label htmlFor="custom-cron" className="text-xs">
                      {t("schedules.form.customCronLabel")}
                    </Label>
                    <Input
                      id="custom-cron"
                      value={customCron}
                      onChange={(e) => setCustomCron(e.target.value)}
                      placeholder="0 8 * * *"
                      className="h-9 font-mono text-xs"
                    />
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border/60 bg-background px-3 py-2 text-xs">
                  <span className="text-muted-foreground">
                    {cronHumanDescription}
                  </span>
                  <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] text-foreground">
                    {generatedCron}
                  </code>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 pt-1">
              <div className="space-y-1.5">
                <Label className="text-xs">
                  {t("schedules.form.timezoneLabel")}
                </Label>
                <Select value={timezone} onValueChange={setTimezone}>
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TIMEZONES.map((tz) => (
                      <SelectItem key={tz} value={tz}>
                        {tz}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {scheduleType === SCHEDULE_TYPES.CRON && (
                <div className="space-y-1.5">
                  <Label htmlFor="max-runs" className="text-xs">
                    {t("schedules.form.maxRunsLabel")}
                  </Label>
                  <Input
                    id="max-runs"
                    type="number"
                    min={1}
                    max={1000}
                    value={maxRunsInput}
                    onChange={(e) => setMaxRunsInput(e.target.value)}
                    placeholder={t("schedules.form.maxRunsPlaceholder")}
                    className="h-8 text-xs"
                  />
                </div>
              )}
            </div>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={isSubmitting}
              onClick={() => handleOpenChange(false)}
              className="cursor-pointer"
            >
              {t("schedules.actions.cancelDialog")}
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting}
              className="cursor-pointer"
            >
              {isSubmitting && <Loader2 className="size-4 mr-1.5 animate-spin" />}
              <span>{t("schedules.form.submit")}</span>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
