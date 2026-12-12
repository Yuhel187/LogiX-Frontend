"use client";

import * as React from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { AlertCircle, Download, RefreshCw, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ExportReportDialog } from "@/components/shared/export-report-dialog";
import { getMembersApi } from "@/features/identity";
import { isApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import {
  fetchAllPages,
  type ExportColumn,
  type ExportFilterEntry,
} from "@/lib/export";
import { useTranslation } from "@/lib/i18n";
import { listAuditLogsApi } from "../api/audit.api";
import {
  AUDIT_ACTOR_TYPES,
  AUDIT_DEFAULT_LIMIT,
  AUDIT_DEFAULT_PAGE,
  AUDIT_OUTCOMES,
  AUDIT_PERMISSIONS,
} from "../constants/audit-permissions";
import type {
  AuditActorType,
  AuditFilterParams,
  AuditLogItem,
  AuditLogsPageMeta,
  AuditOutcome,
} from "../types/audit.types";
import { AuditDetailSheet } from "./audit-detail-sheet";
import { AuditFilterBar } from "./audit-filter-bar";
import { AuditLogTable } from "./audit-log-table";

function parseFiltersFromSearchParams(
  searchParams: URLSearchParams,
): AuditFilterParams {
  const rawOutcome = searchParams.get("outcome") ?? undefined;
  const outcome = AUDIT_OUTCOMES.includes(rawOutcome as AuditOutcome)
    ? (rawOutcome as AuditOutcome)
    : undefined;

  const rawActorType = searchParams.get("actorType") ?? undefined;
  const actorType = AUDIT_ACTOR_TYPES.includes(rawActorType as AuditActorType)
    ? (rawActorType as AuditActorType)
    : undefined;

  const parsedPage = Number(searchParams.get("page") ?? AUDIT_DEFAULT_PAGE);
  const page =
    Number.isInteger(parsedPage) && parsedPage >= 1
      ? parsedPage
      : AUDIT_DEFAULT_PAGE;

  return {
    action: searchParams.get("action") || undefined,
    outcome,
    actorType,
    sourceService: searchParams.get("sourceService") || undefined,
    actorId: searchParams.get("actorId") || undefined,
    entityType: searchParams.get("entityType") || undefined,
    entityId: searchParams.get("entityId") || undefined,
    correlationId: searchParams.get("correlationId") || undefined,
    from: searchParams.get("from") || undefined,
    to: searchParams.get("to") || undefined,
    page,
    limit: AUDIT_DEFAULT_LIMIT,
  };
}

function buildSearchParamsFromFilters(
  filters: AuditFilterParams,
): URLSearchParams {
  const params = new URLSearchParams();
  if (filters.action) params.set("action", filters.action);
  if (filters.outcome) params.set("outcome", filters.outcome);
  if (filters.actorType) params.set("actorType", filters.actorType);
  if (filters.sourceService) params.set("sourceService", filters.sourceService);
  if (filters.actorId) params.set("actorId", filters.actorId);
  if (filters.entityType) params.set("entityType", filters.entityType);
  if (filters.entityId) params.set("entityId", filters.entityId);
  if (filters.correlationId) params.set("correlationId", filters.correlationId);
  if (filters.from) params.set("from", filters.from);
  if (filters.to) params.set("to", filters.to);
  if (filters.page && filters.page > 1) params.set("page", String(filters.page));
  return params;
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface ExportableAuditLogItem extends AuditLogItem {
  actorDisplay?: string;
  entityDisplay?: string;
}

function pickStringField(
  obj: Record<string, unknown> | null | undefined,
  keys: readonly string[]
): string | null {
  if (!obj) return null;
  for (const key of keys) {
    const val = obj[key];
    if (typeof val === "string" && val.trim().length > 0 && !UUID_PATTERN.test(val.trim())) {
      return val.trim();
    }
  }
  return null;
}

function extractReadableEntityLabel(item: AuditLogItem): string {
  const sources = [item.afterData, item.beforeData, item.metadata];
  const codeKeys = [
    "orderNumber",
    "tripNumber",
    "shipmentNumber",
    "receiptNumber",
    "sku",
    "licensePlate",
    "code",
  ] as const;
  const nameKeys = ["displayName", "name", "email", "title"] as const;

  let code: string | null = null;
  let name: string | null = null;
  for (const src of sources) {
    if (!code) code = pickStringField(src, codeKeys);
    if (!name) name = pickStringField(src, nameKeys);
  }
  if (code && name && code !== name) return `[${code}] ${name}`;
  if (code) return code;
  if (name) return name;
  if (item.entityId && !UUID_PATTERN.test(item.entityId)) {
    return item.entityId;
  }
  return "—";
}

export function AuditExplorerScreen() {
  const { t, locale } = useTranslation();
  const { activeTenant, user, hasPermission } = useAuth();
  const canReadAudit = hasPermission(AUDIT_PERMISSIONS.LOG_READ);
  const canReadMembers = hasPermission("iam:member:read");
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const filters = React.useMemo(
    () => parseFiltersFromSearchParams(searchParams),
    [searchParams],
  );
  const filterKey = searchParams.toString();

  const [reloadTick, setReloadTick] = React.useState(0);
  const requestKey = `${filterKey}#${reloadTick}`;

  const [fetchState, setFetchState] = React.useState<{
    resolvedKey: string;
    items: AuditLogItem[];
    meta: AuditLogsPageMeta;
    errorMessage: string | null;
  }>({
    resolvedKey: "",
    items: [],
    meta: {
      page: AUDIT_DEFAULT_PAGE,
      limit: AUDIT_DEFAULT_LIMIT,
      total: 0,
      totalPages: 0,
    },
    errorMessage: null,
  });

  const isLoading = fetchState.resolvedKey !== requestKey;
  const items = fetchState.items;
  const meta = fetchState.meta;
  const errorMessage = isLoading ? null : fetchState.errorMessage;

  const [selectedItem, setSelectedItem] = React.useState<AuditLogItem | null>(
    null,
  );
  const [detailOpen, setDetailOpen] = React.useState(false);
  const [exportOpen, setExportOpen] = React.useState(false);

  const formatTimestamp = React.useCallback(
    (iso: string) => {
      const date = new Date(iso);
      if (Number.isNaN(date.getTime())) return "—";
      return new Intl.DateTimeFormat(locale === "vi" ? "vi-VN" : "en-US", {
        dateStyle: "short",
        timeStyle: "medium",
      }).format(date);
    },
    [locale],
  );

  const updateUrlFilters = React.useCallback(
    (next: AuditFilterParams) => {
      const nextParams = buildSearchParamsFromFilters(next);
      const query = nextParams.toString();
      router.replace(query ? `${pathname}?${query}` : pathname, {
        scroll: false,
      });
    },
    [pathname, router],
  );

  React.useEffect(() => {
    const controller = new AbortController();

    listAuditLogsApi(filters, controller.signal)
      .then((response) => {
        if (controller.signal.aborted) return;
        setFetchState({
          resolvedKey: requestKey,
          items: response.items,
          meta: response.meta,
          errorMessage: null,
        });
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        const message =
          isApiError(err) && err.status === 403
            ? t("admin.errors.forbidden")
            : err instanceof Error && err.message
              ? err.message
              : t("audit.errors.loadFailed");
        setFetchState((prev) => ({
          ...prev,
          resolvedKey: requestKey,
          errorMessage: message,
        }));
      });

    return () => controller.abort();
  }, [filters, requestKey, t]);

  const handleFilterByCorrelation = React.useCallback(
    (correlationId: string) => {
      updateUrlFilters({
        ...filters,
        correlationId,
        page: 1,
      });
    },
    [filters, updateUrlFilters],
  );

  const handlePageChange = React.useCallback(
    (page: number) => {
      updateUrlFilters({
        ...filters,
        page,
      });
    },
    [filters, updateUrlFilters],
  );

  const handleResetFilters = React.useCallback(() => {
    router.replace(pathname, { scroll: false });
  }, [pathname, router]);

  const exportColumns = React.useMemo<ExportColumn<ExportableAuditLogItem>[]>(
    () => [
      {
        key: "occurredAt",
        header: t("reports.export.columns.occurredAt"),
        type: "date",
        getValue: (row) => formatTimestamp(row.occurredAt),
        width: 18,
      },
      {
        key: "sourceService",
        header: t("reports.export.columns.sourceService"),
        getValue: (row) => row.sourceService,
        width: 18,
      },
      {
        key: "action",
        header: t("reports.export.columns.action"),
        getValue: (row) => row.action,
        width: 26,
      },
      {
        key: "outcome",
        header: t("reports.export.columns.outcome"),
        align: "center",
        getValue: (row) => row.outcome,
        width: 11,
      },
      {
        key: "entityType",
        header: t("reports.export.columns.entityType"),
        getValue: (row) => row.entityType,
        width: 16,
      },
      {
        key: "entityDisplay",
        header: t("reports.export.columns.entityId"),
        getValue: (row) => row.entityDisplay ?? extractReadableEntityLabel(row),
        width: 22,
      },
      {
        key: "actorType",
        header: t("reports.export.columns.actorType"),
        align: "center",
        getValue: (row) => row.actorType,
        width: 11,
      },
      {
        key: "actorDisplay",
        header: t("reports.export.columns.actorId"),
        getValue: (row) =>
          row.actorDisplay ??
          (row.actorType === "SYSTEM"
            ? t("audit.common.systemActor")
            : row.actorType === "AGENT"
              ? "AI Agent"
              : t("displayLabels.unavailable")),
        width: 20,
      },
      {
        key: "correlationId",
        header: "Correlation ID",
        defaultSelected: false,
        getValue: (row) => row.correlationId,
        width: 24,
      },
      {
        key: "latencyMs",
        header: t("reports.export.columns.latencyMs"),
        type: "integer",
        defaultSelected: false,
        getValue: (row) => row.latencyMs,
        width: 12,
      },
    ],
    [formatTimestamp, t]
  );

  const enrichAuditLogsForExport = React.useCallback(
    async (
      rows: ExportableAuditLogItem[],
      signal: AbortSignal
    ): Promise<ExportableAuditLogItem[]> => {
      const actorNames = new Map<string, string>();
      if (user?.id) {
        actorNames.set(user.id, user.displayName || user.email);
      }

      if (canReadMembers && activeTenant?.id) {
        try {
          const members = await getMembersApi(activeTenant.id);
          for (const member of members) {
            const label = member.displayName || member.email;
            if (member.userId && label) {
              actorNames.set(member.userId, label);
            }
          }
        } catch {
          // Gracefully degrade if member directory is unavailable
        }
      }

      if (signal.aborted) return rows;

      return rows.map((row) => {
        let actorDisplay: string;
        if (row.actorType === "SYSTEM") {
          actorDisplay = t("audit.common.systemActor");
        } else if (row.actorType === "AGENT") {
          actorDisplay = "AI Agent";
        } else if (row.actorId && actorNames.has(row.actorId)) {
          actorDisplay = actorNames.get(row.actorId)!;
        } else {
          const fromPayload =
            pickStringField(row.metadata, ["actorName", "actorEmail", "displayName", "email"]) ||
            pickStringField(row.afterData, ["actorName", "actorEmail", "email"]);
          actorDisplay = fromPayload ?? t("displayLabels.unavailable");
        }

        return {
          ...row,
          actorDisplay,
          entityDisplay: extractReadableEntityLabel(row),
        };
      });
    },
    [activeTenant, canReadMembers, t, user]
  );

  const exportActiveFilters = React.useMemo<ExportFilterEntry[]>(() => {
    const entries: ExportFilterEntry[] = [];
    if (filters.sourceService) {
      entries.push({
        label: t("reports.export.columns.sourceService"),
        value: filters.sourceService,
      });
    }
    if (filters.action) {
      entries.push({
        label: t("reports.export.columns.action"),
        value: filters.action,
      });
    }
    if (filters.outcome) {
      entries.push({
        label: t("reports.export.columns.outcome"),
        value: filters.outcome,
      });
    }
    if (filters.actorType) {
      entries.push({
        label: t("reports.export.columns.actorType"),
        value: filters.actorType,
      });
    }
    if (filters.entityType) {
      entries.push({
        label: t("reports.export.columns.entityType"),
        value: filters.entityType,
      });
    }
    if (filters.correlationId) {
      entries.push({
        label: "Correlation ID",
        value: filters.correlationId,
      });
    }
    if (filters.from || filters.to) {
      entries.push({
        label: t("reports.export.filters.dateRange"),
        value: `${filters.from || "..."} → ${filters.to || "..."}`,
      });
    }
    return entries;
  }, [filters, t]);

  const fetchAllAuditLogsForExport = React.useCallback(
    (
      signal: AbortSignal,
      onProgress: (loaded: number, expected: number) => void
    ) =>
      fetchAllPages({
        fetchPage: async (pageNum, size, abortSignal) => {
          const res = await listAuditLogsApi(
            { ...filters, page: pageNum, limit: size },
            abortSignal
          );
          return { items: res.items, total: res.meta.total };
        },
        signal,
        onProgress,
      }),
    [filters]
  );

  return (
    <div className="mx-auto w-full max-w-7xl space-y-5 p-4 sm:p-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 space-y-1">
          <div className="flex items-center gap-2.5">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border bg-muted text-foreground">
              <ShieldCheck className="size-4.5" aria-hidden="true" />
            </div>
            <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl break-words min-w-0">
              {t("audit.pageTitle")}
            </h1>
          </div>
          <p className="text-sm text-muted-foreground">
            {t("audit.pageDescription")}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canReadAudit ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setExportOpen(true)}
              disabled={isLoading || Boolean(errorMessage)}
              className="gap-1.5"
            >
              <Download className="size-3.5" aria-hidden="true" />
              <span>{t("reports.export.button")}</span>
            </Button>
          ) : null}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setReloadTick((n) => n + 1)}
            disabled={isLoading}
            className="gap-1.5 active:scale-[0.99] disabled:opacity-50"
          >
            <RefreshCw
              className={isLoading ? "size-3.5 motion-safe:animate-spin" : "size-3.5"}
              aria-hidden="true"
            />
            <span>{t("audit.actions.refresh")}</span>
          </Button>
        </div>
      </header>

      <AuditFilterBar
        key={filterKey}
        filters={filters}
        onApply={updateUrlFilters}
        onReset={handleResetFilters}
        disabled={isLoading}
      />

      {errorMessage ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-4"
        >
          <div className="flex items-start gap-2.5 text-sm text-destructive">
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>{errorMessage}</span>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setReloadTick((n) => n + 1)}
            className="gap-1.5"
          >
            <RefreshCw className="size-3.5" aria-hidden="true" />
            <span>{t("audit.actions.retry")}</span>
          </Button>
        </div>
      ) : (
        <AuditLogTable
          items={items}
          meta={meta}
          isLoading={isLoading}
          onSelectItem={(item) => {
            setSelectedItem(item);
            setDetailOpen(true);
          }}
          onFilterByCorrelation={handleFilterByCorrelation}
          onPageChange={handlePageChange}
          formatTimestamp={formatTimestamp}
        />
      )}

      <AuditDetailSheet
        item={selectedItem}
        open={detailOpen}
        onOpenChange={setDetailOpen}
        onSelectItem={(item) => setSelectedItem(item)}
        onFilterByCorrelation={handleFilterByCorrelation}
        formatTimestamp={formatTimestamp}
      />

      {canReadAudit ? (
        <ExportReportDialog
          open={exportOpen}
          onOpenChange={setExportOpen}
          defaultTitle={t("reports.export.titles.audit")}
          subtitle={t("audit.pageDescription")}
          fileNameBase="logix-audit-logs-report"
          sheetName={t("reports.export.sheets.audit")}
          columns={exportColumns}
          currentPageItems={items}
          totalRecords={meta.total}
          activeFilters={exportActiveFilters}
          fetchAllFiltered={fetchAllAuditLogsForExport}
          prepareRows={enrichAuditLogsForExport}
        />
      ) : null}
    </div>
  );
}
