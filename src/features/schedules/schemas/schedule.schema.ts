import { z } from "zod";

export const SCHEDULE_STATUSES = {
  ACTIVE: "ACTIVE",
  PAUSED: "PAUSED",
  COMPLETED: "COMPLETED",
  CANCELED: "CANCELED",
  DISABLED: "DISABLED",
} as const;

export type ScheduleStatus =
  (typeof SCHEDULE_STATUSES)[keyof typeof SCHEDULE_STATUSES];

export const SCHEDULE_TASK_MODES = {
  AGENT_PROMPT: "AGENT_PROMPT",
  REMINDER: "REMINDER",
} as const;

export type ScheduleTaskMode =
  (typeof SCHEDULE_TASK_MODES)[keyof typeof SCHEDULE_TASK_MODES];

export const SCHEDULE_TYPES = {
  ONCE: "ONCE",
  CRON: "CRON",
} as const;

export type ScheduleType =
  (typeof SCHEDULE_TYPES)[keyof typeof SCHEDULE_TYPES];

export const SCHEDULE_RUN_STATUSES = {
  RUNNING: "RUNNING",
  SUCCEEDED: "SUCCEEDED",
  FAILED: "FAILED",
  TIMED_OUT: "TIMED_OUT",
} as const;

export type ScheduleRunStatus =
  (typeof SCHEDULE_RUN_STATUSES)[keyof typeof SCHEDULE_RUN_STATUSES];

export const scheduleItemSchema = z.object({
  scheduleId: z.string().uuid(),
  tenantId: z.string().uuid(),
  userId: z.string().uuid(),
  name: z.string(),
  taskMode: z.enum(["AGENT_PROMPT", "REMINDER"]),
  prompt: z.string(),
  scheduleType: z.enum(["ONCE", "CRON"]),
  cronExpression: z.string().nullable().optional().default(null),
  runAt: z.string().nullable().optional().default(null),
  timezone: z.string(),
  status: z.enum(["ACTIVE", "PAUSED", "COMPLETED", "CANCELED", "DISABLED"]),
  nextRunAt: z.string().nullable().optional().default(null),
  lastRunAt: z.string().nullable().optional().default(null),
  lastRunStatus: z.string().nullable().optional().default(null),
  lastErrorCode: z.string().nullable().optional().default(null),
  runCount: z.number().int().nonnegative(),
  maxRuns: z.number().int().positive().nullable().optional().default(null),
  consecutiveFailures: z.number().int().nonnegative(),
  dedicatedThreadId: z.string().nullable().optional().default(null),
  version: z.number().int().positive(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type ScheduleItem = z.infer<typeof scheduleItemSchema>;

export const scheduleListResponseSchema = z.object({
  items: z.array(scheduleItemSchema),
  total: z.number().int().nonnegative(),
});

export type ScheduleListResponse = z.infer<typeof scheduleListResponseSchema>;

export const scheduleRunItemSchema = z.object({
  id: z.string().uuid(),
  scheduleId: z.string().uuid(),
  scheduledFor: z.string(),
  status: z.enum(["RUNNING", "SUCCEEDED", "FAILED", "TIMED_OUT"]),
  executionId: z.string().nullable().optional().default(null),
  threadId: z.string().nullable().optional().default(null),
  outputSummary: z.string().nullable().optional().default(null),
  errorCode: z.string().nullable().optional().default(null),
  errorMessageSanitized: z.string().nullable().optional().default(null),
  startedAt: z.string(),
  finishedAt: z.string().nullable().optional().default(null),
  latencyMs: z.number().int().nonnegative().nullable().optional().default(null),
});

export type ScheduleRunItem = z.infer<typeof scheduleRunItemSchema>;

export const scheduleRunListResponseSchema = z.object({
  scheduleId: z.string().uuid(),
  items: z.array(scheduleRunItemSchema),
  total: z.number().int().nonnegative(),
});

export type ScheduleRunListResponse = z.infer<
  typeof scheduleRunListResponseSchema
>;

export interface CreateSchedulePayload {
  name: string;
  taskMode: ScheduleTaskMode;
  prompt: string;
  scheduleType: ScheduleType;
  cronExpression?: string | null;
  runAt?: string | null;
  delaySeconds?: number | null;
  timezone?: string | null;
  maxRuns?: number | null;
}

export type CronPresetKind =
  | "daily"
  | "weekdays"
  | "weekly"
  | "monthly"
  | "every15m"
  | "every30m"
  | "hourly"
  | "custom";

export interface CronPresetOptions {
  hour: number;
  minute: number;
  dayOfWeek: number; // 0 = Sun, 1 = Mon .. 6 = Sat
  dayOfMonth: number; // 1..28
  intervalMinutes?: number;
  customCron: string;
}

function clampInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.trunc(value)));
}

