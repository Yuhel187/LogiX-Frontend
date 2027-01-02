"use client";

import * as React from "react";
import { ShieldAlert } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  fetchForecastResults,
  fetchStockoutRisks,
  triggerForecastRun,
} from "../api/forecast.api";
import {
  PRODUCT_READ_ANY_PERMISSIONS,
  WAREHOUSE_READ_ANY_PERMISSIONS,
} from "@/features/master-data";
import { listWarehousesApi } from "@/features/master-data/api/warehouses.api";
import { listProductsApi } from "@/features/master-data/api/products.api";
import { getBalanceApi, listBalancesApi } from "@/features/inventory/api/inventory.api";
import type {
  ForecastCatalogProduct,
  ForecastCatalogWarehouse,
  ForecastRunResult,
  StockoutRisksResponse,
} from "../types";
import { ForecastChart } from "./forecast-chart";
import { isApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useTranslation } from "@/lib/i18n";

function safeFormat(val: unknown, decimals = 1, fallback = "-"): string {
  if (val === null || val === undefined || val === "") return fallback;
  const num = Number(val);
  return Number.isFinite(num) ? num.toFixed(decimals) : fallback;
}

export function ForecastScreen() {
  const { t } = useTranslation();
  const { hasPermission, hasAnyPermission } = useAuth();
  const canReadWarehouses = hasAnyPermission([...WAREHOUSE_READ_ANY_PERMISSIONS]);
  const canReadProducts = hasAnyPermission([...PRODUCT_READ_ANY_PERMISSIONS]);
  const canReadStock = hasPermission("inventory:stock:read");
  const canRunForecast = hasPermission("forecast:run");
  const [warehouses, setWarehouses] = React.useState<ForecastCatalogWarehouse[]>([]);
  const [products, setProducts] = React.useState<ForecastCatalogProduct[]>([]);
  const [catalogForbidden, setCatalogForbidden] = React.useState<{
    warehouse: boolean;
    product: boolean;
  }>({ warehouse: false, product: false });
  const [isLoadingCatalog, setIsLoadingCatalog] = React.useState<boolean>(true);

  const [warehouseId, setWarehouseId] = React.useState<string>("");
  const [productId, setProductId] = React.useState<string>("");
  const [horizonDays, setHorizonDays] = React.useState<number>(7);
  const [reloadCount, setReloadCount] = React.useState<number>(0);

  // Load actual warehouses and products from backend Master Data
  React.useEffect(() => {
    let cancelled = false;

    async function loadCatalog() {
      setIsLoadingCatalog(true);
      try {
        const [whRes, prodRes] = await Promise.allSettled([
          canReadWarehouses
            ? listWarehousesApi({ pageSize: 100 })
            : Promise.reject(new Error("FORBIDDEN_WAREHOUSE")),
          canReadProducts
            ? listProductsApi({ pageSize: 100 })
            : Promise.reject(new Error("FORBIDDEN_PRODUCT")),
        ]);

        if (cancelled) return;

        const whForbidden =
          !canReadWarehouses ||
          (whRes.status === "rejected" &&
            isApiError(whRes.reason) &&
            whRes.reason.status === 403);
        const prodForbidden =
          !canReadProducts ||
          (prodRes.status === "rejected" &&
            isApiError(prodRes.reason) &&
            prodRes.reason.status === 403);
        setCatalogForbidden({ warehouse: whForbidden, product: prodForbidden });

        if (whRes.status === "fulfilled" && whRes.value.items && whRes.value.items.length > 0) {
          const loadedWh = whRes.value.items.map((w) => ({
            id: w.id,
            code: w.code,
            name: w.name,
          }));
          setWarehouses(loadedWh);
          setWarehouseId(loadedWh[0].id);
        }

        if (prodRes.status === "fulfilled" && prodRes.value.items && prodRes.value.items.length > 0) {
          const loadedProds = prodRes.value.items.map((p) => ({
            id: p.id,
            sku: p.sku,
            name: p.name,
          }));
          setProducts(loadedProds);
          setProductId(loadedProds[0].id);
        }
      } catch (err) {
        console.warn("Could not load catalog for forecast:", err);
      } finally {
        if (!cancelled) {
          setIsLoadingCatalog(false);
        }
      }
    }

    void loadCatalog();

    return () => {
      cancelled = true;
    };
  }, [canReadWarehouses, canReadProducts]);

  const requestKey = `${warehouseId}|${productId}|${horizonDays}|${reloadCount}`;

  // Derived loading state avoids synchronous setState inside effect
  const [result, setResult] = React.useState<{
    key: string;
    forecast: ForecastRunResult | null;
    risks: StockoutRisksResponse | null;
    error: string | null;
    forbidden: boolean;
  } | null>(null);

  const isLoading =
    isLoadingCatalog ||
    (Boolean(warehouseId && productId) && result?.key !== requestKey);
  const forecast = result?.key === requestKey ? result.forecast : null;
  const risks = result?.key === requestKey ? result.risks : null;
  const error = result?.key === requestKey ? result.error : null;
  const runForbidden = result?.key === requestKey ? result.forbidden : false;

  React.useEffect(() => {
    if (isLoadingCatalog || !warehouseId || !productId) {
      return;
    }

    let cancelled = false;

    const currentWarehouse = warehouses.find((w) => w.id === warehouseId);
    const currentProduct = products.find((p) => p.id === productId);

    async function executeForecast() {
      const balancesByProductId = new Map<string, number>();
      let availableStock = 0;

      if (canReadStock) {
        try {
          const balancesRes = await listBalancesApi({ warehouseId, pageSize: 100 });
          for (const b of balancesRes.items) {
            balancesByProductId.set(b.productId, Number(b.availableQuantity));
          }
        } catch {
          // Fall back to single balance lookup below
        }

        if (balancesByProductId.has(productId)) {
          availableStock = balancesByProductId.get(productId) ?? 0;
        } else {
          try {
            const balance = await getBalanceApi(warehouseId, productId);
            if (balance && balance.availableQuantity !== undefined) {
              availableStock = Number(balance.availableQuantity);
              balancesByProductId.set(productId, availableStock);
            }
          } catch {
            availableStock = 0;
          }
        }
      }

      const forecastFetcher = canRunForecast
        ? triggerForecastRun
        : fetchForecastResults;

      const [runRes, riskRes] = await Promise.all([
        forecastFetcher({
          warehouseId,
          productId,
          horizonDays,
          warehouseName: currentWarehouse?.name,
          skuCode: currentProduct?.sku,
          productName: currentProduct?.name,
          availableStock,
        }),
        fetchStockoutRisks(warehouseId, horizonDays),
      ]);

      const productsById = new Map(products.map((p) => [p.id, p]));
      const riskPriority: Record<string, number> = { HIGH: 0, MEDIUM: 1, LOW: 2 };

      const enrichedItems = riskRes.items
        .map((item) => {
          const matchedProduct = productsById.get(item.product_id);
          const resolvedStock = balancesByProductId.has(item.product_id)
            ? (balancesByProductId.get(item.product_id) ?? 0)
            : item.available_stock;
          const shortfall = Math.max(
            0,
            Number((item.total_predicted_demand - resolvedStock).toFixed(1))
          );
          const safetyShortfall = Math.max(
            0,
            Number((item.total_upper_bound_demand - resolvedStock).toFixed(1))
          );
          const recommendedReplenishment = Math.max(shortfall, safetyShortfall);
          const riskLevel = shortfall > 0 ? "HIGH" : safetyShortfall > 0 ? "MEDIUM" : "LOW";

          return {
            ...item,
            warehouse_name: item.warehouse_name || currentWarehouse?.name || "",
            sku_code: item.sku_code || matchedProduct?.sku || "",
            product_name: item.product_name || matchedProduct?.name || "",
            available_stock: resolvedStock,
            shortfall_quantity: shortfall,
            recommended_replenishment: recommendedReplenishment,
            risk_level: riskLevel,
          };
        })
        .sort((a, b) => {
          const pDiff = (riskPriority[a.risk_level] ?? 3) - (riskPriority[b.risk_level] ?? 3);
          if (pDiff !== 0) return pDiff;
          if (b.recommended_replenishment !== a.recommended_replenishment) {
            return b.recommended_replenishment - a.recommended_replenishment;
          }
          return a.sku_code.localeCompare(b.sku_code);
        });

      const enrichedRisks: StockoutRisksResponse = {
        ...riskRes,
        at_risk_count: enrichedItems.filter((it) => it.risk_level !== "LOW").length,
        items: enrichedItems,
      };

      return [runRes, enrichedRisks] as const;
    }

    executeForecast()
      .then(([runRes, riskRes]) => {
        if (!cancelled) {
          setResult({
            key: requestKey,
            forecast: runRes,
            risks: riskRes,
            error: null,
            forbidden: false,
          });
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          const is403 = isApiError(err) && err.status === 403;
          const message = is403
            ? t("forecast.errors.forbidden")
            : err instanceof Error
              ? err.message
              : t("forecast.failedConnect");
          setResult({
            key: requestKey,
            forecast: null,
            risks: null,
            error: message,
            forbidden: is403,
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [
    canReadStock,
    canRunForecast,
    isLoadingCatalog,
    requestKey,
    warehouseId,
    productId,
    horizonDays,
    warehouses,
    products,
    t,
  ]);

  const handleRecalculate = () => {
    setReloadCount((n) => n + 1);
  };

  return (
    <div className="space-y-5">
      {/* Header & Controls */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold text-foreground">
            {t("forecast.title")}
          </h1>
          <p className="text-sm text-muted-foreground">
            {t("forecast.description")}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select value={warehouseId} onValueChange={setWarehouseId} disabled={isLoadingCatalog || isLoading}>
            <SelectTrigger className="h-8 w-[220px] bg-background">
              <SelectValue placeholder={t("forecast.selectWarehouse")} />
            </SelectTrigger>
            <SelectContent position="popper">
              {warehouses.map((wh) => (
                <SelectItem key={wh.id} value={wh.id}>
                  {wh.code} · {wh.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={productId} onValueChange={setProductId} disabled={isLoadingCatalog || isLoading}>
            <SelectTrigger className="h-8 w-[240px] bg-background">
              <SelectValue placeholder={t("forecast.selectProduct")} />
            </SelectTrigger>
            <SelectContent position="popper">
              {products.map((prod) => (
                <SelectItem key={prod.id} value={prod.id}>
                  {prod.sku} · {prod.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={String(horizonDays)}
            onValueChange={(v) => setHorizonDays(Number(v))}
          >
            <SelectTrigger className="h-8 w-[110px] bg-background">
              <SelectValue />
            </SelectTrigger>
            <SelectContent position="popper">
              <SelectItem value="7">{t("forecast.horizonDays", { days: 7 })}</SelectItem>
              <SelectItem value="14">{t("forecast.horizonDays", { days: 14 })}</SelectItem>
            </SelectContent>
          </Select>

          {canRunForecast ? (
            <Button
              variant="outline"
              size="sm"
              className="h-8"
              onClick={handleRecalculate}
              disabled={isLoading || !warehouseId || !productId}
            >
              {isLoading ? t("forecast.calculating") : t("forecast.recalculate")}
            </Button>
          ) : null}
        </div>
      </div>

      {/* Catalog Permission Notice */}
      {!isLoadingCatalog &&
      (catalogForbidden.warehouse || catalogForbidden.product) ? (
        <Alert>
          <ShieldAlert aria-hidden="true" className="size-4" />
          <AlertDescription>
            {catalogForbidden.warehouse && catalogForbidden.product
              ? t("forecast.errors.catalogNoPermission")
              : catalogForbidden.warehouse
                ? t("pickers.warehouse.noPermission")
                : t("pickers.product.noPermission")}
          </AlertDescription>
        </Alert>
      ) : null}

      {/* Error Alert */}
      {error ? (
        <Alert variant={runForbidden ? "default" : "destructive"}>
          {runForbidden ? (
            <ShieldAlert aria-hidden="true" className="size-4" />
          ) : null}
          <AlertDescription className="flex items-center justify-between gap-3">
            <span>{error}</span>
            {!runForbidden ? (
              <Button
                variant="outline"
                size="sm"
                onClick={handleRecalculate}
                disabled={isLoading}
              >
                {t("forecast.retry")}
              </Button>
            ) : null}
          </AlertDescription>
        </Alert>
      ) : null}

      {/* Summary Strip */}
      <div className="grid grid-cols-2 divide-y divide-border rounded-lg border border-border bg-card sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        <div className="p-4">
          <div className="text-xs text-muted-foreground">
            {t("forecast.totalDemand", { days: horizonDays })}
          </div>
          {isLoading ? (
            <Skeleton className="mt-2 h-6 w-24" />
          ) : (
            <div className="mt-1 font-mono text-xl font-semibold text-foreground tabular-nums">
              {forecast ? safeFormat(forecast.total_predicted_7d) : "-"}
            </div>
          )}
        </div>

        <div className="p-4">
          <div className="text-xs text-muted-foreground">
            {t("forecast.upperDemandP80")}
          </div>
          {isLoading ? (
            <Skeleton className="mt-2 h-6 w-24" />
          ) : (
            <div className="mt-1 font-mono text-xl font-semibold text-foreground tabular-nums">
              {forecast ? safeFormat(forecast.total_upper_bound_7d) : "-"}
            </div>
          )}
        </div>

        <div className="p-4">
          <div className="text-xs text-muted-foreground">{t("forecast.availableStock")}</div>
          {isLoading ? (
            <Skeleton className="mt-2 h-6 w-24" />
          ) : (
            <div className="mt-1 font-mono text-xl font-semibold text-foreground tabular-nums">
              {forecast ? safeFormat(forecast.available_stock) : "-"}
            </div>
          )}
        </div>

        <div className="p-4">
          <div className="text-xs text-muted-foreground">
            {t("forecast.expectedShortfall")}
          </div>
          {isLoading ? (
            <Skeleton className="mt-2 h-6 w-24" />
          ) : (
            <div
              className={`mt-1 font-mono text-xl font-semibold tabular-nums ${
                forecast && forecast.shortfall_quantity > 0
                  ? "text-destructive"
                  : forecast
                    ? "text-primary"
                    : "text-muted-foreground"
              }`}
            >
              {forecast ? safeFormat(forecast.shortfall_quantity) : "-"}
            </div>
          )}
        </div>
      </div>

      {/* Main Content Grid: Chart + Model Metrics */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left: Forecast Chart */}
        <div className="min-w-0 rounded-lg border border-border bg-card p-4 lg:col-span-8">
          <div className="mb-4 flex flex-col justify-between gap-2 border-b border-border/60 pb-3 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-sm font-medium text-foreground">
                {t("forecast.chartTitle")}
              </h2>
              <p className="text-xs text-muted-foreground">
                {forecast
                  ? `${forecast.sku_code} · ${forecast.product_name} (${forecast.warehouse_name})`
                  : isLoading
                    ? t("forecast.loadingTimeSeries")
                    : t("forecast.noForecastData")}
              </p>
            </div>
            {forecast ? (
              <div className="font-mono text-xs text-muted-foreground">
                {t("forecast.modelMeta", {
                  model: forecast.model_name,
                  count: forecast.observation_count,
                })}
              </div>
            ) : null}
          </div>

          {isLoading ? (
            <Skeleton className="h-[300px] w-full" />
          ) : forecast && forecast.status !== "INSUFFICIENT_DATA" ? (
            <ForecastChart points={forecast.forecast_points} />
          ) : (
            <div className="flex h-[300px] items-center justify-center px-4 text-center text-xs text-muted-foreground">
              {runForbidden
                ? t("forecast.errors.forbidden")
                : forecast?.status === "INSUFFICIENT_DATA"
                  ? forecast.recommended_action || t("forecast.noForecastData")
                  : !warehouseId || !productId
                    ? t("forecast.noForecastData")
                    : t("forecast.chartLoadError")}
            </div>
          )}
        </div>

        {/* Right: Backtesting Accuracy & Advisory Summary */}
        <div className="flex min-w-0 flex-col gap-5 lg:col-span-4">
          <div className="min-w-0 rounded-lg border border-border bg-card">
            <div className="border-b border-border/60 px-4 py-3">
              <h2 className="text-sm font-medium text-foreground">
                {t("forecast.errorComparisonTitle")}
              </h2>
              <p className="text-xs text-muted-foreground">
                {t("forecast.errorComparisonDesc")}
              </p>
            </div>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-4">{t("forecast.colMethod")}</TableHead>
                  <TableHead className="text-right">{t("forecast.colRmse")}</TableHead>
                  <TableHead className="text-right">{t("forecast.colMae")}</TableHead>
                  <TableHead className="pr-4 text-right">{t("forecast.colMape")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  Array.from({ length: 3 }, (_, idx) => (
                    <TableRow key={idx}>
                      <TableCell className="pl-4">
                        <Skeleton className="h-4 w-28" />
                      </TableCell>
                      <TableCell>
                        <Skeleton className="ml-auto h-4 w-12" />
                      </TableCell>
                      <TableCell>
                        <Skeleton className="ml-auto h-4 w-12" />
                      </TableCell>
                      <TableCell className="pr-4">
                        <Skeleton className="ml-auto h-4 w-12" />
                      </TableCell>
                    </TableRow>
                  ))
                ) : !forecast || forecast.metrics.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={4}
                      className="py-6 text-center text-xs text-muted-foreground"
                    >
                      {t("forecast.noErrorData")}
                    </TableCell>
                  </TableRow>
                ) : (
                  forecast.metrics.map((m) => {
                    const isPrimary = m.method_name === forecast.model_name;
                    return (
                      <TableRow key={m.method_name}>
                        <TableCell
                          className={`whitespace-normal break-words pl-4 ${
                            isPrimary
                              ? "font-medium text-primary"
                              : "text-muted-foreground"
                          }`}
                        >
                          {m.method_name}
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs tabular-nums">
                          {safeFormat(m.rmse, 2)}
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs tabular-nums">
                          {safeFormat(m.mae, 2)}
                        </TableCell>
                        <TableCell className="pr-4 text-right font-mono text-xs tabular-nums">
                          {m.mape != null ? `${safeFormat(m.mape, 2)}%` : "-"}
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>

          <div className="flex-1 rounded-lg border border-border bg-card p-4">
            <h2 className="text-sm font-medium text-foreground">
              {t("forecast.paramsAndAdvisory")}
            </h2>
            {isLoading ? (
              <div className="mt-3 space-y-2">
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-3/4" />
              </div>
            ) : !forecast ? (
              <p className="mt-3 text-xs text-muted-foreground">
                {t("forecast.noAdvisory")}
              </p>
            ) : (
              <div className="mt-3 space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-2 border-b border-border/60 pb-3">
                  <div>
                    <span className="text-muted-foreground">{t("forecast.samplePeriod")}</span>
                    <div className="mt-0.5 font-mono text-foreground">
                      {forecast.training_start_date} –{" "}
                      {forecast.training_end_date}
                    </div>
                  </div>
                  <div>
                    <span className="text-muted-foreground">{t("forecast.confidenceLevel")}</span>
                    <div className="mt-0.5 font-mono text-foreground">
                      {t("forecast.confidenceMeta", {
                        percent: Math.round(forecast.confidence_level * 100),
                        mode: forecast.used_fallback
                          ? t("forecast.modeFallback")
                          : t("forecast.modeStandard"),
                      })}
                    </div>
                  </div>
                </div>
                <p className="leading-relaxed text-muted-foreground">
                  {forecast.recommended_action}
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Daily Forecast Detail & Warehouse Stockout Risk Tables */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Daily Schedule Table */}
        <div className="min-w-0 rounded-lg border border-border bg-card xl:col-span-5">
          <div className="border-b border-border/60 px-4 py-3">
            <h2 className="text-sm font-medium text-foreground">
              {t("forecast.dailyScheduleTitle")}
            </h2>
          </div>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-4">{t("forecast.colDate")}</TableHead>
                <TableHead className="text-right">{t("forecast.colForecast")}</TableHead>
                <TableHead className="text-right">{t("forecast.colLowerBound")}</TableHead>
                <TableHead className="text-right">{t("forecast.colUpperBound")}</TableHead>
                <TableHead className="pr-4 text-right">{t("forecast.colTrend")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                Array.from({ length: 5 }, (_, idx) => (
                  <TableRow key={idx}>
                    <TableCell className="pl-4">
                      <Skeleton className="h-4 w-20" />
                    </TableCell>
                    <TableCell>
                      <Skeleton className="ml-auto h-4 w-14" />
                    </TableCell>
                    <TableCell>
                      <Skeleton className="ml-auto h-4 w-14" />
                    </TableCell>
                    <TableCell>
                      <Skeleton className="ml-auto h-4 w-14" />
                    </TableCell>
                    <TableCell className="pr-4">
                      <Skeleton className="ml-auto h-4 w-14" />
                    </TableCell>
                  </TableRow>
                ))
              ) : !forecast || forecast.forecast_points.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={5}
                    className="py-6 text-center text-xs text-muted-foreground"
                  >
                    {t("forecast.noDailyData")}
                  </TableCell>
                </TableRow>
              ) : (
                forecast.forecast_points.map((pt) => (
                  <TableRow key={pt.forecast_date}>
                    <TableCell className="pl-4 font-mono text-xs">
                      {pt.forecast_date}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs font-medium text-foreground tabular-nums">
                      {safeFormat(pt.predicted_quantity)}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs text-muted-foreground tabular-nums">
                      {safeFormat(pt.lower_bound)}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs text-muted-foreground tabular-nums">
                      {safeFormat(pt.upper_bound)}
                    </TableCell>
                    <TableCell className="pr-4 text-right font-mono text-xs text-muted-foreground tabular-nums">
                      {safeFormat(pt.trend_component ?? pt.predicted_quantity)}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>

        {/* Warehouse Stockout Risk Table */}
        <div className="min-w-0 rounded-lg border border-border bg-card xl:col-span-7">
          <div className="border-b border-border/60 px-4 py-3">
            <h2 className="text-sm font-medium text-foreground">
              {t("forecast.warehouseStockoutTitle")}
            </h2>
          </div>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-4">{t("forecast.colProduct")}</TableHead>
                <TableHead className="text-right">{t("forecast.colAvailable")}</TableHead>
                <TableHead className="text-right">
                  {t("forecast.colDemandDays", { days: horizonDays })}
                </TableHead>
                <TableHead className="text-right">{t("forecast.colUpperBound")}</TableHead>
                <TableHead className="pr-4 text-right">{t("forecast.colReplenishment")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                Array.from({ length: 2 }, (_, idx) => (
                  <TableRow key={idx}>
                    <TableCell className="pl-4">
                      <Skeleton className="h-4 w-36" />
                    </TableCell>
                    <TableCell>
                      <Skeleton className="ml-auto h-4 w-14" />
                    </TableCell>
                    <TableCell>
                      <Skeleton className="ml-auto h-4 w-14" />
                    </TableCell>
                    <TableCell>
                      <Skeleton className="ml-auto h-4 w-14" />
                    </TableCell>
                    <TableCell className="pr-4">
                      <Skeleton className="ml-auto h-4 w-14" />
                    </TableCell>
                  </TableRow>
                ))
              ) : !risks || risks.items.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={5}
                    className="py-6 text-center text-xs text-muted-foreground"
                  >
                    {t("forecast.noStockoutData")}
                  </TableCell>
                </TableRow>
              ) : (
                risks.items.map((item) => {
                  const isSelected = item.product_id === productId;
                  return (
                    <TableRow
                      key={item.product_id}
                      className={`cursor-pointer ${
                        isSelected ? "bg-muted/40" : ""
                      }`}
                      onClick={() => setProductId(item.product_id)}
                    >
                      <TableCell className="min-w-[160px] whitespace-normal pl-4">
                        <div className="text-xs font-medium leading-snug break-words text-foreground">
                          {item.product_name}
                        </div>
                        <div className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                          {item.sku_code}
                        </div>
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs tabular-nums">
                        {safeFormat(item.available_stock)}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs tabular-nums">
                        {safeFormat(item.total_predicted_demand)}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs text-muted-foreground tabular-nums">
                        {safeFormat(item.total_upper_bound_demand)}
                      </TableCell>
                      <TableCell
                        className={`pr-4 text-right font-mono text-xs font-medium tabular-nums ${
                          item.recommended_replenishment > 0
                            ? "text-destructive"
                            : "text-primary"
                        }`}
                      >
                        {item.recommended_replenishment > 0
                          ? `+${safeFormat(item.recommended_replenishment)}`
                          : "0.0"}
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>
      </div>
    </div>
  );
}
