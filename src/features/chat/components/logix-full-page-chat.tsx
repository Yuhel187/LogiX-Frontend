"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Clock,
  Globe,
  LayoutDashboard,
  Loader2,
  LogOut,
  Moon,
  MoreVertical,
  PanelLeft,
  Plus,
  Route,
  Settings,
  Sparkles,
  Sun,
  TrendingUp,
  AlertOctagon,
  PackageSearch,
  X,
} from "lucide-react";
import {
  CopilotChat,
  useAgent,
  useCopilotKit,
  useDefaultRenderTool,
  useRenderTool,
} from "@copilotkit/react-core/v2";
import { useTheme } from "next-themes";
import { z } from "zod";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { LanguageToggle } from "@/components/shared/language-toggle";
import { ThemeToggle } from "@/components/shared/theme-toggle";
import { useAuth } from "@/lib/auth";
import { LOGIN_ROUTE, WORKSPACE_HOME_ROUTE } from "@/lib/config/routes";
import { useTranslation } from "@/lib/i18n";
import { CHAT_CORE_ERROR_CODES } from "@/features/chat/lib/chat-errors";
import { useChatThreads } from "@/features/chat/hooks/use-chat-threads";
import {
  useChatActions,
  useChatInputRegistration,
} from "@/features/chat/contexts/chat-actions-context";
import { getModelConfigApi } from "@/features/ai-config/api/model-config.api";
import { filterVisibleChatMessages } from "@/features/chat/lib/visible-messages";
import {
  clearSessionAndThread,
  createNewThreadId,
  getInitialThreadId,
  saveThreadId,
  syncThreadScope,
} from "@/features/chat/lib/session";
import { ChatHistorySidebar } from "./chat-history-sidebar";
import { ChatInterruptHandler } from "./chat-interrupt-handler";
import { useChatRuntimeError } from "./copilot-chat-provider";
import {
  NAVIGATE_UI_PARAMS_SCHEMA,
  NavigateToolCard,
} from "./navigate-tool-renderer";

const DEFAULT_AGENT_ID = "default";
const HIDE_TOOL_RESULTS_CONFIG = { render: () => <></> };
const RENDER_A2UI_PARAMS_SCHEMA = z.object({}).passthrough();

function updateUrlThreadId(id: string) {
  if (typeof window === "undefined") return;
  try {
    const url = new URL(window.location.href);
    if (id) {
      url.searchParams.set("threadId", id);
    } else {
      url.searchParams.delete("threadId");
    }
    window.history.replaceState({}, "", url.toString());
  } catch {
    // Ignore history API restrictions
  }
}

interface LogixFullPageChatContentProps {
  threadId: string;
  chatResetVersion: number;
  onSelectThread: (id: string) => void;
  onNewChat: () => void;
  showToolResults: boolean;
}

