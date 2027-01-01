"use client";

import * as React from "react";
import {
  AlertTriangle,
  Check,
  Clock,
  Loader2,
  MessageSquare,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useTranslation } from "@/lib/i18n";
import type { ChatThread } from "@/features/chat/hooks/use-chat-threads";
import { cn } from "@/lib/utils";

interface ChatHistorySidebarProps {
  isOpen: boolean;
  onClose: () => void;
  threads: ChatThread[];
  activeThreadId: string;
  onSelectThread: (threadId: string) => void;
  onNewChat: () => void;
  onDeleteThread: (threadId: string) => Promise<boolean>;
  isLoading: boolean;
  error?: string | null;
  onRetry?: () => void;
  isMobileDrawer?: boolean;
}

type GroupKey = "today" | "yesterday" | "last7Days" | "older";

function getGroupKey(dateStr: string): GroupKey {
  const d = new Date(dateStr);
  const now = new Date();

  const startOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
  ).getTime();
  const startOfYesterday = startOfToday - 24 * 60 * 60 * 1000;
  const startOf7DaysAgo = startOfToday - 7 * 24 * 60 * 60 * 1000;

  const time = d.getTime();
  if (time >= startOfToday) return "today";
  if (time >= startOfYesterday) return "yesterday";
  if (time >= startOf7DaysAgo) return "last7Days";
  return "older";
}

