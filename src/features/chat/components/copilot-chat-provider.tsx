"use client";

import * as React from "react";
import { CopilotKit } from "@copilotkit/react-core/v2";
import { useAuth } from "@/lib/auth";
import { useTranslation } from "@/lib/i18n";
import { logixA2UICatalog } from "@/features/chat/a2ui/catalog";
import { ChatActionsProvider } from "@/features/chat/contexts/chat-actions-context";
import {
  clearSessionAndThread,
  getOrCreateSessionId,
} from "@/features/chat/lib/session";
import {
  formatChatRunError,
  type CopilotErrorEventPayload,
} from "@/features/chat/lib/chat-errors";

function isUnauthorizedError(event: CopilotErrorEventPayload): boolean {
  const ctx = event.context;
  const statusFromCtx = ctx?.status ?? ctx?.statusCode;
  if (statusFromCtx === 401) return true;

  const runtimeCode =
    typeof ctx?.runtimeErrorCode === "string"
      ? ctx.runtimeErrorCode.toUpperCase()
      : undefined;
  if (runtimeCode === "UNAUTHORIZED") return true;

  const errWithStatus = event.error as
    | { status?: unknown; statusCode?: unknown; code?: unknown }
    | undefined;
  if (errWithStatus?.status === 401 || errWithStatus?.statusCode === 401) {
    return true;
  }
  if (
    typeof errWithStatus?.code === "string" &&
    errWithStatus.code.toUpperCase() === "UNAUTHORIZED"
  ) {
    return true;
  }

  const msg = event.error instanceof Error ? event.error.message : "";
  return /\b401\b/.test(msg);
}

export interface ChatRuntimeErrorState {
  id: number;
  message: string;
}

interface ChatRuntimeErrorContextValue {
  latestError: ChatRuntimeErrorState | null;
  reportError: (event: CopilotErrorEventPayload) => void;
  clearError: () => void;
}

const ChatRuntimeErrorContext =
  React.createContext<ChatRuntimeErrorContextValue | null>(null);

export function useChatRuntimeError(): ChatRuntimeErrorContextValue {
  const ctx = React.useContext(ChatRuntimeErrorContext);
  if (!ctx) {
    return {
      latestError: null,
      reportError: () => {},
      clearError: () => {},
    };
  }
  return ctx;
}

export interface CopilotChatProviderProps {
  children: React.ReactNode;
}

const isClientSnapshot = () => true;
const isServerSnapshot = () => false;
const noopSubscribe = () => () => {};

export function CopilotChatProvider({ children }: CopilotChatProviderProps) {
  const { accessToken, isLoading, refreshSession } = useAuth();
  const { t } = useTranslation();
  const [latestError, setLatestError] =
    React.useState<ChatRuntimeErrorState | null>(null);
  const errorSeqRef = React.useRef(0);
  const recovering401Ref = React.useRef(false);

  const isClient = React.useSyncExternalStore(
    noopSubscribe,
    isClientSnapshot,
    isServerSnapshot
  );
  const runtimeUrl =
    process.env.NEXT_PUBLIC_COPILOTKIT_RUNTIME_URL ?? "/api/copilotkit";
  const a2uiEnabled = process.env.NEXT_PUBLIC_ENABLE_A2UI !== "false";

  React.useEffect(() => {
    try {
      window.localStorage.setItem("cpk:inspector:telemetry:opt_out", "true");
    } catch {
      // Ignore storage access errors in restricted browser contexts.
    }
  }, []);

  const reportError = React.useCallback(
    (event: CopilotErrorEventPayload) => {
      if (isUnauthorizedError(event) && !recovering401Ref.current) {
        recovering401Ref.current = true;
        void refreshSession()
          .catch(() => {
            clearSessionAndThread();
          })
          .finally(() => {
            window.setTimeout(() => {
              recovering401Ref.current = false;
            }, 2_000);
          });
      }

      const formatted = formatChatRunError(event, t);
      if (!formatted) return;
      errorSeqRef.current += 1;
      setLatestError({ id: errorSeqRef.current, message: formatted });
    },
    [refreshSession, t]
  );

  const clearError = React.useCallback(() => {
    setLatestError(null);
  }, []);

  const errorContextValue = React.useMemo<ChatRuntimeErrorContextValue>(
    () => ({ latestError, reportError, clearError }),
    [latestError, reportError, clearError]
  );

  const handleCopilotError = React.useCallback(
    (errorEvent: {
      error?: unknown;
      code?: string;
      type?: string;
      context?: object;
    }) => {
      reportError({
        error: errorEvent.error,
        code: errorEvent.code ?? errorEvent.type,
        context:
          errorEvent.context && typeof errorEvent.context === "object"
            ? (errorEvent.context as Record<string, unknown>)
            : undefined,
      });
    },
    [reportError]
  );

  // Follows token refreshes so the agent never receives an expired token.
  const headers = React.useMemo(() => {
    const result: Record<string, string> = {};
    if (isClient) {
      const sessionId = getOrCreateSessionId();
      if (sessionId) result["x-logix-chat-session-id"] = sessionId;
    }
    if (accessToken) result.Authorization = `Bearer ${accessToken}`;
    return result;
  }, [accessToken, isClient]);

  // Wait for hydration and resolved accessToken so mount-time /connect always carries JWT.
  if (!isClient || isLoading || !accessToken) {
    return <>{children}</>;
  }

  return (
    <ChatRuntimeErrorContext.Provider value={errorContextValue}>
      <ChatActionsProvider>
        <CopilotKit
          runtimeUrl={runtimeUrl}
          headers={headers}
          a2ui={a2uiEnabled ? { catalog: logixA2UICatalog } : undefined}
          useSingleEndpoint={false}
          enableInspector={false}
          showDevConsole={false}
          onError={handleCopilotError}
        >
          {children}
        </CopilotKit>
      </ChatActionsProvider>
    </ChatRuntimeErrorContext.Provider>
  );
}
