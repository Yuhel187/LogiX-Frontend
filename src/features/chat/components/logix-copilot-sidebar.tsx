"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import {
  AlertTriangle,
  History,
  Maximize2,
  Minimize2,
  Plus,
  SquareArrowOutUpRight,
  X,
} from "lucide-react";
import {
  CopilotSidebar,
  useAgent,
  useCopilotKit,
  useDefaultRenderTool,
  useRenderTool,
} from "@copilotkit/react-core/v2";
import { CHAT_CORE_ERROR_CODES } from "@/features/chat/lib/chat-errors";
import { filterVisibleChatMessages } from "@/features/chat/lib/visible-messages";
import { ChatHistoryDrawer } from "./chat-history-drawer";
import { ChatInterruptHandler } from "./chat-interrupt-handler";
import { useChatRuntimeError } from "./copilot-chat-provider";
import {
  NAVIGATE_UI_PARAMS_SCHEMA,
  NavigateToolCard,
} from "./navigate-tool-renderer";
import { useChatInputRegistration } from "@/features/chat/contexts/chat-actions-context";
import { useChatThreads } from "@/features/chat/hooks/use-chat-threads";
import {
  createNewThreadId,
  getInitialThreadId,
  saveThreadId,
  syncThreadScope,
} from "@/features/chat/lib/session";
import { useAuth } from "@/lib/auth";
import { CHAT_ROUTE } from "@/lib/config/routes";
import { useTranslation } from "@/lib/i18n";
import { z } from "zod";

const DEFAULT_SIDEBAR_WIDTH = 400;
const HIDE_TOOL_RESULTS_CONFIG = { render: () => <></> };
const RENDER_A2UI_PARAMS_SCHEMA = z.object({}).passthrough();

interface CopilotSidebarHeaderContextValue {
  threadId: string;
  isExpanded: boolean;
  latestErrorMessage: string | null;
  onToggleExpand: () => void;
  onOpenHistory: () => void;
  onNewChat: () => void;
  onClearError: () => void;
}

const CopilotSidebarHeaderContext =
  React.createContext<CopilotSidebarHeaderContextValue | null>(null);

interface LogixCopilotHeaderContentProps {
  closeButton?: React.ReactNode;
  title?: React.ReactNode;
}

function LogixCopilotHeaderContent({
  closeButton,
  title,
}: LogixCopilotHeaderContentProps) {
  const { t } = useTranslation();
  const headerCtx = React.useContext(CopilotSidebarHeaderContext);
  if (!headerCtx) return null;

  const {
    threadId,
    isExpanded,
    latestErrorMessage,
    onToggleExpand,
    onOpenHistory,
    onNewChat,
    onClearError,
  } = headerCtx;

  return (
    <div className="flex w-full flex-col shrink-0">
      <div
        className={`flex w-full items-center justify-between border-b border-border/80 ${isExpanded ? "px-6 sm:px-10 py-4" : "px-4 sm:px-5 py-3.5"
          } bg-background/95 backdrop-blur-md shrink-0 transition-colors`}
      >
        {/* Brand & AI Status */}
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex items-center gap-1.5">
            {/* Expand / Collapse Full Page Button */}
            <button
              type="button"
              onClick={onToggleExpand}
              className="h-9 w-9 inline-flex items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer shrink-0"
              title={
                isExpanded
                  ? t("chat.collapse") || "Thu nhỏ"
                  : t("chat.expand") || "Mở rộng toàn màn hình"
              }
              aria-label={
                isExpanded ? "Collapse sidebar" : "Expand to full page"
              }
            >
              {isExpanded ? (
                <Minimize2 className="h-[18px] w-[18px] stroke-[2] text-primary" />
              ) : (
                <Maximize2 className="h-[18px] w-[18px] stroke-[2]" />
              )}
            </button>
          </div>

          <div className="flex size-7 items-center justify-center rounded-lg overflow-hidden shadow-xs border border-border/50 bg-background shrink-0">
            <Image
              src="/fav_logo_logix.png"
              alt="LogiX Logo"
              width={28}
              height={28}
              className="size-full object-contain p-0.5"
            />
          </div>

          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`font-bold ${isExpanded ? "text-lg sm:text-xl" : "text-base sm:text-lg"
                } text-foreground tracking-tight truncate`}
            >
              {title || t("chat.appTitle") || "LogiX Copilot"}
            </span>
          </div>
        </div>

        {/* Header Actions */}
        <div className="flex items-center gap-1.5">
          <Link
            href={`${CHAT_ROUTE}?threadId=${encodeURIComponent(threadId)}`}
            className="h-9 w-9 inline-flex items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer shrink-0"
            title={t("chat.openFullPage")}
            aria-label={t("chat.openFullPage")}
          >
            <SquareArrowOutUpRight className="h-[17px] w-[17px] stroke-[2]" />
          </Link>

          <button
            type="button"
            onClick={onOpenHistory}
            className="h-9 w-9 inline-flex items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer shrink-0"
            title={t("chat.history") || "Lịch sử hội thoại"}
            aria-label="Chat history"
          >
            <History className="h-[19px] w-[19px] stroke-[2]" />
          </button>

          {/* New Thread Button */}
          <button
            type="button"
            onClick={onNewChat}
            className="h-9 w-9 inline-flex items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer shrink-0"
            title={t("chat.newChat") || "Cuộc trò chuyện mới"}
            aria-label="New chat thread"
          >
            <Plus className="h-[21px] w-[21px] stroke-[2.25]" />
          </button>

          {/* Close Button styling wrapper */}
          <div className="inline-flex items-center justify-center shrink-0 [&_button]:!h-9 [&_button]:!w-9 [&_button]:!inline-flex [&_button]:!items-center [&_button]:!justify-center [&_button]:!p-0 [&_button]:!m-0 [&_button]:!rounded-lg [&_button]:!text-muted-foreground [&_button]:hover:!text-foreground [&_button]:hover:!bg-muted [&_button]:!transition-colors [&_button]:!cursor-pointer [&_button]:!shrink-0 [&_button]:!border-0 [&_button]:!bg-transparent [&_button]:!static [&_button]:!transform-none [&_svg]:!h-[18px] [&_svg]:!w-[18px] [&_svg]:!stroke-[2.25]">
            {closeButton}
          </div>
        </div>
      </div>

      {latestErrorMessage ? (
        <div
          role="alert"
          className={`flex items-start gap-2.5 border-b border-destructive/30 bg-destructive/10 text-destructive ${
            isExpanded ? "px-6 sm:px-10 py-3" : "px-4 py-2.5"
          }`}
        >
          <AlertTriangle
            aria-hidden="true"
            className="mt-0.5 size-4 shrink-0"
          />
          <p className="flex-1 text-xs leading-relaxed font-medium">
            {latestErrorMessage}
          </p>
          <button
            type="button"
            onClick={onClearError}
            aria-label={t("chat.errors.dismiss")}
            className="rounded p-0.5 text-destructive/80 hover:bg-destructive/15 hover:text-destructive transition-colors cursor-pointer shrink-0"
          >
            <X aria-hidden="true" className="size-3.5" />
          </button>
        </div>
      ) : null}
    </div>
  );
}

