"use client";

import * as React from "react";
import { CopilotKit } from "@copilotkit/react-core/v2";
import { useAuth } from "@/lib/auth";
import { useTranslation } from "@/lib/i18n";
import { getOrCreateSessionId } from "@/features/chat/lib/session";
import {
  formatChatRunError,
  type CopilotErrorEventPayload,
} from "@/features/chat/lib/chat-errors";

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
  const { accessToken, isLoading } = useAuth();
  const { t } = useTranslation();
  const [latestError, setLatestError] =
    React.useState<ChatRuntimeErrorState | null>(null);
  const errorSeqRef = React.useRef(0);

  const isClient = React.useSyncExternalStore(
    noopSubscribe,
    isClientSnapshot,
    isServerSnapshot
  );
  const runtimeUrl =
    process.env.NEXT_PUBLIC_COPILOTKIT_RUNTIME_URL ?? "/api/copilotkit";

  React.useEffect(() => {
    try {
      window.localStorage.setItem("cpk:inspector:telemetry:opt_out", "true");
    } catch {
      // Ignore storage access errors in restricted browser contexts.
    }
  }, []);

  const reportError = React.useCallback(
    (event: CopilotErrorEventPayload) => {
      const formatted = formatChatRunError(event, t);
      if (!formatted) return;
      errorSeqRef.current += 1;
      setLatestError({ id: errorSeqRef.current, message: formatted });
    },
    [t]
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
      <CopilotKit
        runtimeUrl={runtimeUrl}
        headers={headers}
        useSingleEndpoint={false}
        enableInspector={false}
        showDevConsole={false}
        onError={handleCopilotError}
      >
        {children}
      </CopilotKit>
    </ChatRuntimeErrorContext.Provider>
  );
}
