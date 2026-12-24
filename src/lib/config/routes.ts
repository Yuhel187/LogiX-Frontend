export const PUBLIC_LANDING_ROUTE = "/";
export const WORKSPACE_HOME_ROUTE = "/dashboard";
export const CHAT_ROUTE = "/chat";
export const NOTIFICATIONS_ROUTE = "/notifications";
export const SCHEDULES_ROUTE = "/schedules";
export const BROADCASTS_ROUTE = "/broadcasts";
export const LOGIN_ROUTE = "/login";
export const REGISTER_ROUTE = "/register";

const AUTH_ROUTE_PREFIXES = [
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
] as const;

export function getSafeRedirectPath(
  raw: string | null | undefined,
  fallback: string = WORKSPACE_HOME_ROUTE,
): string {
  if (!raw) return fallback;
  const trimmed = raw.trim();
  if (!trimmed) return fallback;
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return fallback;
  if (trimmed.includes("\\") || /[\u0000-\u001f\u007f]/.test(trimmed)) {
    return fallback;
  }

  const pathOnly = trimmed.split(/[?#]/, 1)[0] ?? "";
  if (
    AUTH_ROUTE_PREFIXES.some(
      (prefix) => pathOnly === prefix || pathOnly.startsWith(`${prefix}/`),
    )
  ) {
    return fallback;
  }

  return trimmed;
}

export function buildLoginRedirectUrl(
  pathname: string,
  search?: string,
): string {
  const normalizedSearch = search?.replace(/^\?/, "").trim();
  const target = normalizedSearch ? `${pathname}?${normalizedSearch}` : pathname;
  const safeTarget = getSafeRedirectPath(target, "");
  if (!safeTarget || safeTarget === "/") {
    return LOGIN_ROUTE;
  }
  return `${LOGIN_ROUTE}?redirect=${encodeURIComponent(safeTarget)}`;
}

