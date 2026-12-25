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

export interface LogixCopilotSidebarProps {
  defaultOpen?: boolean;
  agentId?: string;
  width?: number;
}

interface LogixCopilotSidebarContentProps {
  agentId: string;
  threadId: string;
  chatResetVersion: number;
  onSelectThread: (id: string) => void;
  onNewChat: () => void;
  defaultOpen: boolean;
  width: number;
  isExpanded: boolean;
  setIsExpanded: React.Dispatch<React.SetStateAction<boolean>>;
}

function LogixCopilotSidebarContent({
  agentId,
  threadId,
  chatResetVersion,
  onSelectThread,
  onNewChat,
  defaultOpen,
  width,
  isExpanded,
  setIsExpanded,
}: LogixCopilotSidebarContentProps) {
  const { t } = useTranslation();
  const { latestError, reportError, clearError } = useChatRuntimeError();
  const { copilotkit } = useCopilotKit();
  const { agent } = useAgent({ agentId });
  const [isHistoryOpen, setIsHistoryOpen] = React.useState(false);
  const { threads, isLoading: isLoadingThreads, fetchThreads, deleteThread } =
    useChatThreads();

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

  const fetchThreadsRef = React.useRef(fetchThreads);
  React.useEffect(() => {
    fetchThreadsRef.current = fetchThreads;
  }, [fetchThreads]);

  const handleOpenHistory = React.useCallback(() => {
    setIsHistoryOpen(true);
    void fetchThreadsRef.current();
  }, []);

  const handleHeaderNewChat = React.useCallback(() => {
    onNewChat();
    void fetchThreadsRef.current();
  }, [onNewChat]);

  const headerSlot = React.useMemo(
    () => ({
      children: ({
        closeButton,
        title,
      }: {
        closeButton?: React.ReactNode;
        title?: React.ReactNode;
      }) => (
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
                  onClick={() => setIsExpanded((prev) => !prev)}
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
                onClick={handleOpenHistory}
                className="h-9 w-9 inline-flex items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer shrink-0"
                title={t("chat.history") || "Lịch sử hội thoại"}
                aria-label="Chat history"
              >
                <History className="h-[19px] w-[19px] stroke-[2]" />
              </button>

              {/* New Thread Button */}
              <button
                type="button"
                onClick={handleHeaderNewChat}
                className="h-9 w-9 inline-flex items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer shrink-0"
                title={t("chat.newChat") || "Cuộc trò chuyện mới"}
                aria-label="New chat thread"
              >
                <Plus className="h-[21px] w-[21px] stroke-[2.25]" />
              </button>

              {/* Close Button with expand reset */}
              <div
                onClick={() => {
                  if (isExpanded) setIsExpanded(false);
                }}
                className="inline-flex items-center justify-center shrink-0 [&_button]:!h-9 [&_button]:!w-9 [&_button]:!inline-flex [&_button]:!items-center [&_button]:!justify-center [&_button]:!p-0 [&_button]:!m-0 [&_button]:!rounded-lg [&_button]:!text-muted-foreground [&_button]:hover:!text-foreground [&_button]:hover:!bg-muted [&_button]:!transition-colors [&_button]:!cursor-pointer [&_button]:!shrink-0 [&_button]:!border-0 [&_button]:!bg-transparent [&_button]:!static [&_button]:!transform-none [&_svg]:!h-[18px] [&_svg]:!w-[18px] [&_svg]:!stroke-[2.25]"
              >
                {closeButton}
              </div>
            </div>
          </div>

          {latestError ? (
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
                {latestError.message}
              </p>
              <button
                type="button"
                onClick={clearError}
                aria-label={t("chat.errors.dismiss")}
                className="rounded p-0.5 text-destructive/80 hover:bg-destructive/15 hover:text-destructive transition-colors cursor-pointer shrink-0"
              >
                <X aria-hidden="true" className="size-3.5" />
              </button>
            </div>
          ) : null}
        </div>
      ),
    }),
    [
      clearError,
      handleHeaderNewChat,
      handleOpenHistory,
      isExpanded,
      latestError,
      setIsExpanded,
      t,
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
      <CopilotSidebar
        agentId={agentId}
        threadId={threadId}
        // Remount when thread changes so CopilotKit triggers connectAgent() and replays history from SQLite.
        key={`${threadId}:${chatResetVersion}`}
        defaultOpen={defaultOpen}
        width={isExpanded ? "100vw" : width}
        header={headerSlot}
        labels={labelsSlot}
        messageView={messageViewSlot}
        scrollView={scrollViewSlot}
      />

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
  const [isExpanded, setIsExpanded] = React.useState(false);
  const [threadId, setThreadId] = React.useState("");
  const [chatResetVersion, setChatResetVersion] = React.useState(0);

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
    document.body.classList.toggle("copilot-sidebar-expanded", isExpanded);

    return () => {
      document.body.classList.remove("copilot-sidebar-expanded");
    };
  }, [isExpanded]);

  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isExpanded) {
        setIsExpanded(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isExpanded]);

  // Listen for programmatic open events (e.g. from header button, command palette, or Conversation Management Center)
  React.useEffect(() => {
    const handleOpenRequest = (event: Event) => {
      const customEvent = event as CustomEvent<{ prompt?: string; threadId?: string }>;
      const promptText = customEvent.detail?.prompt?.trim();
      const targetThreadId = customEvent.detail?.threadId?.trim();

      if (targetThreadId) {
        saveThreadId(targetThreadId);
        setThreadId(targetThreadId);
        setChatResetVersion((v) => v + 1);
      }

      const openSidebarIfClosed = () => {
        const toggleBtn = document.querySelector(
          'button[data-slot="chat-toggle-button"], button[data-testid="copilot-chat-toggle"], [data-copilot-sidebar-trigger], button[aria-label*="Copilot"], button[aria-label*="Chat"], button[data-testid="copilot-trigger"]'
        ) as HTMLButtonElement | null;
        const aside = document.querySelector(
          "aside[data-copilot-sidebar]"
        ) as HTMLElement | null;

        const isClosed =
          toggleBtn?.getAttribute("data-state") === "closed" ||
          aside?.getAttribute("aria-hidden") === "true";

        if (toggleBtn && isClosed) {
          toggleBtn.click();
        }
      };

      // Trigger after Radix Dialog closes so pointer/focus events don't conflict
      window.setTimeout(openSidebarIfClosed, 30);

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

      window.setTimeout(focusAndFill, 200);
    };

    window.addEventListener("logix:open-copilot", handleOpenRequest);
    return () =>
      window.removeEventListener("logix:open-copilot", handleOpenRequest);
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
      width={width}
      isExpanded={isExpanded}
      setIsExpanded={setIsExpanded}
    />
  );
}