// Keep header slot reference stable across renders so CopilotSidebar never recreates SidebarViewOverride.
const COPILOT_SIDEBAR_HEADER_SLOT = {
  children: ({
    closeButton,
    title,
  }: {
    closeButton?: React.ReactNode;
    title?: React.ReactNode;
  }) => <LogixCopilotHeaderContent closeButton={closeButton} title={title} />,
};

export interface LogixCopilotSidebarProps {
  defaultOpen?: boolean;
  agentId?: string;
  width?: number;
}

export interface LogixCopilotSidebarContentProps {
  agentId: string;
  threadId: string;
  chatResetVersion: number;
  onSelectThread: (id: string) => void;
  onNewChat: () => void;
  defaultOpen: boolean;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  width: number;
  isExpanded: boolean;
  setIsExpanded: React.Dispatch<React.SetStateAction<boolean>>;
}

export function LogixCopilotSidebarContent({
  agentId,
  threadId,
  chatResetVersion,
  onSelectThread,
  onNewChat,
  defaultOpen,
  isOpen,
  onOpenChange,
  width,
  isExpanded,
  setIsExpanded,
}: LogixCopilotSidebarContentProps) {
  const { t } = useTranslation();
  const { latestError, reportError, clearError } = useChatRuntimeError();
  const { copilotkit } = useCopilotKit();
  const { agent } = useAgent({ agentId });
  const [isHistoryOpen, setIsHistoryOpen] = React.useState(false);
  const sidebarContainerRef = React.useRef<HTMLDivElement>(null);
  useChatInputRegistration(sidebarContainerRef);
  const {
    threads,
    isLoading: isLoadingThreads,
    error: threadsError,
    fetchThreads,
    deleteThread,
  } = useChatThreads();

  const fetchThreadsRef = React.useRef(fetchThreads);
  React.useEffect(() => {
    fetchThreadsRef.current = fetchThreads;
  }, [fetchThreads]);

  // Clear previous error banner whenever a new run starts or the user switches threads.
  React.useEffect(() => {
    clearError();
  }, [threadId, chatResetVersion, clearError]);

  React.useEffect(() => {
    const coreSubscription = copilotkit.subscribe({
      onError: ({ error, code, context }) => {
        reportError({ error, code, context });
      },
    });
    const agentSubscription = agent.subscribe({
      onRunStartedEvent: () => {
        clearError();
      },
      onRunFinishedEvent: () => {
        void fetchThreadsRef.current();
      },
      onRunErrorEvent: ({ event }) => {
        reportError({
          error: new Error(event.message || "Agent run error"),
          code: CHAT_CORE_ERROR_CODES.AGENT_RUN_ERROR_EVENT,
          context: {
            runtimeErrorCode: event.code,
            event: event as unknown as Record<string, unknown>,
          },
        });
      },
      onRunFailed: ({ error }) => {
        reportError({
          error,
          code: CHAT_CORE_ERROR_CODES.AGENT_RUN_FAILED_EVENT,
        });
      },
    });
    return () => {
      coreSubscription.unsubscribe();
      agentSubscription.unsubscribe();
    };
  }, [agent, clearError, copilotkit, reportError]);

  const isProduction = process.env.NODE_ENV === "production";
  const showToolResults =
    process.env.NEXT_PUBLIC_SHOW_TOOL_RESULTS !== undefined
      ? process.env.NEXT_PUBLIC_SHOW_TOOL_RESULTS === "true"
      : !isProduction;

  useDefaultRenderTool(
    showToolResults ? undefined : HIDE_TOOL_RESULTS_CONFIG
  );

  useRenderTool({
    name: "render_a2ui",
    parameters: RENDER_A2UI_PARAMS_SCHEMA,
    render: () => <></>,
  });

  useRenderTool({
    name: "navigate_ui",
    parameters: NAVIGATE_UI_PARAMS_SCHEMA,
    render: (props) => <NavigateToolCard {...props} autoNavigate />,
  });

  const handleOpenHistory = React.useCallback(() => {
    setIsHistoryOpen(true);
    void fetchThreadsRef.current();
  }, []);

  const handleHeaderNewChat = React.useCallback(() => {
    onNewChat();
    void fetchThreadsRef.current();
  }, [onNewChat]);

  const handleToggleExpand = React.useCallback(() => {
    setIsExpanded((prev) => !prev);
  }, [setIsExpanded]);

  const headerContextValue = React.useMemo<CopilotSidebarHeaderContextValue>(
    () => ({
      threadId,
      isExpanded,
      latestErrorMessage: latestError?.message ?? null,
      onToggleExpand: handleToggleExpand,
      onOpenHistory: handleOpenHistory,
      onNewChat: handleHeaderNewChat,
      onClearError: clearError,
    }),
    [
      clearError,
      handleHeaderNewChat,
      handleOpenHistory,
      handleToggleExpand,
      isExpanded,
      latestError?.message,
      threadId,
    ]
  );

  const labelsSlot = React.useMemo(
    () => ({
      modalHeaderTitle: t("chat.appTitle") || "LogiX Copilot",
      welcomeMessageText:
        t("chat.welcomeMessage") ||
        "Xin chào! Tôi là Trợ lý AI của LogiX. Tôi có thể hỗ trợ gì cho việc quản lý vận hành kho bãi và logistics của bạn hôm nay?",
      chatInputPlaceholder:
        t("chat.inputPlaceholder") || "Nhập tin nhắn của bạn...",
    }),
    [t]
  );

  const messageViewSlot = React.useMemo(
    () => ({ transformMessages: filterVisibleChatMessages }),
    [],
  );

  const scrollViewSlot = React.useMemo(
    () =>
      ({
        resize: "instant",
        initial: "instant",
      }) as NonNullable<React.ComponentProps<typeof CopilotSidebar>["scrollView"]>,
    [],
  );

  return (
    <>
      <ChatInterruptHandler
        key={`interrupt:${threadId}:${chatResetVersion}`}
        agentId={agentId}
      />
      <CopilotSidebarHeaderContext.Provider value={headerContextValue}>
        <div ref={sidebarContainerRef} data-copilot-chat-root="" className="contents">
          <CopilotSidebar
            agentId={agentId}
            threadId={threadId}
            // Remount when thread changes so CopilotKit triggers connectAgent() and replays history from SQLite.
            key={`${threadId}:${chatResetVersion}`}
            defaultOpen={defaultOpen}
            open={isOpen}
            onOpenChange={onOpenChange}
            width={width}
            header={COPILOT_SIDEBAR_HEADER_SLOT}
            labels={labelsSlot}
            messageView={messageViewSlot}
            scrollView={scrollViewSlot}
          />
        </div>
      </CopilotSidebarHeaderContext.Provider>

      {isHistoryOpen ? (
        <ChatHistoryDrawer
          isOpen={isHistoryOpen}
          onClose={() => setIsHistoryOpen(false)}
          threads={threads}
          activeThreadId={threadId}
          onSelectThread={onSelectThread}
          onNewChat={() => {
            onNewChat();
            void fetchThreads();
          }}
          onDeleteThread={deleteThread}
          isLoading={isLoadingThreads}
          error={threadsError}
          onRetry={() => void fetchThreads()}
          isExpanded={isExpanded}
        />
      ) : null}
    </>
  );
}

