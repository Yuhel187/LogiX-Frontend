import { describe, expect, it } from "vitest";
import { CHAT_CORE_ERROR_CODES, formatChatRunError } from "./chat-errors";

const t = (key: string) => key;

describe("formatChatRunError", () => {
  it("maps MODEL_UNAVAILABLE runtimeErrorCode to localized modelUnavailable key", () => {
    const result = formatChatRunError(
      {
        error: new Error("Mô hình AI hiện không khả dụng."),
        code: CHAT_CORE_ERROR_CODES.AGENT_RUN_ERROR_EVENT,
        context: { runtimeErrorCode: "MODEL_UNAVAILABLE" },
      },
      t
    );
    expect(result).toBe("chat.errors.modelUnavailable");
  });

  it("maps bracket-prefixed [MODEL_TIMEOUT] message to localized modelTimeout key", () => {
    const result = formatChatRunError(
      {
        error: new Error("[MODEL_TIMEOUT] Mô hình AI phản hồi quá lâu."),
        code: CHAT_CORE_ERROR_CODES.AGENT_RUN_ERROR_EVENT,
      },
      t
    );
    expect(result).toBe("chat.errors.modelTimeout");
  });

  it("maps HTTP 403 / PERMISSION_DENIED errors to localized forbidden key", () => {
    expect(
      formatChatRunError(
        {
          error: new Error("Forbidden"),
          code: CHAT_CORE_ERROR_CODES.AGENT_RUN_FAILED,
          context: { status: 403 },
        },
        t
      )
    ).toBe("chat.errors.forbidden");

    expect(
      formatChatRunError(
        {
          error: new Error("Permission denied"),
          code: CHAT_CORE_ERROR_CODES.AGENT_RUN_ERROR_EVENT,
          context: { runtimeErrorCode: "PERMISSION_DENIED" },
        },
        t
      )
    ).toBe("chat.errors.forbidden");
  });

  it("maps agent_thread_locked and connection errors cleanly", () => {
    expect(
      formatChatRunError(
        {
          error: new Error("Thread locked"),
          code: CHAT_CORE_ERROR_CODES.AGENT_THREAD_LOCKED,
        },
        t
      )
    ).toBe("chat.errors.threadLocked");

    expect(
      formatChatRunError(
        {
          error: new Error("Failed to fetch"),
          code: CHAT_CORE_ERROR_CODES.AGENT_CONNECT_FAILED,
        },
        t
      )
    ).toBe("chat.errors.connectionFailed");
  });

  it("returns null for user-initiated aborts", () => {
    const abortErr = new Error("Aborted");
    abortErr.name = "AbortError";
    expect(
      formatChatRunError(
        {
          error: abortErr,
          code: CHAT_CORE_ERROR_CODES.AGENT_RUN_FAILED,
        },
        t
      )
    ).toBeNull();
  });

  it("falls back to generic runFailed instead of leaking technical errors", () => {
    expect(
      formatChatRunError(
        {
          error: new Error("TypeError: Cannot read properties of undefined"),
          code: CHAT_CORE_ERROR_CODES.AGENT_RUN_ERROR_EVENT,
        },
        t
      )
    ).toBe("chat.errors.runFailed");
  });
});
