"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Archive,
  Bell,
  Check,
  CheckCheck,
  Copy,
  ExternalLink,
  Loader2,
  Megaphone,
  RefreshCw,
  Search,
  AlertTriangle,
} from "lucide-react";
import { MarkdownContent } from "@/components/shared/markdown-content";
import { PageHeader } from "@/components/shared/page-header";
import { PageShell } from "@/components/shared/page-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/lib/auth";
import {
  BROADCASTS_ROUTE,
  NOTIFICATIONS_ROUTE,
} from "@/lib/config/routes";
import { isApiError } from "@/lib/api";
import { useTranslation } from "@/lib/i18n";
import { stripMarkdown } from "@/lib/markdown";
import { cn } from "@/lib/utils";
import { listNotificationsApi } from "../api/notifications.api";
import { NOTIFICATION_BROADCAST_PERMISSIONS } from "../constants/notification-permissions";
import {
  formatFullDateTime,
  formatRelativeTime,
  getNotificationVisual,
} from "../lib/notification-visuals";
import {
  getSafeNotificationLink,
  NOTIFICATION_SEVERITIES,
  NOTIFICATION_TYPES,
  type NotificationItem,
} from "../schemas/notification.schema";
import { useNotifications } from "./notification-provider";

type InboxFilterTab = "all" | "unread" | "archived";

const PAGE_LIMIT = 30;

function resolveTypeLabel(
  type: string,
  t: (key: string) => string,
): string {
  const knownTypes = new Set<string>(Object.values(NOTIFICATION_TYPES));
  if (knownTypes.has(type)) {
    const key = `notifications.types.${type}`;
    const resolved = t(key);
    if (resolved !== key) return resolved;
  }
  return type;
}

function severityBadgeVariant(
  severity: string,
): "destructive" | "outline" | "secondary" {
  if (severity === NOTIFICATION_SEVERITIES.CRITICAL) return "destructive";
  if (severity === NOTIFICATION_SEVERITIES.WARNING) return "outline";
  return "secondary";
}

function severityBadgeClass(severity: string): string {
  if (severity === NOTIFICATION_SEVERITIES.WARNING) {
    return "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-400";
  }
  return "";
}

