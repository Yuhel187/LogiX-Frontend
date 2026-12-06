"use client";

import * as React from "react";
import { toast } from "sonner";
import { isApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useTranslation } from "@/lib/i18n";
import {
  getCachedWarehouses,
  PRODUCT_READ_ANY_PERMISSIONS,
  WAREHOUSE_READ_ANY_PERMISSIONS,
} from "@/features/master-data";
import { ORDER_PERMISSIONS } from "@/features/orders";
import { SHIPMENT_PERMISSIONS } from "@/features/shipments";
import { TRANSPORT_PERMISSIONS } from "@/features/transport";
import type { Warehouse } from "@/features/master-data/schemas/warehouse.schema";
import {
  fetchDashboardSummaryApi,
  type DashboardPermissions,
} from "../api/dashboard.api";
import type {
  DashboardPeriod,
  DashboardScope,
  DashboardSummary,
} from "../types/dashboard.types";

export interface UseDashboardSummaryResult {
  summary: DashboardSummary | null;
  warehouses: Warehouse[];
  scope: DashboardScope;
  isLoading: boolean;
  isRefreshing: boolean;
  error: string | null;
  setWarehouseId: (id: string | "all") => void;
  setPeriod: (period: DashboardPeriod) => void;
  refresh: () => Promise<void>;
}

export function useDashboardSummary(): UseDashboardSummaryResult {
  const { t } = useTranslation();
  const { hasPermission, hasAnyPermission } = useAuth();
  const canReadOrders = hasPermission(ORDER_PERMISSIONS.read);
  const canReadShipments = hasPermission(SHIPMENT_PERMISSIONS.read);
  const canReadTrips = hasPermission(TRANSPORT_PERMISSIONS.tripRead);
  const canReadStock = hasPermission("inventory:stock:read");
  const canReadWarehouses = hasAnyPermission([...WAREHOUSE_READ_ANY_PERMISSIONS]);
  const canReadProducts = hasAnyPermission([...PRODUCT_READ_ANY_PERMISSIONS]);
  const canReadForecast = hasPermission("forecast:read");

  const dashboardPermissions = React.useMemo<DashboardPermissions>(
    () => ({
      canReadOrders,
      canReadShipments,
      canReadTrips,
      canReadStock,
      canReadWarehouses,
      canReadProducts,
      canReadForecast,
    }),
    [
      canReadOrders,
      canReadShipments,
      canReadTrips,
      canReadStock,
      canReadWarehouses,
      canReadProducts,
      canReadForecast,
    ]
  );

  const [warehouses, setWarehouses] = React.useState<Warehouse[]>([]);
  const [scope, setScope] = React.useState<DashboardScope>({
    warehouseId: "all",
    period: "today",
  });
  const [summary, setSummary] = React.useState<DashboardSummary | null>(null);
  const [isLoading, setIsLoading] = React.useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = React.useState<boolean>(false);
  const [error, setError] = React.useState<string | null>(null);

  // Load warehouses once on mount (deduplicated & cached with fetchDashboardSummaryApi)
  React.useEffect(() => {
    if (!canReadWarehouses) return;
    let cancelled = false;
    getCachedWarehouses({ page: 1, pageSize: 100 })
      .then((res) => {
        if (!cancelled) setWarehouses(res.items);
      })
      .catch(() => {
        // Soft fail; dropdown will display "All Warehouses"
      });
    return () => {
      cancelled = true;
    };
  }, [canReadWarehouses]);

  // Synchronize dashboard summary when scope changes
  React.useEffect(() => {
    let cancelled = false;

    fetchDashboardSummaryApi(scope, undefined, dashboardPermissions)
      .then((data) => {
        if (!cancelled) {
          setSummary(data);
          setError(null);
          setIsLoading(false);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(
            isApiError(err) && err.status === 403
              ? t("admin.errors.forbidden")
              : t("dashboard.messages.fetchError")
          );
          setIsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [dashboardPermissions, scope, t]);

  const setWarehouseId = React.useCallback((id: string | "all") => {
    setScope((prev) => ({ ...prev, warehouseId: id }));
  }, []);

  const setPeriod = React.useCallback((period: DashboardPeriod) => {
    setScope((prev) => ({ ...prev, period }));
  }, []);

  const refresh = React.useCallback(async () => {
    setIsRefreshing(true);
    try {
      const data = await fetchDashboardSummaryApi(
        scope,
        undefined,
        dashboardPermissions
      );
      setSummary(data);
      setError(null);
      toast.success(t("dashboard.messages.refreshSuccess"));
    } catch (err: unknown) {
      const message =
        isApiError(err) && err.status === 403
          ? t("admin.errors.forbidden")
          : t("dashboard.messages.fetchError");
      setError(message);
      toast.error(message);
    } finally {
      setIsRefreshing(false);
    }
  }, [dashboardPermissions, scope, t]);

  return {
    summary,
    warehouses,
    scope,
    isLoading,
    isRefreshing,
    error,
    setWarehouseId,
    setPeriod,
    refresh,
  };
}
