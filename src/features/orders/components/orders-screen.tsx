"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, ClipboardList, Download, Plus, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ExportReportDialog } from "@/components/shared/export-report-dialog";
import { useAuth } from "@/lib/auth";
import {
  fetchAllPages,
  sumDecimalValues,
  type ExportColumn,
  type ExportFilterEntry,
} from "@/lib/export";
import { useTranslation } from "@/lib/i18n";
import { formatDateTime, formatDecimal } from "@/lib/format";
import { useBoundedRefresh } from "@/lib/api/use-bounded-refresh";
import { listOrdersApi } from "../api/orders.api";
import type { OrderPage, OrderSummary } from "../schemas/order.schema";
import {
  toListOrdersParams,
  useOrderListQuery,
} from "../hooks/use-order-list-query";
import {
  ORDER_LIST_PAGE_SIZE,
  ORDER_PERMISSIONS,
} from "../constants/order.constants";
import { canCreateOrder } from "../utils/order-actions";
import { resolveOrderError } from "../utils/order-errors";
import { OrderFilters } from "./order-filters";
import { OrderStatusBadge } from "./order-status-badge";

const SKELETON_ROWS = 5;
const COLUMN_COUNT = 8;

export function OrdersScreen() {
  const { t, locale } = useTranslation();
  const { hasPermission } = useAuth();
  const router = useRouter();
  const { filters, setFilters, setPage, resetFilters, hasActiveFilters } =
    useOrderListQuery();

  const requestKey = JSON.stringify(filters);
  const [result, setResult] = useState<{
    key: string;
    page: OrderPage | null;
    failure: { cause: unknown } | null;
  } | null>(null);
  const [loadingKey, setLoadingKey] = useState<string | null>(requestKey);
  const activeRequest = useRef<{
    key: string;
    controller: AbortController;
  } | null>(null);

  const isLoading = result?.key !== requestKey;
  const isRefreshing = isLoading || loadingKey === requestKey;
  const current = result?.key === requestKey ? result : null;
  const items = useMemo(() => current?.page?.items ?? [], [current]);
  const total = current?.page?.total ?? 0;
  const pageSize = current?.page?.pageSize ?? ORDER_LIST_PAGE_SIZE;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const canReadOrders = hasPermission(ORDER_PERMISSIONS.read);
  const [exportOpen, setExportOpen] = useState(false);

  const exportColumns = useMemo<ExportColumn<OrderSummary>[]>(
    () => [
      {
        key: "orderNumber",
        header: t("orders.list.columns.orderNumber"),
        getValue: (row) => row.orderNumber,
        width: 18,
      },
      {
        key: "customerCode",
        header: t("reports.export.columns.customerCode"),
        getValue: (row) => row.customerCode,
        width: 14,
      },
      {
        key: "customerName",
        header: t("orders.list.columns.customer"),
        getValue: (row) => row.customerName,
        width: 24,
      },
      {
        key: "warehouseCode",
        header: t("reports.export.columns.warehouseCode"),
        getValue: (row) => row.warehouseCode,
        width: 14,
      },
      {
        key: "warehouseName",
        header: t("orders.list.columns.warehouse"),
        getValue: (row) => row.warehouseName,
        width: 22,
      },
      {
        key: "status",
        header: t("orders.list.columns.status"),
        getValue: (row) => t(`orders.status.${row.status}`),
        width: 18,
      },
      {
        key: "totalQuantity",
        header: t("reports.export.columns.totalQuantity"),
        type: "number",
        getValue: (row) => Number(row.totalQuantity),
        formatDisplay: (row) => formatDecimal(row.totalQuantity, locale),
        summary: (rows) => sumDecimalValues(rows.map((r) => r.totalQuantity)),
        width: 14,
      },
      {
        key: "totalWeight",
        header: t("orders.list.columns.totalWeight"),
        type: "number",
        getValue: (row) => Number(row.totalWeight),
        formatDisplay: (row) => formatDecimal(row.totalWeight, locale),
        summary: (rows) => sumDecimalValues(rows.map((r) => r.totalWeight)),
        width: 15,
      },
      {
        key: "totalVolume",
        header: t("orders.list.columns.totalVolume"),
        type: "number",
        getValue: (row) => Number(row.totalVolume),
        formatDisplay: (row) => formatDecimal(row.totalVolume, locale),
        summary: (rows) => sumDecimalValues(rows.map((r) => r.totalVolume)),
        width: 15,
      },
      {
        key: "pendingSince",
        header: t("orders.shortage.column"),
        type: "date",
        defaultSelected: false,
        getValue: (row) =>
          row.status === "PENDING_STOCK" && row.pendingSince
            ? formatDateTime(row.pendingSince, locale)
            : "",
        width: 18,
      },
      {
        key: "createdAt",
        header: t("orders.list.columns.createdAt"),
        type: "date",
        getValue: (row) => formatDateTime(row.createdAt, locale),
        width: 18,
      },
    ],
    [locale, t]
  );

  const exportActiveFilters = useMemo<ExportFilterEntry[]>(() => {
    const entries: ExportFilterEntry[] = [];
    if (filters.q) {
      entries.push({ label: t("reports.export.filters.search"), value: filters.q });
    }
    if (filters.statuses.length > 0) {
      entries.push({
        label: t("orders.list.columns.status"),
        value: filters.statuses.map((s) => t(`orders.status.${s}`)).join(", "),
      });
    }
    if (filters.createdFrom || filters.createdTo) {
      entries.push({
        label: t("reports.export.filters.dateRange"),
        value: `${filters.createdFrom || "..."} → ${filters.createdTo || "..."}`,
      });
    }
    if (filters.warehouseId) {
      const matched = items.find((o) => o.warehouseId === filters.warehouseId);
      entries.push({
        label: t("orders.list.columns.warehouse"),
        value: matched
          ? `[${matched.warehouseCode}] ${matched.warehouseName}`
          : t("reports.export.filters.selected"),
      });
    }
    if (filters.customerId) {
      const matched = items.find((o) => o.customerId === filters.customerId);
      entries.push({
        label: t("orders.list.columns.customer"),
        value: matched
          ? `[${matched.customerCode}] ${matched.customerName}`
          : t("reports.export.filters.selected"),
      });
    }
    return entries;
  }, [filters, items, t]);

  const fetchAllOrdersForExport = useCallback(
    (signal: AbortSignal, onProgress: (loaded: number, expected: number) => void) => {
      const baseParams = toListOrdersParams(filters);
      return fetchAllPages({
        fetchPage: async (page, size, abortSignal) => {
          const res = await listOrdersApi(
            { ...baseParams, page, pageSize: size },
            abortSignal
          );
          return { items: res.items, total: res.total };
        },
        signal,
        onProgress,
      });
    },
    [filters]
  );

  const reload = useCallback(() => {
    if (activeRequest.current?.key === requestKey) return;
    activeRequest.current?.controller.abort();
    const controller = new AbortController();
    activeRequest.current = { key: requestKey, controller };
    setLoadingKey(requestKey);
    listOrdersApi(toListOrdersParams(filters), controller.signal)
      .then((page) => {
        if (!controller.signal.aborted)
          setResult({ key: requestKey, page, failure: null });
      })
      .catch((cause) => {
        if (!controller.signal.aborted)
          setResult((previous) => ({
            key: requestKey,
            page: previous?.key === requestKey ? previous.page : null,
            failure: { cause },
          }));
      })
      .finally(() => {
        if (activeRequest.current?.controller === controller) {
          activeRequest.current = null;
          setLoadingKey(null);
        }
      });
  }, [filters, requestKey]);

  useEffect(() => {
    const timer = window.setTimeout(reload, 0);
    return () => {
      window.clearTimeout(timer);
      activeRequest.current?.controller.abort();
      activeRequest.current = null;
    };
  }, [reload]);

  useBoundedRefresh(requestKey, reload, !current?.failure);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold">{t("orders.list.title")}</h1>
          <p className="text-sm text-muted-foreground">
            {t("orders.list.description")}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={reload} disabled={isRefreshing}>
            <RefreshCw className={isRefreshing ? "size-4 animate-spin" : "size-4"} />
            <span className="hidden sm:inline">{t("orders.actions.refresh")}</span>
          </Button>
          {canReadOrders ? (
            <Button
              variant="outline"
              onClick={() => setExportOpen(true)}
              disabled={isLoading || Boolean(current?.failure)}
            >
              <Download className="size-4" aria-hidden="true" />
              <span>{t("reports.export.button")}</span>
            </Button>
          ) : null}
          {canCreateOrder(hasPermission) ? (
            <Button asChild>
              <Link href="/orders/new">
                <Plus className="size-4" />
                {t("orders.actions.create")}
              </Link>
            </Button>
          ) : null}
        </div>
      </div>

      <OrderFilters
        filters={filters}
        hasActiveFilters={hasActiveFilters}
        onChange={setFilters}
        onReset={resetFilters}
      />

      {current?.failure ? (
        <Alert variant="destructive">
          <AlertDescription className="flex items-center justify-between gap-3">
            <span>{resolveOrderError(current.failure.cause, t).message}</span>
            <Button variant="outline" size="sm" onClick={reload} disabled={isRefreshing}>
              {t("orders.actions.retry")}
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}

      <div className="rounded-lg border" aria-busy={isRefreshing}>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="min-w-[140px]">{t("orders.list.columns.orderNumber")}</TableHead>
              <TableHead className="min-w-[180px]">{t("orders.list.columns.customer")}</TableHead>
              <TableHead className="min-w-[160px]">{t("orders.list.columns.warehouse")}</TableHead>
              <TableHead>{t("orders.list.columns.status")}</TableHead>
              <TableHead className="min-w-[130px]">{t("orders.shortage.column")}</TableHead>
              <TableHead className="text-right">{t("orders.list.columns.totalWeight")}</TableHead>
              <TableHead className="text-right">{t("orders.list.columns.totalVolume")}</TableHead>
              <TableHead className="text-right min-w-[130px]">{t("orders.list.columns.createdAt")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              Array.from({ length: SKELETON_ROWS }, (_, index) => (
                <TableRow key={index}>
                  {Array.from({ length: COLUMN_COUNT }, (_, cell) => (
                    <TableCell key={cell}>
                      <Skeleton className="h-4 w-full" />
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : items.length === 0 && !current?.failure ? (
              <TableRow>
                <TableCell colSpan={COLUMN_COUNT}>
                  <Empty className="py-10">
                    <EmptyHeader>
                      <EmptyMedia variant="icon">
                        <ClipboardList />
                      </EmptyMedia>
                      <EmptyTitle>
                        {hasActiveFilters
                          ? t("orders.list.emptyFilteredTitle")
                          : t("orders.list.emptyTitle")}
                      </EmptyTitle>
                      <EmptyDescription>
                        {hasActiveFilters
                          ? t("orders.list.emptyFilteredDescription")
                          : t("orders.list.emptyDescription")}
                      </EmptyDescription>
                    </EmptyHeader>
                  </Empty>
                </TableCell>
              </TableRow>
            ) : (
              items.map((order) => (
                <TableRow
                  key={order.id}
                  className="cursor-pointer"
                  onClick={() => router.push(`/orders/${order.id}`)}
                >
                  <TableCell>
                    <Link
                      href={`/orders/${order.id}`}
                      className="font-mono text-xs font-medium hover:underline"
                      onClick={(event) => event.stopPropagation()}
                    >
                      {order.orderNumber}
                    </Link>
                  </TableCell>
                  <TableCell>
                    <div className="text-sm font-medium">{order.customerName}</div>
                    <div className="text-xs text-muted-foreground">{order.customerCode}</div>
                  </TableCell>
                  <TableCell>
                    <div className="text-sm">{order.warehouseName}</div>
                    <div className="text-xs text-muted-foreground">{order.warehouseCode}</div>
                  </TableCell>
                  <TableCell>
                    <OrderStatusBadge status={order.status} />
                    {order.cancellationRequestedAt ? <p className="mt-1 text-xs text-muted-foreground">{t("orders.cancel.processing")}</p> : null}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {order.status === "PENDING_STOCK" && order.pendingSince ? formatDateTime(order.pendingSince, locale) : "-"}
                  </TableCell>
                  <TableCell className="text-right font-mono text-xs">
                    {formatDecimal(order.totalWeight, locale)}
                  </TableCell>
                  <TableCell className="text-right font-mono text-xs">
                    {formatDecimal(order.totalVolume, locale)}
                  </TableCell>
                  <TableCell className="text-right text-xs text-muted-foreground">
                    {formatDateTime(order.createdAt, locale)}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {!isLoading && total > 0 ? (
        <div className="flex flex-col gap-3 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <span>
            {t("orders.list.pageInfo", {
              page: filters.page,
              totalPages,
              total,
            })}
          </span>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={filters.page <= 1}
              onClick={() => setPage(filters.page - 1)}
            >
              <ChevronLeft className="size-3.5" />
              {t("orders.list.previous")}
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={filters.page >= totalPages}
              onClick={() => setPage(filters.page + 1)}
            >
              {t("orders.list.next")}
              <ChevronRight className="size-3.5" />
            </Button>
          </div>
        </div>
      ) : null}
      {canReadOrders ? (
        <ExportReportDialog
          open={exportOpen}
          onOpenChange={setExportOpen}
          defaultTitle={t("reports.export.titles.orders")}
          subtitle={t("orders.list.description")}
          fileNameBase="logix-orders-report"
          sheetName={t("reports.export.sheets.orders")}
          columns={exportColumns}
          currentPageItems={items}
          totalRecords={total}
          activeFilters={exportActiveFilters}
          fetchAllFiltered={fetchAllOrdersForExport}
        />
      ) : null}
    </div>
  );
}
