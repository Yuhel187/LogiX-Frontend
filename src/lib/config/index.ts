const DEFAULT_API_BASE_URL = "http://localhost:3000/api/v1";
const DEFAULT_WS_BASE_URL = "http://localhost:3000";

/** API Gateway base URL. Browser-visible by design; never put a secret here. */
export function resolveApiBaseUrl(raw?: string): string {
  const trimmed = typeof raw === "string" ? raw.trim() : "";
  if (!trimmed) return DEFAULT_API_BASE_URL;
  return trimmed.replace(/\/+$/, "");
}

/**
 * WebSocket origin for Socket.IO.
 * Returns "" when using a relative same-origin API path so Socket.IO connects
 * to `window.location.origin` with automatic ws/wss behind Ingress.
 */
export function resolveWsBaseUrl(
  rawWs: string | undefined,
  resolvedApiBaseUrl: string,
): string {
  const trimmed = typeof rawWs === "string" ? rawWs.trim() : "";
  if (trimmed) return trimmed.replace(/\/+$/, "");
  if (resolvedApiBaseUrl.startsWith("/")) return "";
  try {
    return new URL(resolvedApiBaseUrl).origin;
  } catch {
    return DEFAULT_WS_BASE_URL;
  }
}

export const apiBaseUrl = resolveApiBaseUrl(process.env.NEXT_PUBLIC_API_URL);
export const wsBaseUrl = resolveWsBaseUrl(
  process.env.NEXT_PUBLIC_WS_URL,
  apiBaseUrl,
);
