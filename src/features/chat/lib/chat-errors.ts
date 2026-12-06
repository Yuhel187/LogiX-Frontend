export const CHAT_CORE_ERROR_CODES = {
  AGENT_RUN_ERROR_EVENT: "agent_run_error_event",
  AGENT_RUN_FAILED_EVENT: "agent_run_failed_event",
  AGENT_RUN_FAILED: "agent_run_failed",
  AGENT_THREAD_LOCKED: "agent_thread_locked",
  AGENT_CONNECT_FAILED: "agent_connect_failed",
  RUNTIME_INFO_FETCH_FAILED: "runtime_info_fetch_failed",
} as const;

export interface CopilotErrorEventPayload {
  error?: Error | unknown;
  code?: string;
  type?: string;
  context?: Record<string, unknown>;
}

const BRACKET_CODE_PATTERN = /^\[([A-Z0-9_]+)\]\s*(.*)$/;

function extractStringField(
  record: Record<string, unknown> | undefined,
  key: string
): string | undefined {
  if (!record) return undefined;
  const val = record[key];
  return typeof val === "string" && val.trim() ? val.trim() : undefined;
}

function extractRuntimeCode(payload: CopilotErrorEventPayload): string | undefined {
  const ctx = payload.context;
  const directCode = extractStringField(ctx, "runtimeErrorCode");
  if (directCode) return directCode;

  const eventObj =
    ctx?.event && typeof ctx.event === "object"
      ? (ctx.event as Record<string, unknown>)
      : undefined;
  const eventCode = extractStringField(eventObj, "code");
  if (eventCode) return eventCode;

  const errObj = payload.error instanceof Error ? payload.error : undefined;
  const errWithCode = payload.error as { code?: unknown } | undefined;
  if (typeof errWithCode?.code === "string" && errWithCode.code.trim()) {
    return errWithCode.code.trim();
  }

  const msg = errObj?.message?.trim() ?? "";
  const match = BRACKET_CODE_PATTERN.exec(msg);
  if (match?.[1]) return match[1];

  return undefined;
}

function extractHttpStatus(payload: CopilotErrorEventPayload): number | undefined {
  const ctx = payload.context;
  const statusFromCtx = ctx?.status ?? ctx?.statusCode;
  if (typeof statusFromCtx === "number") return statusFromCtx;

  const errObj = payload.error instanceof Error ? payload.error : undefined;
  const errWithStatus = payload.error as { status?: unknown; statusCode?: unknown } | undefined;
  if (typeof errWithStatus?.status === "number") return errWithStatus.status;
  if (typeof errWithStatus?.statusCode === "number") return errWithStatus.statusCode;

  const msg = errObj?.message ?? "";
  if (/\b403\b/.test(msg)) return 403;
  if (/\b401\b/.test(msg)) return 401;
  if (/\b429\b/.test(msg)) return 429;
  if (/\b503\b/.test(msg)) return 503;

  return undefined;
}

function isUserAbort(payload: CopilotErrorEventPayload): boolean {
  const runtimeCode = extractRuntimeCode(payload)?.toLowerCase();
  if (runtimeCode === "abort" || runtimeCode === "aborted") return true;
  if (payload.error instanceof Error && payload.error.name === "AbortError") return true;
  return false;
}

/**
 * Maps CopilotKit / AG-UI runtime errors (including backend `RUN_ERROR` events)
 * into a localized, user-facing message for the chat banner.
 * Returns `null` for user-initiated aborts so no error banner is displayed.
 */
export function formatChatRunError(
  payload: CopilotErrorEventPayload,
  t: (key: string) => string
): string | null {
  if (isUserAbort(payload)) return null;

  const runtimeCode = extractRuntimeCode(payload)?.toUpperCase();
  const httpStatus = extractHttpStatus(payload);
  const coreCode = String(payload.code ?? "");

  if (runtimeCode === "MODEL_UNAVAILABLE" || httpStatus === 429) {
    return t("chat.errors.modelUnavailable");
  }
  if (runtimeCode === "MODEL_TIMEOUT") {
    return t("chat.errors.modelTimeout");
  }
  if (runtimeCode === "MODEL_CONFIG_UNAVAILABLE" || httpStatus === 503) {
    return t("chat.errors.modelConfigUnavailable");
  }
  if (
    runtimeCode === "FORBIDDEN" ||
    runtimeCode === "PERMISSION_DENIED" ||
    httpStatus === 403
  ) {
    return t("chat.errors.forbidden");
  }
  if (runtimeCode === "UNAUTHORIZED" || httpStatus === 401) {
    return t("chat.errors.unauthorized");
  }
  if (runtimeCode === "INTERNAL") {
    return t("chat.errors.internal");
  }

  if (coreCode === CHAT_CORE_ERROR_CODES.AGENT_THREAD_LOCKED) {
    return t("chat.errors.threadLocked");
  }
  if (
    coreCode === CHAT_CORE_ERROR_CODES.AGENT_CONNECT_FAILED ||
    coreCode === CHAT_CORE_ERROR_CODES.RUNTIME_INFO_FETCH_FAILED
  ) {
    return t("chat.errors.connectionFailed");
  }

  const rawMessage =
    payload.error instanceof Error ? payload.error.message.trim() : "";
  const stripped = BRACKET_CODE_PATTERN.exec(rawMessage)?.[2]?.trim() ?? rawMessage;
  const looksTechnical =
    !stripped ||
    stripped.length > 260 ||
    /\b(TypeError|ReferenceError|SyntaxError|ECONNREFUSED|Failed to fetch|NetworkError|HTTP \d{3})\b/i.test(
      stripped
    );

  if (!looksTechnical && coreCode === CHAT_CORE_ERROR_CODES.AGENT_RUN_ERROR_EVENT) {
    return stripped;
  }

  return t("chat.errors.runFailed");
}
