"use client";

import * as React from "react";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { Download, Plus, History, RefreshCw, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { ExportReportDialog } from "@/components/shared/export-report-dialog";
import {
  PRODUCT_READ_ANY_PERMISSIONS,
  WAREHOUSE_READ_ANY_PERMISSIONS,
  resolveProductsByIds,
  resolveWarehousesByIds,
} from "@/features/master-data";
import { isApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import {
  fetchAllPages,
  sumDecimalValues,
  type ExportColumn,
  type ExportFilterEntry,
} from "@/lib/export";
import { formatDateTime } from "@/lib/format";
import { useTranslation } from "@/lib/i18n";
import { listBalancesApi } from "../api/inventory.api";
import type { InventoryBalance } from "../schemas/inventory.schema";
import { formatQuantity } from "../utils/quantity";
import { BalanceFilters } from "./balance-filters";
import { BalancesTable } from "./balances-table";
import { StockReceiptDialog } from "./stock-receipt-dialog";
import { AdjustStockDialog } from "./adjust-stock-dialog";
import { LowStockThresholdDialog } from "./low-stock-threshold-dialog";
import { MovementHistorySheet } from "./movement-history-sheet";
import { resolveErrorMessage } from "../utils/error";

interface ExportableInventoryBalance extends InventoryBalance {
  warehouseCode?: string;
  warehouseName?: string;
  productSku?: string;
  productName?: string;
  baseUnit?: string;
}

export function InventoryBalancesView() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { t, locale } = useTranslation();
  const { activeTenant, hasPermission, hasAnyPermission } = useAuth();
  const canReadStock = hasPermission("inventory:stock:read");
  const canAdjustStock = hasPermission("inventory:stock:adjust");
  const canReadWarehouses = hasAnyPermission([...WAREHOUSE_READ_ANY_PERMISSIONS]);
  const canReadProducts = hasAnyPermission([...PRODUCT_READ_ANY_PERMISSIONS]);

  // Read URL params
  const warehouseId = searchParams.get("warehouseId") || undefined;
  const productId = searchParams.get("productId") || undefined;
  const lowStockOnly = searchParams.get("lowStockOnly") === "true";
  const pageParam = parseInt(searchParams.get("page") || "1", 10);
  const page = Number.isInteger(pageParam) && pageParam > 0 ? pageParam : 1;
  const pageSize = 20;

  // Reload trigger
  const [reloadToken, setReloadToken] = React.useState(0);
  const requestKey = `${warehouseId ?? ""}|${productId ?? ""}|${lowStockOnly}|${page}|${pageSize}|${reloadToken}`;

  // Derived loading state avoids synchronous setState inside effect
  const [result, setResult] = React.useState<{
    key: string;
    items: InventoryBalance[];
    total: number;
    error: string | null;
    forbidden: boolean;
  } | null>(null);

  const isForbidden = !canReadStock || (result?.key === requestKey && result.forbidden);
  const loading = !isForbidden && result?.key !== requestKey;
  const balances = result?.key === requestKey ? result.items : [];
  const total = result?.key === requestKey ? result.total : 0;
  const error = result?.key === requestKey ? result.error : null;

  const reload = React.useCallback(() => {
    setReloadToken((n) => n + 1);
  }, []);

  // Fetch balances asynchronously
  React.useEffect(() => {
    if (!canReadStock) return;
    let cancelled = false;

    listBalancesApi({
      warehouseId,
      productId,
      lowStockOnly: lowStockOnly || undefined,
      page,
      pageSize,
    })
      .then((res) => {
        if (!cancelled) {
          setResult({
            key: requestKey,
            items: res.items,
            total: res.total,
            error: null,
            forbidden: false,
          });
        }
      })
      .catch((err) => {
        if (!cancelled) {
          const forbidden = isApiError(err) && err.status === 403;
          setResult({
            key: requestKey,
            items: [],
            total: 0,
            error: forbidden
              ? null
              : resolveErrorMessage(err, t("inventory.errors.forbidden")),
            forbidden,
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [canReadStock, requestKey, warehouseId, productId, lowStockOnly, page, pageSize, t]);

  // Dialogs state
  const [receiptOpen, setReceiptOpen] = React.useState(false);
  const [adjustTarget, setAdjustTarget] = React.useState<{
    balance: InventoryBalance;
    warehouseLabel?: string;
    productLabel?: string;
  } | null>(null);
  const [thresholdTarget, setThresholdTarget] = React.useState<{
    balance: InventoryBalance;
    warehouseLabel?: string;
    productLabel?: string;
  } | null>(null);
  const [movementTarget, setMovementTarget] = React.useState<{
    warehouseId?: string;
    productId?: string;
    warehouseLabel?: string;
    productLabel?: string;
  } | null>(null);
  const [globalMovementOpen, setGlobalMovementOpen] = React.useState(false);
  const [exportOpen, setExportOpen] = React.useState(false);

  const exportColumns = React.useMemo<ExportColumn<ExportableInventoryBalance>[]>(
    () => [
      {
        key: "warehouseCode",
        header: t("reports.export.columns.warehouseCode"),
        getValue: (row) => row.warehouseCode || "—",
        width: 13,
      },
      {
        key: "warehouseName",
        header: t("reports.export.columns.warehouseName"),
        getValue: (row) =>
          row.warehouseName || t("displayLabels.unavailable"),
        width: 22,
      },
      {
        key: "productSku",
        header: t("reports.export.columns.productSku"),
        getValue: (row) => row.productSku || "—",
        width: 15,
      },
      {
        key: "productName",
        header: t("reports.export.columns.productName"),
        getValue: (row) =>
          row.productName || t("displayLabels.unavailable"),
        width: 26,
      },
      {
        key: "baseUnit",
        header: t("reports.export.columns.unit"),
        getValue: (row) => row.baseUnit || "—",
        align: "center",
        width: 10,
      },
      {
        key: "onHandQuantity",
        header: t("reports.export.columns.onHand"),
        type: "number",
        getValue: (row) => Number(row.onHandQuantity),
        formatDisplay: (row) => formatQuantity(row.onHandQuantity),
        summary: (rows) => sumDecimalValues(rows.map((r) => r.onHandQuantity)),
        width: 14,
      },
      {
        key: "reservedQuantity",
        header: t("reports.export.columns.reserved"),
        type: "number",
        getValue: (row) => Number(row.reservedQuantity),
        formatDisplay: (row) => formatQuantity(row.reservedQuantity),
        summary: (rows) => sumDecimalValues(rows.map((r) => r.reservedQuantity)),
        width: 14,
      },
      {
        key: "availableQuantity",
        header: t("reports.export.columns.available"),
        type: "number",
        getValue: (row) => Number(row.availableQuantity),
        formatDisplay: (row) => formatQuantity(row.availableQuantity),
        summary: (rows) =>
          sumDecimalValues(rows.map((r) => r.availableQuantity)),
        width: 14,
      },
      {
        key: "lowStockThreshold",
        header: t("reports.export.columns.threshold"),
        type: "number",
        getValue: (row) => Number(row.lowStockThreshold),
        formatDisplay: (row) => formatQuantity(row.lowStockThreshold),
        width: 14,
      },
      {
        key: "stockStatus",
        header: t("reports.export.columns.stockStatus"),
        align: "center",
        getValue: (row) =>
          row.isLowStock
            ? t("reports.export.values.lowStock")
            : t("reports.export.values.inStock"),
        width: 16,
      },
      {
        key: "updatedAt",
        header: t("reports.export.columns.updatedAt"),
        type: "date",
        getValue: (row) => formatDateTime(row.updatedAt, locale),
        width: 18,
      },
    ],
    [locale, t]
  );

  const exportActiveFilters = React.useMemo<ExportFilterEntry[]>(() => {
    const entries: ExportFilterEntry[] = [];
    if (warehouseId) {
      entries.push({
        label: t("reports.export.columns.warehouseName"),
        value: t("reports.export.filters.selected"),
      });
    }
    if (productId) {
      entries.push({
        label: t("reports.export.columns.productName"),
        value: t("reports.export.filters.selected"),
      });
    }
    if (lowStockOnly) {
      entries.push({
        label: t("reports.export.columns.stockStatus"),
        value: t("reports.export.values.lowStock"),
      });
    }
    return entries;
  }, [lowStockOnly, productId, t, warehouseId]);

  const fetchAllBalancesForExport = React.useCallback(
    (
      signal: AbortSignal,
      onProgress: (loaded: number, expected: number) => void
    ) =>
      fetchAllPages<ExportableInventoryBalance>({
        fetchPage: async (pageNum, size, abortSignal) => {
          const res = await listBalancesApi(
            {
              warehouseId,
              productId,
              lowStockOnly: lowStockOnly || undefined,
              page: pageNum,
              pageSize: size,
            },
            abortSignal
          );
          return { items: res.items, total: res.total };
        },
        signal,
        onProgress,
      }),
    [lowStockOnly, productId, warehouseId]
  );

  const enrichBalancesForExport = React.useCallback(
    async (
      rows: ExportableInventoryBalance[],
      signal: AbortSignal
    ): Promise<ExportableInventoryBalance[]> => {
      const tenantId = activeTenant?.id;
      if (!tenantId || rows.length === 0) return rows;

      const warehouseIds = [...new Set(rows.map((r) => r.warehouseId))];
      const productIds = [...new Set(rows.map((r) => r.productId))];

      const [warehouseResolved, productResolved] = await Promise.all([
        canReadWarehouses
          ? resolveWarehousesByIds(warehouseIds, { tenantId })
          : Promise.resolve({ items: {} as Record<string, { code: string; name: string }> }),
        canReadProducts
          ? resolveProductsByIds(productIds, { tenantId })
          : Promise.resolve({
              items: {} as Record<string, { sku: string; name: string; baseUnit: string }>,
            }),
      ]);

      if (signal.aborted) return rows;

      return rows.map((row) => {
        const wh = warehouseResolved.items[row.warehouseId];
        const prod = productResolved.items[row.productId];
        return {
          ...row,
          warehouseCode: wh?.code,
          warehouseName: wh?.name,
          productSku: prod?.sku,
          productName: prod?.name,
          baseUnit: prod?.baseUnit,
        };
      });
    },
    [activeTenant?.id, canReadProducts, canReadWarehouses]
  );

  // URL sync helper
  const updateUrl = (updates: Record<string, string | null | undefined>) => {
    const params = new URLSearchParams(searchParams.toString());
    Object.entries(updates).forEach(([key, val]) => {
      if (val === null || val === undefined || val === "") {
        params.delete(key);
      } else {
        params.set(key, val);
      }
    });
    router.push(`${pathname}?${params.toString()}`);
  };

  const handleFilterChange = (filters: {
    warehouseId?: string;
    productId?: string;
    lowStockOnly?: boolean;
  }) => {
    updateUrl({
      ...filters,
      lowStockOnly: filters.lowStockOnly ? "true" : null,
      page: "1", // reset to page 1 on filter change
    });
  };

  const handleResetFilters = () => {
    updateUrl({
      warehouseId: null,
      productId: null,
      lowStockOnly: null,
      page: "1",
    });
  };

  const handlePageChange = (newPage: number) => {
    updateUrl({ page: String(newPage) });
  };

  return (
    <div className="space-y-5">
      {/* Top Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold">Quản lý tồn kho</h1>
          <p className="text-sm text-muted-foreground">
            Theo dõi số lượng hàng hóa theo từng kho, ghi nhận nhập kho và điều chỉnh tồn kho.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!isForbidden ? (
            <Button
              variant="outline"
              onClick={reload}
              disabled={loading}
              title="Tải lại danh sách"
            >
              <RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} />
              <span className="hidden sm:inline">Làm mới</span>
            </Button>
          ) : null}

          {canReadStock && !isForbidden ? (
            <Button
              variant="outline"
              onClick={() => setExportOpen(true)}
              disabled={loading || Boolean(error)}
            >
              <Download className="size-4" aria-hidden="true" />
              <span>{t("reports.export.button")}</span>
            </Button>
          ) : null}

          {canReadStock ? (
            <Button
              variant="outline"
              onClick={() => setGlobalMovementOpen(true)}
            >
              <History className="size-4" />
              <span>Lịch sử biến động</span>
            </Button>
          ) : null}

          {canAdjustStock ? (
            <Button onClick={() => setReceiptOpen(true)}>
              <Plus className="size-4" />
              <span>Nhập kho</span>
            </Button>
          ) : null}
        </div>
      </div>

      {/* Permission / Error alert if any */}
      {isForbidden ? (
        <Alert>
          <ShieldAlert aria-hidden="true" className="size-4" />
          <AlertDescription>{t("inventory.errors.forbidden")}</AlertDescription>
        </Alert>
      ) : error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      {!isForbidden ? (
        <>
          {/* Filter Toolbar */}
          <BalanceFilters
            warehouseId={warehouseId}
            productId={productId}
            lowStockOnly={lowStockOnly}
            onFilterChange={handleFilterChange}
            onReset={handleResetFilters}
          />

          {/* Balances Data Table */}
          <BalancesTable
            balances={balances}
            loading={loading}
            page={page}
            pageSize={pageSize}
            total={total}
            canAdjust={canAdjustStock}
            onPageChange={handlePageChange}
        onSelectMovements={(balance, whLabel, prodLabel) => {
          setMovementTarget({
            warehouseId: balance.warehouseId,
            productId: balance.productId,
            warehouseLabel: whLabel,
            productLabel: prodLabel,
          });
        }}
        onSelectAdjust={(balance, whLabel, prodLabel) => {
          setAdjustTarget({
            balance,
            warehouseLabel: whLabel,
            productLabel: prodLabel,
          });
        }}
            onSelectThreshold={(balance, whLabel, prodLabel) => {
              setThresholdTarget({
                balance,
                warehouseLabel: whLabel,
                productLabel: prodLabel,
              });
            }}
          />
        </>
      ) : null}

      {/* Dialog: Stock Receipt */}
      <StockReceiptDialog
        open={receiptOpen}
        onOpenChange={setReceiptOpen}
        initialWarehouseId={warehouseId}
        onCreated={reload}
      />

      {/* Dialog: Adjust Stock */}
      <AdjustStockDialog
        open={Boolean(adjustTarget)}
        onOpenChange={(open) => !open && setAdjustTarget(null)}
        balance={adjustTarget?.balance || null}
        warehouseLabel={adjustTarget?.warehouseLabel}
        productLabel={adjustTarget?.productLabel}
        onAdjusted={reload}
      />

      {/* Dialog: Update Low Stock Threshold */}
      <LowStockThresholdDialog
        open={Boolean(thresholdTarget)}
        onOpenChange={(open) => !open && setThresholdTarget(null)}
        balance={thresholdTarget?.balance || null}
        warehouseLabel={thresholdTarget?.warehouseLabel}
        productLabel={thresholdTarget?.productLabel}
        onUpdated={reload}
      />

      {/* Sheet: Specific Balance Movement History */}
      <MovementHistorySheet
        open={Boolean(movementTarget)}
        onOpenChange={(open) => !open && setMovementTarget(null)}
        warehouseId={movementTarget?.warehouseId}
        productId={movementTarget?.productId}
        warehouseLabel={movementTarget?.warehouseLabel}
        productLabel={movementTarget?.productLabel}
      />

      {/* Sheet: Global Movement History */}
      <MovementHistorySheet
        open={globalMovementOpen}
        onOpenChange={setGlobalMovementOpen}
      />

      {canReadStock && !isForbidden ? (
        <ExportReportDialog
          open={exportOpen}
          onOpenChange={setExportOpen}
          defaultTitle={t("reports.export.titles.inventory")}
          subtitle={t("reports.export.subtitles.inventory")}
          fileNameBase="logix-inventory-report"
          sheetName={t("reports.export.sheets.inventory")}
          columns={exportColumns}
          currentPageItems={balances}
          totalRecords={total}
          activeFilters={exportActiveFilters}
          fetchAllFiltered={fetchAllBalancesForExport}
          prepareRows={enrichBalancesForExport}
        />
      ) : null}
    </div>
  );
}
