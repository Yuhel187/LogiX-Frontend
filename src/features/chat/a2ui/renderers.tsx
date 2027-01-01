"use client";

import type { ReactNode } from "react";
import type { ComponentRenderer } from "@copilotkit/a2ui-renderer";
import type { z } from "zod/v3";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Info,
  Navigation,
  ShieldAlert,
  XCircle,
} from "lucide-react";
import {
  Area,
  Bar,
  BarChart as RechartsBarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  Pie,
  PieChart as RechartsPieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { logixA2UIDefinitions } from "@/features/chat/a2ui/definitions";
import { useChatActions } from "@/features/chat/contexts/chat-actions-context";
import { cn } from "@/lib/utils";

const CHART_COLORS = [
  "#10b981", // emerald-500 (LogiX primary)
  "#3b82f6", // blue-500
  "#f59e0b", // amber-500
  "#8b5cf6", // violet-500
  "#ef4444", // red-500
  "#06b6d4", // cyan-500
  "#ec4899", // pink-500
  "#6366f1", // indigo-500
] as const;

type Tone = "neutral" | "success" | "warning" | "danger" | "info";
type AlertSeverity = "info" | "warning" | "danger" | "success";
type StopStatus = "completed" | "current" | "pending" | "failed";

type MetricChild =
  | string
  | {
      id?: unknown;
      component?: unknown;
      label?: unknown;
      value?: unknown;
      delta?: unknown;
      tone?: unknown;
    };

type InfoCardChild =
  | string
  | {
      id?: unknown;
      component?: unknown;
      title?: unknown;
      body?: unknown;
      items?: unknown;
      tone?: unknown;
    };

type KeyValueItem = { label: string; value: string };
type TableColumn = string | { label?: string; name?: string };
type TableRow = Array<string | number | boolean | null | undefined>;
type ActionItem = { label: string; intent: string; prompt?: string };
type RouteStop = {
  sequence?: unknown;
  title?: unknown;
  subtitle?: unknown;
  status?: unknown;
  meta?: unknown;
};

const toneCardClasses: Record<Tone, string> = {
  neutral: "border-border/80 bg-muted/30 text-foreground",
  success:
    "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  warning:
    "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  danger:
    "border-destructive/30 bg-destructive/10 text-destructive",
  info: "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300",
};

const toneDotClasses: Record<Tone, string> = {
  neutral: "bg-muted-foreground",
  success: "bg-emerald-500",
  warning: "bg-amber-500",
  danger: "bg-destructive",
  info: "bg-sky-500",
};

const STATUS_BADGE_MAP: Record<string, string> = {
  COMPLETED:
    "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  DELIVERED:
    "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  CONFIRMED:
    "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  APPROVED:
    "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  ACTIVE:
    "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  OK:
    "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  LOW:
    "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  IN_PROGRESS:
    "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300",
  DISPATCHED:
    "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300",
  IN_TRANSIT:
    "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300",
  PENDING:
    "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  DRAFT:
    "border-border bg-muted text-muted-foreground",
  MEDIUM:
    "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  PAUSED:
    "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  HIGH:
    "border-destructive/30 bg-destructive/10 text-destructive",
  CRITICAL:
    "border-destructive/30 bg-destructive/10 text-destructive",
  CANCELED:
    "border-destructive/30 bg-destructive/10 text-destructive",
  CANCELLED:
    "border-destructive/30 bg-destructive/10 text-destructive",
  FAILED:
    "border-destructive/30 bg-destructive/10 text-destructive",
  SHORTAGE:
    "border-destructive/30 bg-destructive/10 text-destructive",
};

function isTone(value: unknown): value is Tone {
  return (
    value === "neutral" ||
    value === "success" ||
    value === "warning" ||
    value === "danger" ||
    value === "info"
  );
}

function isStopStatus(value: unknown): value is StopStatus {
  return (
    value === "completed" ||
    value === "current" ||
    value === "pending" ||
    value === "failed"
  );
}

function isAlertSeverity(value: unknown): value is AlertSeverity {
  return (
    value === "info" ||
    value === "warning" ||
    value === "danger" ||
    value === "success"
  );
}

function coerceNumber(raw: unknown, fallback = 0): number {
  if (typeof raw === "number" && Number.isFinite(raw)) return raw;
  if (typeof raw === "string") {
    const cleaned = raw.replace(/,/g, "").trim();
    const parsed = Number.parseFloat(cleaned);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

function unwrapProps<T>(props: T): T {
  if (props && typeof props === "object" && "props" in props) {
    const nested = (props as { props?: unknown }).props;
    if (nested && typeof nested === "object") {
      return nested as T;
    }
  }
  return props;
}

function childKey(child: MetricChild | InfoCardChild, index: number): string {
  if (typeof child === "string") return `${child}:${index}`;
  if (typeof child.id === "string") return `${child.id}:${index}`;
  if ("title" in child && typeof child.title === "string") {
    return `${child.title}:${index}`;
  }
  if ("label" in child && typeof child.label === "string") {
    return `${child.label}:${index}`;
  }
  return `a2ui-child:${index}`;
}

function MetricTile({
  label,
  value,
  delta,
  tone = "neutral",
}: {
  label: string;
  value: string;
  delta?: string;
  tone?: Tone;
}) {
  return (
    <div
      className={cn(
        "rounded-lg border p-3 transition-colors",
        toneCardClasses[tone],
      )}
    >
      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <p className="mt-1 text-xl font-bold tracking-tight text-foreground">
        {value}
      </p>
      {delta ? (
        <p className="mt-1 text-xs font-medium opacity-90">{delta}</p>
      ) : null}
    </div>
  );
}

function InfoCardChildrenBlock({
  title,
  body,
  items,
  tone = "neutral",
}: {
  title?: string;
  body?: string;
  items?: string[];
  tone?: Tone;
}) {
  return (
    <div className={cn("rounded-md border px-3 py-2", toneCardClasses[tone])}>
      {title ? (
        <p className="text-xs font-semibold text-foreground">{title}</p>
      ) : null}
      {body ? (
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
          {body}
        </p>
      ) : null}
      {items?.length ? (
        <ul className="mt-2 grid gap-1">
          {items.map((item, idx) => (
            <li
              key={`${idx}:${item}`}
              className="flex items-start gap-2 text-xs text-foreground/90"
            >
              <span
                className={cn(
                  "mt-1.5 size-1.5 shrink-0 rounded-full",
                  toneDotClasses[tone],
                )}
              />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function renderMetricChild(
  child: MetricChild,
  index: number,
  renderChild: (id: string) => ReactNode,
) {
  if (typeof child === "string") {
    return <div key={childKey(child, index)}>{renderChild(child)}</div>;
  }
  if (typeof child.label === "string" && typeof child.value === "string") {
    return (
      <MetricTile
        key={childKey(child, index)}
        label={child.label}
        value={child.value}
        delta={typeof child.delta === "string" ? child.delta : undefined}
        tone={isTone(child.tone) ? child.tone : "neutral"}
      />
    );
  }
  if (typeof child.id === "string") {
    return <div key={childKey(child, index)}>{renderChild(child.id)}</div>;
  }
  return null;
}

function renderInfoCardChild(
  child: InfoCardChild,
  index: number,
  renderChild: (id: string) => ReactNode,
) {
  if (typeof child === "string") {
    return <div key={childKey(child, index)}>{renderChild(child)}</div>;
  }
  const items = Array.isArray(child.items)
    ? child.items.filter((item): item is string => typeof item === "string")
    : undefined;
  if (
    typeof child.title === "string" ||
    typeof child.body === "string" ||
    items?.length
  ) {
    return (
      <InfoCardChildrenBlock
        key={childKey(child, index)}
        title={typeof child.title === "string" ? child.title : undefined}
        body={typeof child.body === "string" ? child.body : undefined}
        items={items}
        tone={isTone(child.tone) ? child.tone : "neutral"}
      />
    );
  }
  if (typeof child.id === "string") {
    return <div key={childKey(child, index)}>{renderChild(child.id)}</div>;
  }
  return null;
}

function renderTableCell(rawCell: TableRow[number]) {
  const text = rawCell === null || rawCell === undefined ? "" : String(rawCell);
  const token = text.trim().toUpperCase().replace(/\s+/g, "_");
  const badgeClass = STATUS_BADGE_MAP[token];
  if (badgeClass) {
    return (
      <span
        className={cn(
          "inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide whitespace-nowrap",
          badgeClass,
        )}
      >
        {text}
      </span>
    );
  }
  return text;
}

const tooltipStyle = {
  backgroundColor: "var(--popover)",
  border: "1px solid var(--border)",
  borderRadius: "8px",
  color: "var(--popover-foreground)",
  fontSize: "12px",
};

type LogixRenderers = {
  [K in keyof typeof logixA2UIDefinitions]: ComponentRenderer<
    z.infer<(typeof logixA2UIDefinitions)[K]["props"]>
  >;
};

export const logixA2UIRenderers: LogixRenderers =
  {
    InfoCard: ({ props: rawProps, children: renderChild }) => {
      const props = unwrapProps(rawProps);
      const tone: Tone = isTone(props.tone) ? props.tone : "neutral";
      return (
        <section
          className={cn(
            "my-2 w-full min-w-0 max-w-full rounded-xl border p-4 shadow-2xs",
            toneCardClasses[tone],
          )}
        >
          <div className="flex min-w-0 items-start justify-between gap-3">
            <h3 className="min-w-0 break-words text-sm font-semibold text-foreground">
              {props.title}
            </h3>
            {props.status ? (
              <span className="shrink-0 rounded-full border border-current/25 bg-background/60 px-2.5 py-0.5 text-[11px] font-semibold">
                {props.status}
              </span>
            ) : null}
          </div>
          <p className="mt-2 min-w-0 break-words text-xs leading-relaxed text-foreground/85 sm:text-sm">
            {props.body}
          </p>
          {props.highlights?.length ? (
            <ul className="mt-3 grid gap-1.5">
              {props.highlights.map((highlight, idx) => (
                <li
                  key={`${idx}:${highlight}`}
                  className="flex min-w-0 items-start gap-2 text-xs text-foreground/90 sm:text-sm"
                >
                  <span
                    className={cn(
                      "mt-1.5 size-1.5 shrink-0 rounded-full",
                      toneDotClasses[tone],
                    )}
                  />
                  <span className="min-w-0 break-words">{highlight}</span>
                </li>
              ))}
            </ul>
          ) : null}
          {props.children?.length ? (
            <div className="mt-3 grid gap-2">
              {(props.children as InfoCardChild[]).map((child, index) =>
                renderInfoCardChild(child, index, renderChild),
              )}
            </div>
          ) : null}
        </section>
      );
    },

    "InfoCard.Children": ({ props: rawProps }) => {
      const props = unwrapProps(rawProps);
      return (
        <InfoCardChildrenBlock
          title={props.title}
          body={props.body}
          items={props.items}
          tone={isTone(props.tone) ? props.tone : "neutral"}
        />
      );
    },

    MetricGrid: ({ props: rawProps, children: renderChild }) => {
      const props = unwrapProps(rawProps);
      return (
        <section className="my-2 w-full min-w-0 max-w-full rounded-xl border border-border/80 bg-card p-4 shadow-2xs">
          {props.title ? (
            <h3 className="mb-3 text-sm font-semibold text-foreground">
              {props.title}
            </h3>
          ) : null}
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {props.metrics?.map((metric, idx) => (
              <MetricTile
                key={`${idx}:${metric.label}:${metric.value}`}
                label={metric.label}
                value={metric.value}
                delta={metric.delta}
                tone={isTone(metric.tone) ? metric.tone : "neutral"}
              />
            ))}
            {(props.children as MetricChild[] | undefined)?.map(
              (child, index) => renderMetricChild(child, index, renderChild),
            )}
          </div>
        </section>
      );
    },

    Metric: ({ props: rawProps }) => {
      const props = unwrapProps(rawProps);
      return (
        <MetricTile
          label={props.label}
          value={props.value}
          delta={props.delta}
          tone={isTone(props.tone) ? props.tone : "neutral"}
        />
      );
    },

    KeyValueList: ({ props: rawProps }) => {
      const props = unwrapProps(rawProps);
      const items = Array.isArray(props.items)
        ? (props.items as KeyValueItem[])
        : [];
      return (
        <section className="my-2 w-full min-w-0 max-w-full rounded-xl border border-border/80 bg-card p-4 shadow-2xs">
          {props.title ? (
            <h3 className="mb-3 text-sm font-semibold text-foreground">
              {props.title}
            </h3>
          ) : null}
          {items.length === 0 ? (
            <p className="text-xs text-muted-foreground">Không có dữ liệu chi tiết.</p>
          ) : (
            <dl className="divide-y divide-border/60">
              {items.map((item, idx) => (
                <div
                  key={`${idx}:${item.label}`}
                  className="grid gap-1 py-2 sm:grid-cols-[150px_1fr] sm:items-center"
                >
                  <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                    {item.label}
                  </dt>
                  <dd className="min-w-0 break-words text-xs font-medium text-foreground sm:text-sm">
                    {renderTableCell(item.value)}
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </section>
      );
    },

    SimpleTable: ({ props: rawProps }) => {
      const props = unwrapProps(rawProps);
      const columns = Array.isArray(props.columns)
        ? (props.columns as TableColumn[])
        : [];
      const rows = Array.isArray(props.rows) ? (props.rows as TableRow[]) : [];

      return (
        <section className="my-2 w-full min-w-0 max-w-full overflow-hidden rounded-xl border border-border/80 bg-card shadow-2xs">
          {props.title ? (
            <div className="border-b border-border/70 px-4 py-3">
              <h3 className="text-sm font-semibold text-foreground">
                {props.title}
              </h3>
            </div>
          ) : null}
          <div className="w-full min-w-0 overflow-x-auto scrollbar-thin">
            {columns.length === 0 || rows.length === 0 ? (
              <div className="p-4 text-xs text-muted-foreground">
                Không có dữ liệu bảng.
              </div>
            ) : (
              <table className="w-full min-w-full text-left text-xs sm:text-sm">
                <thead className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground">
                  <tr>
                    {columns.map((column, idx) => (
                      <th
                        key={`col-${idx}`}
                        className="px-3.5 py-2.5 font-semibold whitespace-nowrap"
                      >
                        {typeof column === "string"
                          ? column
                          : column?.label || column?.name || ""}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50">
                  {rows.map((row, rowIndex) => (
                    <tr
                      key={`row-${rowIndex}`}
                      className="transition-colors hover:bg-muted/30"
                    >
                      {columns.map((_column, columnIndex) => (
                        <td
                          key={`cell-${rowIndex}-${columnIndex}`}
                          className="max-w-[240px] px-3.5 py-2.5 align-top break-words text-foreground/90"
                        >
                          {renderTableCell(row[columnIndex])}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>
      );
    },

    TrendChart: ({ props: rawProps }) => {
      const props = unwrapProps(rawProps);
      const rawData = Array.isArray(props.data) ? props.data : [];
      const data = rawData.map((d) => {
        const entry = d as {
          label?: unknown;
          value?: unknown;
          lower?: unknown;
          upper?: unknown;
        };
        return {
          label: String(entry.label ?? ""),
          value: coerceNumber(entry.value),
          lower:
            entry.lower !== undefined && entry.lower !== null
              ? coerceNumber(entry.lower)
              : undefined,
          upper:
            entry.upper !== undefined && entry.upper !== null
              ? coerceNumber(entry.upper)
              : undefined,
        };
      });
      const hasBounds = data.some(
        (d) => d.lower !== undefined || d.upper !== undefined,
      );
      const primaryName = props.valueLabel || "Dự báo";
      const unitSuffix = props.unit ? ` ${props.unit}` : "";

      return (
        <section className="my-2 w-full min-w-0 max-w-full rounded-xl border border-border/80 bg-card p-4 shadow-2xs">
          <h3 className="text-sm font-semibold text-foreground">
            {props.title}
          </h3>
          {props.description ? (
            <p className="mt-1 text-xs text-muted-foreground">
              {props.description}
            </p>
          ) : null}
          {data.length === 0 ? (
            <div className="py-8 text-center text-xs text-muted-foreground">
              Không có dữ liệu biểu đồ.
            </div>
          ) : (
            <div className="mt-3 h-60 w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <ComposedChart
                  data={data}
                  margin={{ top: 8, right: 12, left: 0, bottom: 4 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="var(--border)"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                    axisLine={{ stroke: "var(--border)" }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    width={46}
                  />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(value) => [
                      `${Number(value).toLocaleString()}${unitSuffix}`,
                    ]}
                  />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  {hasBounds ? (
                    <Area
                      type="monotone"
                      dataKey="upper"
                      name="Cận trên"
                      stroke="#3b82f6"
                      strokeDasharray="4 4"
                      strokeWidth={1.5}
                      fill="#3b82f6"
                      fillOpacity={0.12}
                      connectNulls
                      isAnimationActive={false}
                    />
                  ) : null}
                  {hasBounds ? (
                    <Line
                      type="monotone"
                      dataKey="lower"
                      name="Cận dưới"
                      stroke="#64748b"
                      strokeDasharray="4 4"
                      strokeWidth={1.5}
                      dot={false}
                      connectNulls
                      isAnimationActive={false}
                    />
                  ) : null}
                  <Line
                    type="monotone"
                    dataKey="value"
                    name={primaryName}
                    stroke="#10b981"
                    strokeWidth={2.5}
                    dot={{ r: 3.5, fill: "#10b981" }}
                    activeDot={{ r: 5 }}
                    isAnimationActive={false}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      );
    },

    BarChart: ({ props: rawProps }) => {
      const props = unwrapProps(rawProps);
      const rawData = Array.isArray(props.data) ? props.data : [];
      const data = rawData.map((d) => {
        const entry = d as {
          label?: unknown;
          value?: unknown;
          secondaryValue?: unknown;
        };
        return {
          label: String(entry.label ?? ""),
          value: coerceNumber(entry.value),
          secondaryValue:
            entry.secondaryValue !== undefined && entry.secondaryValue !== null
              ? coerceNumber(entry.secondaryValue)
              : undefined,
        };
      });
      const hasSecondary = data.some((d) => d.secondaryValue !== undefined);
      const primaryName = props.primaryLabel || "Giá trị";
      const secondaryName = props.secondaryLabel || "So sánh";
      const unitSuffix = props.unit ? ` ${props.unit}` : "";

      return (
        <section className="my-2 w-full min-w-0 max-w-full rounded-xl border border-border/80 bg-card p-4 shadow-2xs">
          <h3 className="text-sm font-semibold text-foreground">
            {props.title}
          </h3>
          {props.description ? (
            <p className="mt-1 text-xs text-muted-foreground">
              {props.description}
            </p>
          ) : null}
          {data.length === 0 ? (
            <div className="py-8 text-center text-xs text-muted-foreground">
              Không có dữ liệu biểu đồ.
            </div>
          ) : (
            <div className="mt-3 h-60 w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <RechartsBarChart
                  data={data}
                  margin={{ top: 8, right: 12, left: 0, bottom: 4 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="var(--border)"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                    axisLine={{ stroke: "var(--border)" }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    width={46}
                  />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(value) => [
                      `${Number(value).toLocaleString()}${unitSuffix}`,
                    ]}
                  />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar
                    dataKey="value"
                    name={primaryName}
                    fill="#10b981"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={42}
                    isAnimationActive={false}
                  />
                  {hasSecondary ? (
                    <Bar
                      dataKey="secondaryValue"
                      name={secondaryName}
                      fill="#3b82f6"
                      radius={[6, 6, 0, 0]}
                      maxBarSize={42}
                      isAnimationActive={false}
                    />
                  ) : null}
                </RechartsBarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      );
    },

    PieChart: ({ props: rawProps }) => {
      const props = unwrapProps(rawProps);
      const data = (Array.isArray(props.data) ? props.data : []).map((d) => {
        const entry = d as { label?: unknown; value?: unknown };
        return {
          label: String(entry.label ?? ""),
          value: coerceNumber(entry.value),
        };
      });
      const total = data.reduce((sum, item) => sum + item.value, 0);

      return (
        <section className="my-2 w-full min-w-0 max-w-full rounded-xl border border-border/80 bg-card p-4 shadow-2xs">
          <h3 className="text-sm font-semibold text-foreground">
            {props.title}
          </h3>
          {props.description ? (
            <p className="mt-1 text-xs text-muted-foreground">
              {props.description}
            </p>
          ) : null}
          {data.length === 0 || total <= 0 ? (
            <div className="py-8 text-center text-xs text-muted-foreground">
              Không có dữ liệu biểu đồ.
            </div>
          ) : (
            <div className="mt-3 grid gap-4 sm:grid-cols-[1fr_180px] sm:items-center">
              <div className="h-52 w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <RechartsPieChart>
                    <Pie
                      data={data}
                      dataKey="value"
                      nameKey="label"
                      cx="50%"
                      cy="50%"
                      innerRadius={48}
                      outerRadius={82}
                      paddingAngle={3}
                      strokeWidth={2}
                      isAnimationActive={false}
                    >
                      {data.map((_, i) => (
                        <Cell
                          key={`cell-${i}`}
                          fill={CHART_COLORS[i % CHART_COLORS.length]}
                          stroke="var(--card)"
                        />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={tooltipStyle} />
                  </RechartsPieChart>
                </ResponsiveContainer>
              </div>
              <ul className="space-y-1.5 text-xs">
                {data.map((item, i) => {
                  const pct =
                    total > 0 ? Math.round((item.value / total) * 100) : 0;
                  return (
                    <li
                      key={`${i}:${item.label}`}
                      className="flex items-center justify-between gap-2"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <span
                          className="size-2.5 shrink-0 rounded-full"
                          style={{
                            backgroundColor:
                              CHART_COLORS[i % CHART_COLORS.length],
                          }}
                        />
                        <span className="truncate text-foreground/90">
                          {item.label}
                        </span>
                      </span>
                      <span className="shrink-0 font-mono text-[11px] font-semibold text-muted-foreground">
                        {item.value.toLocaleString()} ({pct}%)
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </section>
      );
    },

    RouteTimeline: ({ props: rawProps }) => {
      const props = unwrapProps(rawProps);
      const stops = (Array.isArray(props.stops) ? props.stops : []) as RouteStop[];

      const renderStopIcon = (status: StopStatus) => {
        switch (status) {
          case "completed":
            return (
              <CheckCircle2 className="size-4 text-emerald-600 dark:text-emerald-400" />
            );
          case "current":
            return (
              <Navigation className="size-4 text-sky-600 dark:text-sky-400" />
            );
          case "failed":
            return <XCircle className="size-4 text-destructive" />;
          default:
            return <Clock className="size-4 text-muted-foreground" />;
        }
      };

      const statusRingClass: Record<StopStatus, string> = {
        completed: "border-emerald-500/40 bg-emerald-500/10",
        current: "border-sky-500/40 bg-sky-500/10",
        failed: "border-destructive/40 bg-destructive/10",
        pending: "border-border bg-muted/60",
      };

      return (
        <section className="my-2 w-full min-w-0 max-w-full rounded-xl border border-border/80 bg-card p-4 shadow-2xs">
          <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-foreground">
                {props.title}
              </h3>
              {props.subtitle ? (
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {props.subtitle}
                </p>
              ) : null}
            </div>
            {props.summary ? (
              <span className="rounded-lg border border-primary/25 bg-primary/10 px-2.5 py-1 text-[11px] font-semibold text-primary">
                {props.summary}
              </span>
            ) : null}
          </div>

          <ol className="space-y-0">
            {stops.map((stop, idx) => {
              const status: StopStatus = isStopStatus(stop.status)
                ? stop.status
                : "pending";
              const seq = coerceNumber(stop.sequence, idx + 1);
              const isLast = idx === stops.length - 1;
              return (
                <li
                  key={`${seq}:${idx}`}
                  className="relative flex gap-3 pb-3 last:pb-0"
                >
                  {!isLast ? (
                    <span
                      aria-hidden="true"
                      className="absolute top-8 bottom-0 left-3.5 w-px bg-border"
                    />
                  ) : null}
                  <div
                    className={cn(
                      "z-10 flex size-7 shrink-0 items-center justify-center rounded-full border",
                      statusRingClass[status],
                    )}
                    title={`Điểm dừng #${seq}`}
                  >
                    {renderStopIcon(status)}
                  </div>
                  <div className="flex min-w-0 flex-1 items-start justify-between gap-2 pt-0.5">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-foreground sm:text-sm">
                        <span className="mr-1.5 font-mono text-muted-foreground">
                          #{seq}
                        </span>
                        {String(stop.title ?? "")}
                      </p>
                      {stop.subtitle ? (
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {String(stop.subtitle)}
                        </p>
                      ) : null}
                    </div>
                    {stop.meta ? (
                      <span className="shrink-0 rounded-md border border-border/70 bg-muted/50 px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                        {String(stop.meta)}
                      </span>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
      );
    },

    AlertList: ({ props: rawProps }) => {
      const props = unwrapProps(rawProps);
      const rawAlerts: unknown[] = Array.isArray(props.alerts)
        ? props.alerts
        : [];
      const alerts = rawAlerts
        .filter(
          (entry): entry is Record<string, unknown> =>
            Boolean(entry) && typeof entry === "object",
        )
        .map((entry) => ({
          severity: isAlertSeverity(entry.severity)
            ? entry.severity
            : "warning",
          title: typeof entry.title === "string" ? entry.title : "",
          detail: typeof entry.detail === "string" ? entry.detail : undefined,
          meta: typeof entry.meta === "string" ? entry.meta : undefined,
        }))
        .filter((item) => item.title.trim().length > 0);

      if (alerts.length === 0) return null;

      const severityBorderClass: Record<AlertSeverity, string> = {
        info: "border-l-sky-500 bg-sky-500/5 border-sky-500/20",
        warning: "border-l-amber-500 bg-amber-500/5 border-amber-500/20",
        danger: "border-l-destructive bg-destructive/5 border-destructive/20",
        success: "border-l-emerald-500 bg-emerald-500/5 border-emerald-500/20",
      };

      const renderSeverityIcon = (severity: AlertSeverity) => {
        switch (severity) {
          case "danger":
            return <ShieldAlert className="mt-0.5 size-4 shrink-0 text-destructive" />;
          case "success":
            return (
              <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            );
          case "info":
            return (
              <Info className="mt-0.5 size-4 shrink-0 text-sky-600 dark:text-sky-400" />
            );
          default:
            return (
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" />
            );
        }
      };

      return (
        <section className="my-2 w-full min-w-0 max-w-full rounded-xl border border-border/80 bg-card p-4 shadow-2xs">
          {props.title ? (
            <h3 className="mb-3 text-sm font-semibold text-foreground">
              {props.title}
            </h3>
          ) : null}
          <ul className="space-y-2">
            {alerts.map((alert, idx) => (
              <li
                key={`${idx}:${alert.severity}:${alert.title}`}
                className={cn(
                  "flex items-start gap-2.5 rounded-lg border border-l-4 px-3 py-2.5",
                  severityBorderClass[alert.severity],
                )}
              >
                {renderSeverityIcon(alert.severity)}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <p className="min-w-0 break-words text-xs font-semibold text-foreground sm:text-sm">
                      {alert.title}
                    </p>
                    {alert.meta ? (
                      <span className="shrink-0 rounded-md border border-border/70 bg-background/70 px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                        {alert.meta}
                      </span>
                    ) : null}
                  </div>
                  {alert.detail ? (
                    <p className="mt-0.5 min-w-0 break-words text-xs leading-relaxed text-muted-foreground">
                      {alert.detail}
                    </p>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        </section>
      );
    },

    ProgressList: ({ props: rawProps }) => {
      const props = unwrapProps(rawProps);
      const rawItems: unknown[] = Array.isArray(props.items)
        ? props.items
        : [];
      const items = rawItems
        .filter(
          (entry): entry is Record<string, unknown> =>
            Boolean(entry) && typeof entry === "object",
        )
        .map((entry) => {
          const value = Math.max(0, coerceNumber(entry.value, 0));
          const maxRaw =
            entry.max !== undefined && entry.max !== null
              ? coerceNumber(entry.max, 100)
              : 100;
          const max = maxRaw > 0 ? maxRaw : 100;
          const percent = Math.min(100, Math.max(0, (value / max) * 100));
          const autoTone: Tone =
            percent >= 90 ? "danger" : percent >= 70 ? "warning" : "success";
          const tone: Tone = isTone(entry.tone) ? entry.tone : autoTone;
          return {
            label: typeof entry.label === "string" ? entry.label : "",
            value,
            max,
            percent,
            unit: typeof entry.unit === "string" ? entry.unit : "",
            tone,
          };
        })
        .filter((item) => item.label.trim().length > 0);

      if (items.length === 0) return null;

      return (
        <section className="my-2 w-full min-w-0 max-w-full rounded-xl border border-border/80 bg-card p-4 shadow-2xs">
          {props.title ? (
            <h3 className="mb-3 text-sm font-semibold text-foreground">
              {props.title}
            </h3>
          ) : null}
          <ul className="space-y-3">
            {items.map((item, idx) => {
              const unitSuffix = item.unit ? ` ${item.unit}` : "";
              return (
                <li key={`${idx}:${item.label}`} className="space-y-1.5">
                  <div className="flex items-baseline justify-between gap-2 text-xs sm:text-sm">
                    <span className="min-w-0 break-words font-medium text-foreground">
                      {item.label}
                    </span>
                    <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
                      {item.value.toLocaleString()}
                      {unitSuffix} / {item.max.toLocaleString()}
                      {unitSuffix} ({Math.round(item.percent)}%)
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className={cn(
                        "h-full rounded-full transition-all",
                        toneDotClasses[item.tone],
                      )}
                      style={{ width: `${item.percent}%` }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      );
    },

    ActionPanel: ({ props: rawProps, dispatch }) => {
      const props = unwrapProps(rawProps);
      const actions = Array.isArray(props.actions)
        ? (props.actions as ActionItem[])
        : [];
      const chatActions = useChatActions();

      const handleActionClick = (action: ActionItem) => {
        const message = action.prompt?.trim() || action.label;
        if (chatActions) {
          chatActions.sendMessage(message);
        } else if (dispatch) {
          dispatch(message);
        }
      };

      return (
        <section className="my-2 w-full min-w-0 max-w-full rounded-xl border border-border/80 bg-card p-4 shadow-2xs">
          <h3 className="text-sm font-semibold text-foreground">
            {props.title}
          </h3>
          <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground sm:text-sm">
            {props.description}
          </p>
          {actions.length > 0 ? (
            <div className="mt-3 flex flex-wrap gap-2">
              {actions.map((action, idx) => (
                <button
                  key={`${idx}:${action.intent}:${action.label}`}
                  type="button"
                  onClick={() => handleActionClick(action)}
                  className="cursor-pointer rounded-lg border border-primary/30 bg-primary/10 px-3.5 py-2 text-xs font-semibold text-primary transition-colors hover:border-primary/50 hover:bg-primary/20 active:bg-primary/25 sm:text-sm"
                  title={action.intent}
                >
                  {action.label}
                </button>
              ))}
            </div>
          ) : null}
        </section>
      );
    },
  };