function LogixFullPageChatContent({
  threadId,
  chatResetVersion,
  onSelectThread,
  onNewChat,
  showToolResults,
}: LogixFullPageChatContentProps) {
  const router = useRouter();
  const { t, locale, setLocale } = useTranslation();
  const { resolvedTheme, setTheme } = useTheme();
  const { user, activeTenant, isSuperAdmin, logout } = useAuth();
  const { latestError, reportError, clearError } = useChatRuntimeError();
  const { copilotkit } = useCopilotKit();
  const { agent } = useAgent({ agentId: DEFAULT_AGENT_ID });
  const {
    threads,
    isLoading: isLoadingThreads,
    error: threadsError,
    fetchThreads,
    deleteThread,
  } = useChatThreads();

  const chatActions = useChatActions();
  const [activeModelLabel, setActiveModelLabel] = React.useState<string | null>(null);
  const [isSidebarOpen, setIsSidebarOpen] = React.useState(true);
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = React.useState(false);
  const chatContainerRef = React.useRef<HTMLDivElement>(null);

  useChatInputRegistration(chatContainerRef);

  React.useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    getModelConfigApi(controller.signal)
      .then((cfg) => {
        if (cancelled) return;
        const model = cfg?.model?.trim();
        if (model) {
          setActiveModelLabel(model.includes("/") ? model.split("/").pop() || model : model);
        }
      })
      .catch(() => {
        // Users without model-config read permission silently skip the badge.
      });
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [activeTenant?.id]);

  const visibleMessages = filterVisibleChatMessages(agent.messages ?? []);
  const showStarterPrompts = Boolean(threadId) && visibleMessages.length === 0 && !agent.isRunning;

  const starterPrompts = React.useMemo(
    () => [
      {
        key: "stockout",
        icon: AlertOctagon,
        title: t("chat.starters.stockoutTitle"),
        prompt: t("chat.starters.stockoutPrompt"),
      },
      {
        key: "forecast",
        icon: TrendingUp,
        title: t("chat.starters.forecastTitle"),
        prompt: t("chat.starters.forecastPrompt"),
      },
      {
        key: "orders",
        icon: PackageSearch,
        title: t("chat.starters.ordersTitle"),
        prompt: t("chat.starters.ordersPrompt"),
      },
      {
        key: "route",
        icon: Route,
        title: t("chat.starters.routeTitle"),
        prompt: t("chat.starters.routePrompt"),
      },
    ],
    [t],
  );

  // Clear previous error banner whenever switching threads or resetting chat.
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
        void fetchThreads();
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
  }, [agent, clearError, copilotkit, fetchThreads, reportError]);

  useDefaultRenderTool(
    showToolResults ? undefined : HIDE_TOOL_RESULTS_CONFIG,
  );

  // The A2UI middleware renders the visual surface from render_a2ui; hide the raw tool card.
  useRenderTool({
    name: "render_a2ui",
    parameters: RENDER_A2UI_PARAMS_SCHEMA,
    render: () => <></>,
  });

  useRenderTool({
    name: "navigate_ui",
    parameters: NAVIGATE_UI_PARAMS_SCHEMA,
    render: (props) => <NavigateToolCard {...props} autoNavigate={false} />,
  });

  const handleToggleSidebar = () => {
    setIsSidebarOpen((prev) => {
      const next = !prev;
      if (next) {
        void fetchThreads();
      }
      return next;
    });
  };

  const handleToggleMobileDrawer = () => {
    setIsMobileDrawerOpen((prev) => {
      const next = !prev;
      if (next) {
        void fetchThreads();
      }
      return next;
    });
  };

  const handleHeaderNewChat = () => {
    onNewChat();
    void fetchThreads();
  };

  const handleLogout = async () => {
    clearSessionAndThread();
    await logout();
    router.replace(LOGIN_ROUTE);
  };

  const labelsSlot = React.useMemo(
    () => ({
      modalHeaderTitle: t("chat.appTitle"),
      welcomeMessageText: t("chat.welcomeMessage"),
      chatInputPlaceholder: t("chat.inputPlaceholder"),
    }),
    [t],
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
      }) as NonNullable<React.ComponentProps<typeof CopilotChat>["scrollView"]>,
    [],
  );

  const userInitial = user?.displayName
    ? user.displayName.slice(0, 2).toUpperCase()
    : (user?.email?.charAt(0).toUpperCase() ?? "LX");
  const isDark = resolvedTheme === "dark";

  return (
    <main
      className="flex h-dvh w-full overflow-hidden bg-background font-sans text-foreground"
      data-hide-tool-calls={!showToolResults}
    >
      {/* Desktop Collapsible History Sidebar */}
      <ChatHistorySidebar
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
        threads={threads}
        activeThreadId={threadId}
        onSelectThread={onSelectThread}
        onNewChat={handleHeaderNewChat}
        onDeleteThread={deleteThread}
        isLoading={isLoadingThreads}
        error={threadsError}
        onRetry={() => void fetchThreads()}
        isMobileDrawer={false}
      />

      {/* Mobile Slide-In History Drawer */}
      <ChatHistorySidebar
        isOpen={isMobileDrawerOpen}
        onClose={() => setIsMobileDrawerOpen(false)}
        threads={threads}
        activeThreadId={threadId}
        onSelectThread={onSelectThread}
        onNewChat={handleHeaderNewChat}
        onDeleteThread={deleteThread}
        isLoading={isLoadingThreads}
        error={threadsError}
        onRetry={() => void fetchThreads()}
        isMobileDrawer={true}
      />

      {/* Main Column */}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <header className="z-20 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-border/70 bg-background/95 px-3 backdrop-blur-md sm:h-16 sm:px-5">
          {/* Header Left */}
          <div className="flex min-w-0 items-center gap-2 sm:gap-2.5">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={handleToggleSidebar}
              className="hidden size-9 shrink-0 cursor-pointer rounded-xl text-muted-foreground transition-colors hover:bg-accent hover:text-foreground md:flex"
              title={t("chat.history")}
              aria-label={t("chat.history")}
            >
              <PanelLeft className="size-4.5" />
            </Button>

            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={handleToggleMobileDrawer}
              className="flex size-9 shrink-0 cursor-pointer rounded-xl text-muted-foreground transition-colors hover:bg-accent hover:text-foreground md:hidden"
              title={t("chat.history")}
              aria-label={t("chat.history")}
            >
              <PanelLeft className="size-4.5" />
            </Button>

            <div className="flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border/60 bg-background shadow-xs">
              <Image
                src="/fav_logo_logix.png"
                alt="LogiX Logo"
                width={32}
                height={32}
                className="size-full object-contain p-0.5"
              />
            </div>

            <h1 className="truncate text-base font-bold tracking-tight text-foreground sm:text-lg">
              {t("chat.appTitle")}
            </h1>

            {activeModelLabel && activeTenant?.id ? (
              <Link
                href={`/organization/${activeTenant.id}`}
                className="hidden items-center gap-1.5 rounded-full border border-primary/25 bg-primary/8 px-2.5 py-1 text-[11px] font-semibold text-primary transition-colors hover:bg-primary/15 sm:inline-flex"
                title={activeModelLabel}
              >
                <Sparkles className="size-3 shrink-0" />
                <span className="max-w-[160px] truncate">{activeModelLabel}</span>
              </Link>
            ) : null}
          </div>

          {/* Desktop Controls */}
          <div className="hidden shrink-0 items-center gap-2 md:flex">
            <Button
              asChild
              variant="outline"
              size="sm"
              className="h-9 cursor-pointer gap-1.5 rounded-xl border-border/80 px-3 text-muted-foreground shadow-none hover:bg-accent hover:text-foreground"
            >
              <Link href={WORKSPACE_HOME_ROUTE}>
                <LayoutDashboard className="size-4" />
                <span>{t("chat.backToWorkspace")}</span>
              </Link>
            </Button>

            <Button
              type="button"
              size="sm"
              className="h-9 cursor-pointer gap-1.5 rounded-xl px-3.5 font-semibold shadow-xs"
              onClick={handleHeaderNewChat}
              title={t("chat.newChat")}
            >
              <Plus className="size-4" />
              <span>{t("chat.newChatShort")}</span>
            </Button>

            <LanguageToggle />
            <ThemeToggle />

            <div className="mx-1 h-5 w-px bg-border/60" />

            <DropdownMenu modal={false}>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  className="flex h-10 cursor-pointer items-center gap-2.5 rounded-xl border border-border/70 bg-background/70 px-2.5 transition-all hover:bg-accent/80"
                >
                  <Avatar className="size-7.5 overflow-hidden rounded-lg border border-border/80">
                    <AvatarImage
                      src={user?.avatarUrl || ""}
                      alt={user?.displayName || "Avatar"}
                      className="object-cover"
                    />
                    <AvatarFallback className="bg-primary/10 text-xs font-bold text-primary">
                      {userInitial}
                    </AvatarFallback>
                  </Avatar>
                  <div className="hidden min-w-0 text-left lg:block">
                    <p className="max-w-[120px] truncate text-xs font-semibold leading-tight text-foreground">
                      {user?.displayName || "LogiX User"}
                    </p>
                    <p className="mt-0.5 text-[10px] font-semibold uppercase leading-tight tracking-wider text-muted-foreground">
                      {isSuperAdmin
                        ? t("admin.account.superAdmin")
                        : activeTenant?.role || t("header.userRole")}
                    </p>
                  </div>
                  <ChevronDown className="size-3.5 text-muted-foreground" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="end"
                className="w-72 rounded-2xl border border-border/70 bg-popover/95 p-2 shadow-2xl backdrop-blur-md"
              >
                <DropdownMenuLabel className="p-2 pb-2.5">
                  <div className="flex flex-col space-y-1">
                    <p className="text-sm font-bold text-foreground">
                      {user?.displayName || "LogiX User"}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {user?.email || ""}
                    </p>
                    {activeTenant?.name ? (
                      <div className="pt-1">
                        <span className="inline-flex items-center gap-1.5 rounded-lg border border-primary/20 bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary">
                          <CheckCircle2 className="size-3.5" />
                          {activeTenant.name}
                        </span>
                      </div>
                    ) : null}
                  </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator className="my-1" />
                <DropdownMenuGroup className="space-y-0.5">
                  <DropdownMenuItem
                    asChild
                    className="cursor-pointer gap-3 rounded-xl px-3 py-2.5 text-sm font-medium hover:bg-accent"
                  >
                    <Link
                      href="/settings/account"
                      className="flex w-full items-center gap-3"
                    >
                      <Settings className="size-4 text-muted-foreground" />
                      <span>{t("userMenu.settings")}</span>
                    </Link>
                  </DropdownMenuItem>
                </DropdownMenuGroup>
                <DropdownMenuSeparator className="my-1" />
                <DropdownMenuItem
                  onClick={() => void handleLogout()}
                  className="cursor-pointer gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-destructive hover:bg-destructive/10 focus:text-destructive"
                >
                  <LogOut className="size-4" />
                  <span>{t("userMenu.logout")}</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>

          {/* Mobile Controls */}
          <div className="flex shrink-0 items-center gap-1.5 md:hidden">
            <Button
              type="button"
              size="sm"
              className="h-9 cursor-pointer gap-1 rounded-xl px-2.5 text-xs font-semibold shadow-xs"
              onClick={handleHeaderNewChat}
              title={t("chat.newChat")}
            >
              <Plus className="size-4" />
              <span>{t("chat.newChatShort")}</span>
            </Button>

            <DropdownMenu modal={false}>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-9 cursor-pointer rounded-xl text-muted-foreground hover:bg-accent hover:text-foreground"
                  title={t("chat.moreOptions")}
                  aria-label={t("chat.moreOptions")}
                >
                  <MoreVertical className="size-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-60 p-1.5 shadow-xl">
                <DropdownMenuItem
                  className="cursor-pointer gap-2.5 py-2.5 text-xs font-medium"
                  onClick={handleToggleMobileDrawer}
                >
                  <Clock className="size-4 text-muted-foreground" />
                  <span>{t("chat.history")}</span>
                </DropdownMenuItem>

                <DropdownMenuItem
                  asChild
                  className="cursor-pointer gap-2.5 py-2.5 text-xs font-medium"
                >
                  <Link href={WORKSPACE_HOME_ROUTE}>
                    <LayoutDashboard className="size-4 text-muted-foreground" />
                    <span>{t("chat.backToWorkspace")}</span>
                  </Link>
                </DropdownMenuItem>

                <DropdownMenuItem
                  className="flex cursor-pointer items-center justify-between py-2.5"
                  onClick={() => setLocale(locale === "vi" ? "en" : "vi")}
                >
                  <div className="flex items-center gap-2.5">
                    <Globe className="size-4 text-muted-foreground" />
                    <span className="text-xs font-medium">
                      {t("chat.language")}
                    </span>
                  </div>
                  <span className="rounded-md bg-muted px-2 py-0.5 text-xs font-bold text-primary">
                    {locale.toUpperCase()}
                  </span>
                </DropdownMenuItem>

                <DropdownMenuItem
                  className="cursor-pointer gap-2.5 py-2.5 text-xs font-medium"
                  onClick={() => setTheme(isDark ? "light" : "dark")}
                >
                  {isDark ? (
                    <Sun className="size-4 text-amber-400" />
                  ) : (
                    <Moon className="size-4 text-muted-foreground" />
                  )}
                  <span>
                    {isDark ? t("chat.lightMode") : t("chat.darkMode")}
                  </span>
                </DropdownMenuItem>

                <DropdownMenuSeparator className="my-1" />

                <div className="mb-1 flex items-center gap-2.5 rounded-xl bg-muted/40 p-2">
                  <Avatar className="size-8 rounded-lg border border-border/80">
                    <AvatarImage
                      src={user?.avatarUrl || ""}
                      alt={user?.displayName || "Avatar"}
                    />
                    <AvatarFallback className="bg-primary/10 text-xs font-bold text-primary">
                      {userInitial}
                    </AvatarFallback>
                  </Avatar>
                  <div className="flex min-w-0 flex-col">
                    <span className="truncate text-xs font-bold text-foreground">
                      {user?.displayName || "LogiX User"}
                    </span>
                    <span className="truncate text-[11px] text-muted-foreground">
                      {user?.email || ""}
                    </span>
                  </div>
                </div>

                <DropdownMenuItem
                  asChild
                  className="cursor-pointer gap-2.5 py-2 text-xs font-medium"
                >
                  <Link href="/settings/account">
                    <Settings className="size-4 text-muted-foreground" />
                    <span>{t("userMenu.settings")}</span>
                  </Link>
                </DropdownMenuItem>

                <DropdownMenuItem
                  onClick={() => void handleLogout()}
                  className="cursor-pointer gap-2.5 py-2 text-xs font-semibold text-destructive focus:text-destructive"
                >
                  <LogOut className="size-4" />
                  <span>{t("userMenu.logout")}</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        {latestError ? (
          <div
            role="alert"
            className="flex shrink-0 items-start gap-2.5 border-b border-destructive/30 bg-destructive/10 px-4 py-2.5 text-destructive sm:px-6"
          >
            <AlertTriangle
              aria-hidden="true"
              className="mt-0.5 size-4 shrink-0"
            />
            <p className="flex-1 text-xs font-medium leading-relaxed">
              {latestError.message}
            </p>
            <button
              type="button"
              onClick={clearError}
              aria-label={t("chat.errors.dismiss")}
              className="shrink-0 cursor-pointer rounded p-0.5 text-destructive/80 transition-colors hover:bg-destructive/15 hover:text-destructive"
            >
              <X aria-hidden="true" className="size-3.5" />
            </button>
          </div>
        ) : null}

        {/* Chat Body */}
        <div
          ref={chatContainerRef}
          data-copilot-chat-root=""
          className="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-background"
        >
          {threadId ? (
            <div className="relative mx-auto flex h-full w-full max-w-5xl flex-1 flex-col overflow-hidden">
              {showStarterPrompts ? (
                <div className="pointer-events-none absolute inset-x-0 top-6 z-10 flex justify-center px-4 sm:top-10">
                  <div className="pointer-events-auto w-full max-w-2xl rounded-2xl border border-border/70 bg-card/85 p-4 shadow-sm backdrop-blur-sm">
                    <div className="mb-3 flex items-center gap-2">
                      <Sparkles className="size-4 text-primary" />
                      <div>
                        <p className="text-xs font-semibold text-foreground">
                          {t("chat.starters.title")}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          {t("chat.starters.subtitle")}
                        </p>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {starterPrompts.map((item) => {
                        const Icon = item.icon;
                        return (
                          <button
                            key={item.key}
                            type="button"
                            onClick={() => chatActions?.sendMessage(item.prompt)}
                            className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-border/70 bg-background/80 p-3 text-left transition-colors hover:border-primary/40 hover:bg-primary/5"
                          >
                            <Icon className="mt-0.5 size-4 shrink-0 text-primary" />
                            <span className="min-w-0 flex-1">
                              <span className="block text-xs font-semibold text-foreground">
                                {item.title}
                              </span>
                              <span className="mt-0.5 line-clamp-2 block text-[11px] text-muted-foreground">
                                {item.prompt}
                              </span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              ) : null}
              <ChatInterruptHandler
                key={`interrupt:${threadId}:${chatResetVersion}`}
                agentId={DEFAULT_AGENT_ID}
              />
              <CopilotChat
                agentId={DEFAULT_AGENT_ID}
                key={`${threadId}:${chatResetVersion}`}
                threadId={threadId}
                labels={labelsSlot}
                messageView={messageViewSlot}
                scrollView={scrollViewSlot}
                className="h-full w-full"
              />
            </div>
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-3 bg-muted/20">
              <div className="flex size-12 items-center justify-center rounded-2xl border border-primary/20 bg-primary/10 text-primary">
                <Loader2 className="size-5 animate-spin" />
              </div>
              <p className="text-sm font-medium text-muted-foreground">
                {t("chat.initializingChat")}
              </p>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}

export function LogixFullPageChat() {
  const { user, activeTenant } = useAuth();
  const [threadId, setThreadId] = React.useState("");
  const [chatResetVersion, setChatResetVersion] = React.useState(0);

  const isProduction = process.env.NODE_ENV === "production";
  const showToolResults =
    process.env.NEXT_PUBLIC_SHOW_TOOL_RESULTS !== undefined
      ? process.env.NEXT_PUBLIC_SHOW_TOOL_RESULTS === "true"
      : !isProduction;

  React.useEffect(() => {
    const timer = setTimeout(() => {
      const scope = user?.id ? `${user.id}:${activeTenant?.id ?? ""}` : "";
      const rotated = scope ? syncThreadScope(scope) : null;
      const nextThreadId = rotated ?? getInitialThreadId();
      setThreadId(nextThreadId);
      updateUrlThreadId(nextThreadId);
      if (rotated) {
        setChatResetVersion((v) => v + 1);
      }
    }, 0);
    return () => clearTimeout(timer);
  }, [activeTenant?.id, user?.id]);

  const handleSelectThread = React.useCallback(
    (selectedId: string) => {
      if (selectedId === threadId) return;
      saveThreadId(selectedId);
      setThreadId(selectedId);
      updateUrlThreadId(selectedId);
      setChatResetVersion((v) => v + 1);
    },
    [threadId],
  );

  const handleNewChat = React.useCallback(() => {
    const nextId = createNewThreadId();
    setThreadId(nextId);
    updateUrlThreadId(nextId);
    setChatResetVersion(0);
  }, []);

  return (
    <LogixFullPageChatContent
      threadId={threadId}
      chatResetVersion={chatResetVersion}
      onSelectThread={handleSelectThread}
      onNewChat={handleNewChat}
      showToolResults={showToolResults}
    />
  );
}