export function ChatHistorySidebar({
  isOpen,
  onClose,
  threads,
  activeThreadId,
  onSelectThread,
  onNewChat,
  onDeleteThread,
  isLoading,
  error,
  onRetry,
  isMobileDrawer = false,
}: ChatHistorySidebarProps) {
  const { t } = useTranslation();
  const [confirmDeleteId, setConfirmDeleteId] = React.useState<string | null>(
    null,
  );
  const [isDeleting, setIsDeleting] = React.useState(false);

  React.useEffect(() => {
    if (!isMobileDrawer || !isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isMobileDrawer, isOpen, onClose]);

  const grouped = React.useMemo(() => {
    const groups: Record<GroupKey, ChatThread[]> = {
      today: [],
      yesterday: [],
      last7Days: [],
      older: [],
    };
    for (const thread of threads) {
      const key = getGroupKey(thread.updatedAt || thread.createdAt);
      groups[key].push(thread);
    }
    return groups;
  }, [threads]);

  const groupLabels: Record<GroupKey, string> = {
    today: t("chat.today"),
    yesterday: t("chat.yesterday"),
    last7Days: t("chat.last7Days"),
    older: t("chat.older"),
  };

  const groupKeys: GroupKey[] = ["today", "yesterday", "last7Days", "older"];

  async function handleConfirmDelete(e: React.MouseEvent, threadId: string) {
    e.stopPropagation();
    setIsDeleting(true);
    try {
      const success = await onDeleteThread(threadId);
      if (success && threadId === activeThreadId) {
        onNewChat();
      }
    } finally {
      setIsDeleting(false);
      setConfirmDeleteId(null);
    }
  }

  function handleCancelDelete(e: React.MouseEvent) {
    e.stopPropagation();
    setConfirmDeleteId(null);
  }

  const content = (
    <div className="flex h-full w-full flex-col border-r border-border/70 bg-sidebar text-sidebar-foreground">
      {/* Sidebar Header */}
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-border/70 px-4 sm:h-16">
        <div className="flex items-center gap-2 text-sm font-semibold sm:text-base">
          <Clock className="size-4 text-primary" />
          <span>{t("chat.chatHistory")}</span>
        </div>
        {isMobileDrawer ? (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-8 cursor-pointer rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground"
            onClick={onClose}
            title={t("chat.closeHistory")}
            aria-label={t("chat.closeHistory")}
          >
            <X className="size-4" />
          </Button>
        ) : null}
      </div>

      {/* New Chat Button */}
      <div className="p-3">
        <Button
          type="button"
          onClick={() => {
            onNewChat();
            if (isMobileDrawer) onClose();
          }}
          className="h-9 w-full cursor-pointer justify-start gap-2 rounded-xl px-3 text-sm font-medium shadow-xs"
        >
          <Plus className="size-4 shrink-0" />
          <span className="truncate">{t("chat.newChat")}</span>
        </Button>
      </div>

      {/* Threads List */}
      <div className="flex-1 select-none space-y-4 overflow-y-auto px-2 pb-4 scrollbar-thin">
        {isLoading && threads.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 py-12 text-muted-foreground">
            <Loader2 className="size-5 animate-spin text-primary" />
            <span className="text-xs">{t("chat.initializingHistory")}</span>
          </div>
        ) : error && threads.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2.5 px-4 py-12 text-center text-muted-foreground">
            <div className="flex size-10 items-center justify-center rounded-full bg-destructive/10 text-destructive">
              <AlertTriangle className="size-5" />
            </div>
            <p className="text-xs font-medium text-foreground">
              {t("chat.historyLoadError")}
            </p>
            {onRetry ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onRetry}
                className="h-7 cursor-pointer gap-1.5 text-xs"
              >
                <RefreshCw className="size-3" />
                {t("chat.retry")}
              </Button>
            ) : null}
          </div>
        ) : threads.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-4 py-12 text-center text-muted-foreground">
            <div className="mb-2 flex size-10 items-center justify-center rounded-full bg-muted/60">
              <MessageSquare className="size-5 text-muted-foreground/60" />
            </div>
            <p className="text-xs font-medium text-muted-foreground">
              {t("chat.noHistory")}
            </p>
          </div>
        ) : (
          groupKeys.map((key) => {
            const items = grouped[key];
            if (items.length === 0) return null;

            return (
              <div key={key} className="space-y-1">
                <div className="px-2 py-1 text-[11px] font-bold uppercase tracking-wider text-muted-foreground/70">
                  {groupLabels[key]}
                </div>
                <div className="space-y-0.5">
                  {items.map((item) => {
                    const isActive = item.threadId === activeThreadId;
                    const isConfirming = confirmDeleteId === item.threadId;

                    return (
                      <div
                        key={item.threadId}
                        role="button"
                        tabIndex={0}
                        onClick={() => {
                          if (isConfirming) return;
                          onSelectThread(item.threadId);
                          if (isMobileDrawer) onClose();
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            if (isConfirming) return;
                            onSelectThread(item.threadId);
                            if (isMobileDrawer) onClose();
                          }
                        }}
                        className={cn(
                          "group relative flex w-full cursor-pointer items-center justify-between rounded-xl border px-2.5 py-2 text-left text-xs transition-all",
                          isActive
                            ? "border-primary/25 bg-primary/10 font-medium text-primary"
                            : "border-transparent text-muted-foreground hover:bg-accent/80 hover:text-foreground",
                        )}
                      >
                        <div className="flex min-w-0 items-center gap-2 pr-2">
                          <MessageSquare
                            className={cn(
                              "size-3.5 shrink-0",
                              isActive
                                ? "text-primary"
                                : "text-muted-foreground/60 group-hover:text-foreground",
                            )}
                          />
                          <span className="truncate">
                            {item.title || t("chat.untitledThread")}
                          </span>
                        </div>

                        <div
                          className="flex shrink-0 items-center"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {isConfirming ? (
                            <div className="flex items-center gap-1 rounded-lg border border-border bg-background/95 p-0.5 shadow-xs">
                              <button
                                type="button"
                                disabled={isDeleting}
                                onClick={(e) =>
                                  handleConfirmDelete(e, item.threadId)
                                }
                                className="flex size-6 cursor-pointer items-center justify-center rounded text-destructive transition-colors hover:bg-destructive/10"
                                title={t("chat.delete")}
                                aria-label={t("chat.delete")}
                              >
                                {isDeleting ? (
                                  <Loader2 className="size-3.5 animate-spin" />
                                ) : (
                                  <Check className="size-3.5" />
                                )}
                              </button>
                              <button
                                type="button"
                                disabled={isDeleting}
                                onClick={handleCancelDelete}
                                className="flex size-6 cursor-pointer items-center justify-center rounded text-muted-foreground transition-colors hover:bg-muted"
                                title={t("chat.cancel")}
                                aria-label={t("chat.cancel")}
                              >
                                <X className="size-3.5" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setConfirmDeleteId(item.threadId);
                              }}
                              className={cn(
                                "flex size-6 cursor-pointer items-center justify-center rounded text-muted-foreground transition-all hover:bg-destructive/10 hover:text-destructive",
                                isActive
                                  ? "opacity-90"
                                  : "opacity-0 group-hover:opacity-100",
                              )}
                              title={t("chat.deleteChat")}
                              aria-label={t("chat.deleteChat")}
                            >
                              <Trash2 className="size-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );

  if (isMobileDrawer) {
    if (!isOpen) return null;
    return (
      <div
        className="fixed inset-0 z-50 flex md:hidden"
        role="dialog"
        aria-modal="true"
      >
        <div
          className="fixed inset-0 bg-black/50 backdrop-blur-xs transition-opacity"
          onClick={onClose}
          aria-hidden="true"
        />
        <div className="relative z-10 h-full w-[280px] max-w-[85vw] shadow-2xl">
          {content}
        </div>
      </div>
    );
  }

  return (
    <aside
      className={cn(
        "hidden h-full shrink-0 transition-all duration-300 ease-in-out md:block",
        isOpen ? "w-[260px] lg:w-[280px]" : "w-0 overflow-hidden border-none",
      )}
    >
      <div className="h-full w-[260px] lg:w-[280px]">{content}</div>
    </aside>
  );
}
