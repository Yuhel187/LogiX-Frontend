import { ApiError, authFetch } from "@/lib/api";
import { apiBaseUrl } from "@/lib/config";
import type { ForecastRunResult, StockoutRisksResponse } from "../types";

const FORECAST_API_BASE =
  process.env.NEXT_PUBLIC_FORECAST_URL || `${apiBaseUrl}/forecast`;

export interface ForecastQueryParams {
  warehouseId: string;
  productId: string;
  horizonDays: number;
  availableStock?: number;
  warehouseName?: string;
  skuCode?: string;
  productName?: string;
}

function buildForecastUrl(path: string, params: Record<string, string | number>): string {
  const qs = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== "" && value !== undefined) {
      qs.set(key, String(value));
    }
  }
  const query = qs.toString();
  return `${FORECAST_API_BASE}${path}${query ? `?${query}` : ""}`;
}

async function parseForecastResponse<T>(res: Response, fallbackMessage: string): Promise<T> {
  if (!res.ok) {
    let message = fallbackMessage;
    let code = `HTTP_${res.status}`;
    try {
      const raw = await res.text();
      if (raw) {
        try {
          const parsed = JSON.parse(raw) as { message?: string; detail?: string; code?: string };
          message = parsed.message || parsed.detail || raw;
          if (parsed.code) code = parsed.code;
        } catch {
          message = raw;
        }
      }
    } catch {
      // Keep default message
    }
    throw new ApiError(res.status, code, message);
  }
  return (await res.json()) as T;
}

export async function triggerForecastRun(
  params: ForecastQueryParams
): Promise<ForecastRunResult> {
  if (!params.warehouseId || !params.productId) {
    throw new Error("Missing warehouseId or productId for forecast run");
  }

  const endpoint = `${FORECAST_API_BASE}/runs`;
  const payload = {
    warehouse_id: params.warehouseId,
    warehouse_name: params.warehouseName ?? "",
    product_id: params.productId,
    sku_code: params.skuCode ?? "",
    product_name: params.productName ?? "",
    horizon_days: params.horizonDays,
    available_stock: params.availableStock ?? 0,
  };

  const res = await authFetch(endpoint, {
    method: "POST",
    body: JSON.stringify(payload),
    cache: "no-store",
  });

  return parseForecastResponse<ForecastRunResult>(
    res,
    `Forecast computation failed (${res.status})`
  );
}

export async function fetchForecastResults(
  params: ForecastQueryParams
): Promise<ForecastRunResult> {
  if (!params.warehouseId || !params.productId) {
    throw new Error("Missing warehouseId or productId for forecast results");
  }

  const targetUrl = buildForecastUrl("/results", {
    warehouse_id: params.warehouseId,
    product_id: params.productId,
    horizon_days: params.horizonDays,
    available_stock: params.availableStock ?? 0,
    warehouse_name: params.warehouseName ?? "",
    sku_code: params.skuCode ?? "",
    product_name: params.productName ?? "",
  });

  const res = await authFetch(targetUrl, {
    method: "GET",
    cache: "no-store",
  });

  return parseForecastResponse<ForecastRunResult>(
    res,
    `Failed to load forecast results (${res.status})`
  );
}

export async function fetchStockoutRisks(
  warehouseId: string,
  horizonDays: number = 7
): Promise<StockoutRisksResponse> {
  if (!warehouseId) {
    return {
      warehouse_id: "",
      checked_sku_count: 0,
      at_risk_count: 0,
      items: [],
    };
  }

  const targetUrl = buildForecastUrl("/stockout-risks", {
    warehouse_id: warehouseId,
    horizon_days: horizonDays,
  });

  const res = await authFetch(targetUrl, {
    method: "GET",
    cache: "no-store",
  });

  return parseForecastResponse<StockoutRisksResponse>(
    res,
    `Failed to load stockout risks (${res.status})`
  );
}
