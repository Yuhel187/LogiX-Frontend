import { isApiError } from "@/lib/api";

type Translate = (key: string) => string;

const TRANSPORT_ERROR_CODES = [
  "CONCURRENCY_CONFLICT",
  "BUSINESS_RULE_VIOLATION",
  "INVALID_STATE_TRANSITION",
  "ENTITY_NOT_FOUND",
  "DRIVER_LINK_LOCKED",
  "SERVICE_UNAVAILABLE",
] as const;

const BUSINESS_RULE_REASONS = [
  "ROUTE_INPUT_OR_PLAN_CHANGED",
  "ROUTE_INPUT_CHANGED",
  "TRIP_RESOURCES_REQUIRED",
  "TRIP_CAPACITY_EXCEEDED",
  "TRIP_RESOURCE_OR_REQUEST_CONFLICT",
  "TRIP_MANIFEST_CHANGED",
  "TRIP_MANIFEST_NOT_READY",
  "SHIPMENT_NOT_READY_OR_CLAIM_CHANGED",
  "OPTIMIZER_RESPONSE_INVALID_OR_INFEASIBLE",
] as const;

export type BusinessRuleReason = (typeof BUSINESS_RULE_REASONS)[number];

export function extractBusinessRuleReason(
  error: unknown
): BusinessRuleReason | null {
  if (!isApiError(error) || typeof error.message !== "string") return null;
  for (const reason of BUSINESS_RULE_REASONS) {
    if (error.message.includes(reason)) return reason;
  }
  return null;
}

export function isStaleRoutePlanError(error: unknown): boolean {
  const reason = extractBusinessRuleReason(error);
  return (
    reason === "ROUTE_INPUT_OR_PLAN_CHANGED" ||
    reason === "ROUTE_INPUT_CHANGED"
  );
}

export function tripError(error: unknown, t: Translate): string {
  if (!isApiError(error)) {
    if (
      error instanceof Error &&
      ["TimeoutError", "AbortError"].includes(error.name)
    ) {
      return t("transport.errors.unknownOutcome");
    }
    return t("transport.errors.generic");
  }

  const ruleReason = extractBusinessRuleReason(error);
  if (ruleReason) {
    return t(`transport.errors.rules.${ruleReason}`);
  }

  if (
    typeof error.code === "string" &&
    (TRANSPORT_ERROR_CODES as readonly string[]).includes(error.code)
  ) {
    return t(`transport.errors.${error.code}`);
  }
  if (error.status === 401) return t("transport.errors.unauthorized");
  if (error.status === 403) return t("transport.errors.forbidden");
  if (error.status === 400 || error.status === 422)
    return t("transport.errors.invalidRequest");
  if (error.status === 404) return t("transport.errors.ENTITY_NOT_FOUND");
  if (error.status === 409) return t("transport.errors.CONCURRENCY_CONFLICT");
  if (error.status === 0 || error.status >= 500)
    return t("transport.errors.unknownOutcome");
  return t("transport.errors.generic");
}

export function tripOutcomeUnknown(error: unknown): boolean {
  return (
    !isApiError(error) ||
    error.status === 0 ||
    error.status >= 500 ||
    error.code === "INVALID_RESPONSE"
  );
}