export function buildCronFromPreset(
  preset: CronPresetKind,
  opts: CronPresetOptions,
): string {
  const hour = clampInt(opts.hour, 0, 23);
  const minute = clampInt(opts.minute, 0, 59);
  const dow = clampInt(opts.dayOfWeek, 0, 6);
  const dom = clampInt(opts.dayOfMonth, 1, 28);

  switch (preset) {
    case "daily":
      return `${minute} ${hour} * * *`;
    case "weekdays":
      return `${minute} ${hour} * * 1-5`;
    case "weekly":
      return `${minute} ${hour} * * ${dow}`;
    case "monthly":
      return `${minute} ${hour} ${dom} * *`;
    case "every15m":
      return "*/15 * * * *";
    case "every30m":
      return "*/30 * * * *";
    case "hourly":
      return `${minute} * * * *`;
    case "custom":
      return opts.customCron.trim();
  }
}

const WEEKDAY_NAMES_VI: Record<string, string> = {
  "0": "Chủ nhật",
  "1": "Thứ 2",
  "2": "Thứ 3",
  "3": "Thứ 4",
  "4": "Thứ 5",
  "5": "Thứ 6",
  "6": "Thứ 7",
  "7": "Chủ nhật",
};

const WEEKDAY_NAMES_EN: Record<string, string> = {
  "0": "Sunday",
  "1": "Monday",
  "2": "Tuesday",
  "3": "Wednesday",
  "4": "Thursday",
  "5": "Friday",
  "6": "Saturday",
  "7": "Sunday",
};

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

export function describeCronExpression(
  cron: string | null | undefined,
  locale: string,
): string {
  if (!cron) return "";
  const trimmed = cron.trim();
  const parts = trimmed.split(/\s+/);
  if (parts.length !== 5) return trimmed;

  const [minPart, hourPart, domPart, monPart, dowPart] = parts;
  const isEn = locale === "en";

  const everyMinsMatch = /^\*\/(\d+)$/.exec(minPart);
  if (
    everyMinsMatch &&
    hourPart === "*" &&
    domPart === "*" &&
    monPart === "*" &&
    dowPart === "*"
  ) {
    const mins = everyMinsMatch[1];
    return isEn ? `Every ${mins} minutes` : `Mỗi ${mins} phút`;
  }

  if (
    /^\d+$/.test(minPart) &&
    hourPart === "*" &&
    domPart === "*" &&
    monPart === "*" &&
    dowPart === "*"
  ) {
    const min = pad2(Number(minPart));
    return isEn ? `Hourly at :${min}` : `Mỗi giờ vào phút :${min}`;
  }

  if (/^\d+$/.test(minPart) && /^\d+$/.test(hourPart) && monPart === "*") {
    const time = `${pad2(Number(hourPart))}:${pad2(Number(minPart))}`;
    if (domPart === "*" && dowPart === "*") {
      return isEn ? `Daily at ${time}` : `Hằng ngày lúc ${time}`;
    }
    if (domPart === "*" && dowPart === "1-5") {
      return isEn ? `Mon–Fri at ${time}` : `Thứ 2 – Thứ 6 lúc ${time}`;
    }
    if (domPart === "*" && /^\d$/.test(dowPart)) {
      const dayLabel = isEn
        ? WEEKDAY_NAMES_EN[dowPart] ?? dowPart
        : WEEKDAY_NAMES_VI[dowPart] ?? dowPart;
      return isEn
        ? `Weekly on ${dayLabel} at ${time}`
        : `Hằng tuần vào ${dayLabel} lúc ${time}`;
    }
    if (/^\d+$/.test(domPart) && dowPart === "*") {
      return isEn
        ? `Monthly on day ${domPart} at ${time}`
        : `Hằng tháng ngày ${domPart} lúc ${time}`;
    }
  }

  return trimmed;
}

/**
 * Convert `<input type="datetime-local">` ("YYYY-MM-DDTHH:mm") to an ISO-8601
 * string preserving the browser's local timezone offset (e.g. "+07:00").
 */
export function formatLocalDateTimeToIso(localValue: string): string | null {
  const trimmed = localValue.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(
    trimmed,
  );
  if (!match) return null;

  const [, y, m, d, hh, mm, ss = "00"] = match;
  const date = new Date(
    Number(y),
    Number(m) - 1,
    Number(d),
    Number(hh),
    Number(mm),
    Number(ss),
  );
  if (Number.isNaN(date.getTime())) return null;

  const offsetMinutes = -date.getTimezoneOffset();
  const sign = offsetMinutes >= 0 ? "+" : "-";
  const absMinutes = Math.abs(offsetMinutes);
  const offHours = pad2(Math.floor(absMinutes / 60));
  const offMins = pad2(absMinutes % 60);

  return `${y}-${m}-${d}T${hh}:${mm}:${ss}${sign}${offHours}:${offMins}`;
}