export function LogixCopilotSidebar({
  defaultOpen = false,
  agentId = "default",
  width = DEFAULT_SIDEBAR_WIDTH,
}: LogixCopilotSidebarProps) {
  const { user, activeTenant } = useAuth();
  const [isOpen, setIsOpen] = React.useState(defaultOpen);
  const [isExpanded, setIsExpanded] = React.useState(false);
  const [threadId, setThreadId] = React.useState("");
  const [chatResetVersion, setChatResetVersion] = React.useState(0);

  const handleOpenChange = React.useCallback((nextOpen: boolean) => {
    setIsOpen(nextOpen);
    if (!nextOpen) {
      setIsExpanded(false);
    }
  }, []);

  React.useEffect(() => {
    const timer = setTimeout(() => {
      const scope = user?.id ? `${user.id}:${activeTenant?.id ?? ""}` : "";
      const rotated = scope ? syncThreadScope(scope) : null;
      if (rotated) {
        setThreadId(rotated);
        setChatResetVersion((v) => v + 1);
      } else {
        setThreadId(getInitialThreadId());
      }
    }, 0);

    const handleSync = () => {
      const current = getInitialThreadId();
      if (current) {
        setThreadId(current);
      }
    };

    window.addEventListener("focus", handleSync);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("focus", handleSync);
    };
  }, [activeTenant?.id, user?.id]);

  React.useEffect(() => {
    document.body.classList.toggle("copilot-sidebar-expanded", isOpen && isExpanded);

    return () => {
      document.body.classList.remove("copilot-sidebar-expanded");
    };
  }, [isExpanded, isOpen]);

  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen && isExpanded) {
        setIsExpanded(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isExpanded, isOpen]);

  // Listen for programmatic open events (e.g. from header button, command palette, or Conversation Management Center)
  React.useEffect(() => {
    let focusTimer: number | undefined;

    const handleOpenRequest = (event: Event) => {
      const customEvent = event as CustomEvent<{ prompt?: string; threadId?: string }>;
      const promptText = customEvent.detail?.prompt?.trim();
      const targetThreadId = customEvent.detail?.threadId?.trim();

      if (targetThreadId) {
        saveThreadId(targetThreadId);
        setThreadId(targetThreadId);
        setChatResetVersion((v) => v + 1);
      }

      setIsOpen(true);

      // Focus chat textarea (and populate prompt if provided) once sidebar opens
      const focusAndFill = () => {
        const inputEl = document.querySelector(
          'aside[data-copilot-sidebar] [data-testid="copilot-chat-input"] textarea, aside[data-copilot-sidebar] textarea'
        ) as HTMLTextAreaElement | null;
        if (!inputEl) return;

        if (promptText) {
          const nativeSetter = Object.getOwnPropertyDescriptor(
            window.HTMLTextAreaElement.prototype,
            "value"
          )?.set;
          if (nativeSetter) {
            nativeSetter.call(inputEl, promptText);
          } else {
            inputEl.value = promptText;
          }
          inputEl.dispatchEvent(new Event("input", { bubbles: true }));
        }
        inputEl.focus();
      };

      if (focusTimer !== undefined) {
        window.clearTimeout(focusTimer);
      }
      focusTimer = window.setTimeout(focusAndFill, 200);
    };

    window.addEventListener("logix:open-copilot", handleOpenRequest);
    return () => {
      if (focusTimer !== undefined) {
        window.clearTimeout(focusTimer);
      }
      window.removeEventListener("logix:open-copilot", handleOpenRequest);
    };
  }, []);

  const handleSelectThread = React.useCallback(
    (selectedId: string) => {
      if (selectedId === threadId) return;
      saveThreadId(selectedId);
      setThreadId(selectedId);
      setChatResetVersion((v) => v + 1);
    },
    [threadId]
  );

  const handleNewChat = React.useCallback(() => {
    const nextId = createNewThreadId();
    setThreadId(nextId);
    setChatResetVersion(0);
  }, []);

  if (!threadId) {
    return null;
  }

  return (
    <LogixCopilotSidebarContent
      agentId={agentId}
      threadId={threadId}
      chatResetVersion={chatResetVersion}
      onSelectThread={handleSelectThread}
      onNewChat={handleNewChat}
      defaultOpen={defaultOpen}
      isOpen={isOpen}
      onOpenChange={handleOpenChange}
      width={width}
      isExpanded={isExpanded}
      setIsExpanded={setIsExpanded}
    />
  );
}