export function NotificationsInboxScreen() {
  const { t, locale } = useTranslation();
  const { activeTenant, isSuperAdmin, hasAnyPermission } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryId = searchParams.get("id");

  const {
    items: providerItems,
    unreadCount,
    markRead,
    markAllRead,
    archive,
    refresh: refreshProvider,
  } = useNotifications();

  const canAccessBroadcastCenter =
    isSuperAdmin ||
    hasAnyPermission([
      NOTIFICATION_BROADCAST_PERMISSIONS.READ,
      NOTIFICATION_BROADCAST_PERMISSIONS.SEND,
    ]);

  const tenantId = activeTenant?.id ?? "";

  const [filterTab, setFilterTab] = React.useState<InboxFilterTab>("all");
  const [searchQuery, setSearchQuery] = React.useState("");
  const [fetchedItems, setFetchedItems] = React.useState<NotificationItem[]>([]);
  const [nextCursor, setNextCursor] = React.useState<string | null>(null);
  const [loadedScopeKey, setLoadedScopeKey] = React.useState<string>("");
  const [isLoadingMore, setIsLoadingMore] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [locallyArchivedIds, setLocallyArchivedIds] = React.useState<Set<string>>(
    () => new Set(),
  );
  const [copiedThreadId, setCopiedThreadId] = React.useState(false);
  const [reloadNonce, setReloadNonce] = React.useState(0);

  const scopeKey = tenantId ? `${tenantId}:${filterTab}:${reloadNonce}` : "";
  const isLoading = Boolean(scopeKey && loadedScopeKey !== scopeKey);

  React.useEffect(() => {
    if (!scopeKey) {
      return;
    }

    const controller = new AbortController();

    void listNotificationsApi(
      {
        limit: PAGE_LIMIT,
        unreadOnly: filterTab === "unread" ? true : undefined,
        includeArchived: filterTab === "archived" ? true : undefined,
      },
      controller.signal,
    )
      .then((res) => {
        if (controller.signal.aborted) return;
        const filtered =
          filterTab === "archived"
            ? res.items.filter((item) => item.archivedAt !== null)
            : res.items;
        setFetchedItems(filtered);
        setNextCursor(res.nextCursor);
        setLocallyArchivedIds(new Set());
        setError(null);
        setLoadedScopeKey(scopeKey);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setError(
          isApiError(err) && err.status === 403
            ? t("admin.errors.forbidden")
            : err instanceof Error && err.message
              ? err.message
              : t("notifications.loadError"),
        );
        setLoadedScopeKey(scopeKey);
      });

    return () => controller.abort();
  }, [scopeKey, filterTab, t]);

  const handleRefresh = async () => {
    setReloadNonce((n) => n + 1);
    await refreshProvider();
  };

  const handleLoadMore = async () => {
    if (!nextCursor || isLoadingMore) return;
    setIsLoadingMore(true);
    try {
      const res = await listNotificationsApi({
        cursor: nextCursor,
        limit: PAGE_LIMIT,
        unreadOnly: filterTab === "unread" ? true : undefined,
        includeArchived: filterTab === "archived" ? true : undefined,
      });
      const incoming =
        filterTab === "archived"
          ? res.items.filter((item) => item.archivedAt !== null)
          : res.items;
      setFetchedItems((prev) => {
        const seen = new Set(prev.map((i) => i.id));
        return [...prev, ...incoming.filter((i) => !seen.has(i.id))];
      });
      setNextCursor(res.nextCursor);
    } catch (err: unknown) {
      setError(
        isApiError(err) && err.status === 403
          ? t("admin.errors.forbidden")
          : err instanceof Error && err.message
            ? err.message
            : t("notifications.loadError"),
      );
    } finally {
      setIsLoadingMore(false);
    }
  };

  // Merge realtime updates (new items, readAt updates) from NotificationProvider
  const mergedItems = React.useMemo(() => {
    if (!tenantId) return [];
    const providerMap = new Map(providerItems.map((item) => [item.id, item]));
    const seen = new Set<string>();
    const merged: NotificationItem[] = [];

    if (filterTab !== "archived") {
      for (const live of providerItems) {
        if (locallyArchivedIds.has(live.id)) continue;
        if (filterTab === "unread" && live.readAt !== null) continue;
        seen.add(live.id);
        merged.push(live);
      }
    }

    for (const item of fetchedItems) {
      if (seen.has(item.id)) continue;
      if (filterTab !== "archived" && locallyArchivedIds.has(item.id)) continue;
      const live = providerMap.get(item.id);
      const effective = live ? { ...item, readAt: live.readAt } : item;
      if (filterTab === "unread" && effective.readAt !== null) continue;
      seen.add(effective.id);
      merged.push(effective);
    }

    return merged.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
  }, [tenantId, fetchedItems, providerItems, filterTab, locallyArchivedIds]);

  const visibleItems = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return mergedItems;
    return mergedItems.filter((item) => {
      const plainBody = stripMarkdown(item.body).toLowerCase();
      return (
        item.title.toLowerCase().includes(q) ||
        plainBody.includes(q) ||
        item.body.toLowerCase().includes(q)
      );
    });
  }, [mergedItems, searchQuery]);

  const targetSelectedId = queryId ?? selectedId;

  const selectedItem = React.useMemo(() => {
    if (targetSelectedId) {
      const match =
        visibleItems.find((i) => i.id === targetSelectedId) ??
        mergedItems.find((i) => i.id === targetSelectedId) ??
        providerItems.find((i) => i.id === targetSelectedId);
      if (match) return match;
    }
    return visibleItems[0] ?? null;
  }, [targetSelectedId, visibleItems, mergedItems, providerItems]);

  const handleSelectItem = (item: NotificationItem) => {
    setSelectedId(item.id);
    setCopiedThreadId(false);
    if (item.readAt === null) {
      void markRead(item.id);
    }
    router.replace(`${NOTIFICATIONS_ROUTE}?id=${encodeURIComponent(item.id)}`, {
      scroll: false,
    });
  };

  const handleArchiveItem = async (id: string) => {
    setLocallyArchivedIds((prev) => new Set(prev).add(id));
    await archive(id);
  };

  const selectedScheduleMeta = React.useMemo(() => {
    if (!selectedItem || !selectedItem.data) return null;
    const data = selectedItem.data;
    const isSchedule =
      selectedItem.type === NOTIFICATION_TYPES.AGENT_SCHEDULE_COMPLETED ||
      selectedItem.type === NOTIFICATION_TYPES.AGENT_SCHEDULE_FAILED ||
      typeof data.threadId === "string";
    if (!isSchedule) return null;

    return {
      taskMode: typeof data.taskMode === "string" ? data.taskMode : null,
      scheduleType:
        typeof data.scheduleType === "string" ? data.scheduleType : null,
      errorCode: typeof data.errorCode === "string" ? data.errorCode : null,
      threadId: typeof data.threadId === "string" ? data.threadId : null,
    };
  }, [selectedItem]);

  const handleCopyThreadId = async (threadId: string) => {
    try {
      await navigator.clipboard.writeText(threadId);
      setCopiedThreadId(true);
      setTimeout(() => setCopiedThreadId(false), 1800);
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  };

  const selectedSafeLink = selectedItem
    ? getSafeNotificationLink(selectedItem.link)
    : null;

  return (
    <PageShell>
      <PageHeader
        title={t("notifications.inbox.pageTitle")}
        description={t("notifications.inbox.pageDescription")}
        actions={
          <>
            {unreadCount > 0 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void markAllRead()}
                className="gap-1.5 cursor-pointer"
              >
                <CheckCheck className="size-4" />
                <span>{t("notifications.markAllRead")}</span>
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void handleRefresh()}
              disabled={isLoading}
              className="gap-1.5 cursor-pointer"
            >
              <RefreshCw
                className={cn("size-4", isLoading && "animate-spin")}
              />
              <span>{t("notifications.refresh")}</span>
            </Button>
            {canAccessBroadcastCenter && (
              <Button asChild size="sm" className="gap-1.5">
                <Link href={BROADCASTS_ROUTE}>
                  <Megaphone className="size-4" />
                  <span>{t("notifications.broadcast.openCenter")}</span>
                </Link>
              </Button>
            )}
          </>
        }
      />

      {/* Filter & Search Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex items-center rounded-lg border border-border bg-muted/40 p-1 w-fit">
          {(
            [
              { id: "all", label: t("notifications.inbox.tabs.all") },
              {
                id: "unread",
                label:
                  unreadCount > 0
                    ? `${t("notifications.inbox.tabs.unread")} (${unreadCount})`
                    : t("notifications.inbox.tabs.unread"),
              },
              { id: "archived", label: t("notifications.inbox.tabs.archived") },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterTab(tab.id)}
              className={cn(
                "rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                filterTab === tab.id
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t("notifications.inbox.searchPlaceholder")}
            className="pl-9 h-9 text-sm"
          />
        </div>
      </div>

      {/* Master-Detail Grid */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-start">
        {/* Left List */}
        <Card className="lg:col-span-5 overflow-hidden py-0 gap-0">
          <CardHeader className="border-b border-border/60 px-4 py-3">
            <div className="flex items-center justify-between text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              <span>{t("notifications.inbox.listTitle")}</span>
              <span className="font-mono">{visibleItems.length}</span>
            </div>
          </CardHeader>

          <div className="max-h-[65vh] overflow-y-auto divide-y divide-border/50">
            {isLoading && visibleItems.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 py-14 text-muted-foreground">
                <Loader2 className="size-5 animate-spin" />
                <span className="text-xs">{t("notifications.loading")}</span>
              </div>
            ) : error && visibleItems.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2.5 px-6 py-12 text-center">
                <AlertTriangle className="size-6 text-destructive" />
                <p className="text-xs text-muted-foreground">{error}</p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void handleRefresh()}
                >
                  {t("notifications.retry")}
                </Button>
              </div>
            ) : visibleItems.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 px-6 py-14 text-center">
                <Bell className="size-7 text-muted-foreground/45" />
                <p className="text-sm font-medium text-foreground">
                  {t("notifications.empty")}
                </p>
                <p className="text-xs text-muted-foreground">
                  {t("notifications.emptyDesc")}
                </p>
              </div>
            ) : (
              visibleItems.map((item) => {
                const { Icon, colorClass } = getNotificationVisual(item);
                const isUnread = item.readAt === null;
                const isSelected = selectedItem?.id === item.id;
                const timeLabel = formatRelativeTime(item.createdAt, locale);

                return (
                  <div
                    key={item.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => handleSelectItem(item)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        handleSelectItem(item);
                      }
                    }}
                    className={cn(
                      "group flex items-start gap-3 p-3.5 transition-colors cursor-pointer",
                      isSelected
                        ? "bg-primary/10 border-l-2 border-l-primary"
                        : isUnread
                          ? "bg-primary/5 hover:bg-muted/50"
                          : "hover:bg-muted/50",
                    )}
                  >
                    <div
                      className={cn(
                        "mt-0.5 rounded-md p-2 shrink-0",
                        colorClass,
                      )}
                    >
                      <Icon className="size-4" />
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <p
                          className={cn(
                            "text-sm leading-snug line-clamp-1",
                            isUnread
                              ? "font-semibold text-foreground"
                              : "font-medium text-foreground/85",
                          )}
                        >
                          {item.title}
                        </p>
                        {isUnread && (
                          <span
                            aria-hidden="true"
                            className="mt-1.5 size-2 shrink-0 rounded-full bg-primary"
                          />
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground leading-relaxed line-clamp-2">
                        {stripMarkdown(item.body)}
                      </p>
                      <div className="flex items-center justify-between gap-2 pt-0.5">
                        <span className="text-[11px] text-muted-foreground/80">
                          {timeLabel}
                        </span>
                        <span className="text-[10px] font-medium text-muted-foreground/75 truncate">
                          {resolveTypeLabel(item.type, t)}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {nextCursor && (
            <div className="border-t border-border/60 p-2.5 text-center">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => void handleLoadMore()}
                disabled={isLoadingMore}
                className="w-full text-xs cursor-pointer"
              >
                {isLoadingMore ? (
                  <>
                    <Loader2 className="size-3.5 mr-1.5 animate-spin" />
                    <span>{t("notifications.inbox.loadingMore")}</span>
                  </>
                ) : (
                  <span>{t("notifications.inbox.loadMore")}</span>
                )}
              </Button>
            </div>
          )}
        </Card>

        {/* Right Detail Reader */}
        <Card className="lg:col-span-7 py-0 gap-0">
          {!selectedItem ? (
            <CardContent className="flex flex-col items-center justify-center gap-2 py-20 text-center">
              <Bell className="size-8 text-muted-foreground/40" />
              <p className="text-sm font-medium text-foreground">
                {t("notifications.inbox.noSelectionTitle")}
              </p>
              <p className="text-xs text-muted-foreground max-w-sm">
                {t("notifications.inbox.noSelectionDesc")}
              </p>
            </CardContent>
          ) : (
            <>
              <CardHeader className="border-b border-border/60 p-5 space-y-3">
                {(() => {
                  const { Icon, colorClass } = getNotificationVisual(selectedItem);
                  return (
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0 flex-1">
                        <div className={cn("rounded-lg p-2.5 shrink-0", colorClass)}>
                          <Icon className="size-5" />
                        </div>
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge
                              variant={severityBadgeVariant(selectedItem.severity)}
                              className={cn(
                                "text-[10px]",
                                severityBadgeClass(selectedItem.severity),
                              )}
                            >
                              {t(
                                `notifications.broadcast.severities.${selectedItem.severity}`,
                              )}
                            </Badge>
                            <Badge variant="outline" className="text-[10px]">
                              {resolveTypeLabel(selectedItem.type, t)}
                            </Badge>
                            {selectedItem.readAt === null && (
                              <Badge className="text-[10px]">
                                {t("notifications.inbox.unreadBadge")}
                              </Badge>
                            )}
                          </div>
                          <h2 className="text-lg font-semibold leading-snug text-foreground break-words">
                            {selectedItem.title}
                          </h2>
                          <p className="text-xs text-muted-foreground">
                            {formatFullDateTime(selectedItem.createdAt, locale)}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {selectedItem.readAt === null && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => void markRead(selectedItem.id)}
                            className="h-8 text-xs gap-1.5 cursor-pointer"
                          >
                            <Check className="size-3.5" />
                            <span>{t("notifications.inbox.markRead")}</span>
                          </Button>
                        )}
                        {selectedItem.archivedAt === null && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => void handleArchiveItem(selectedItem.id)}
                            className="h-8 text-xs gap-1.5 cursor-pointer"
                          >
                            <Archive className="size-3.5" />
                            <span>{t("notifications.archive")}</span>
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })()}
              </CardHeader>

              <CardContent className="p-5 space-y-5">
                {/* Full Markdown body */}
                <div className="rounded-lg border border-border/50 bg-muted/20 p-4">
                  <MarkdownContent content={selectedItem.body} />
                </div>

                {/* Optional AI Schedule metadata */}
                {selectedScheduleMeta && (
                  <div className="rounded-lg border border-border/60 bg-background/60 p-3.5 space-y-2">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      {t("notifications.inbox.scheduleMetaTitle")}
                    </p>
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      {selectedScheduleMeta.taskMode && (
                        <Badge variant="secondary">
                          {selectedScheduleMeta.taskMode}
                        </Badge>
                      )}
                      {selectedScheduleMeta.scheduleType && (
                        <Badge variant="outline">
                          {selectedScheduleMeta.scheduleType}
                        </Badge>
                      )}
                      {selectedScheduleMeta.errorCode && (
                        <Badge variant="destructive">
                          {selectedScheduleMeta.errorCode}
                        </Badge>
                      )}
                      {selectedScheduleMeta.threadId && (
                        <div className="inline-flex items-center gap-1.5 rounded-md border border-border/60 bg-muted/40 px-2 py-1 font-mono text-[11px]">
                          <span className="text-muted-foreground">Thread:</span>
                          <span className="truncate max-w-[200px]">
                            {selectedScheduleMeta.threadId}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              void handleCopyThreadId(
                                selectedScheduleMeta.threadId!,
                              )
                            }
                            className="text-muted-foreground hover:text-foreground cursor-pointer"
                            title={t("notifications.inbox.copyThreadId")}
                          >
                            {copiedThreadId ? (
                              <Check className="size-3 text-emerald-500" />
                            ) : (
                              <Copy className="size-3" />
                            )}
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {selectedSafeLink && (
                  <div className="flex justify-end pt-1">
                    <Button asChild size="sm" className="gap-1.5">
                      <Link href={selectedSafeLink}>
                        <span>{t("notifications.inbox.openRelatedPage")}</span>
                        <ExternalLink className="size-3.5" />
                      </Link>
                    </Button>
                  </div>
                )}
              </CardContent>
            </>
          )}
        </Card>
      </div>
    </PageShell>
  );
}
