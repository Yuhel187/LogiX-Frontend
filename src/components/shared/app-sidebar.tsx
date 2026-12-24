"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell,
  Bot,
  Boxes,
  CalendarClock,
  ClipboardList,
  LayoutDashboard,
  MapPinned,
  Megaphone,
  Package,
  PackageOpen,
  Route,
  TrendingUp,
  Truck,
  Warehouse,
  Building2,
  Users,
  Headset,
  Contact,
  ContactRound,
  MessageSquare,
  ScrollText,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { useSidebar } from "@/components/shared/sidebar-context";
import { useTranslation } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";
import { TenantSwitcher } from "@/components/shared/tenant-switcher";
import {
  BROADCASTS_ROUTE,
  CHAT_ROUTE,
  NOTIFICATIONS_ROUTE,
  SCHEDULES_ROUTE,
  WORKSPACE_HOME_ROUTE,
} from "@/lib/config/routes";
import { ORDER_PERMISSIONS } from "@/features/orders";
import { SHIPMENT_PERMISSIONS } from "@/features/shipments";
import {
  CUSTOMER_READ_ANY_PERMISSIONS,
  DRIVER_PERMISSIONS,
  PRODUCT_READ_ANY_PERMISSIONS,
  VEHICLE_READ_ANY_PERMISSIONS,
  WAREHOUSE_READ_ANY_PERMISSIONS,
} from "@/features/master-data";
import { TRANSPORT_PERMISSIONS } from "@/features/transport";
import { AGENT_CONVERSATION_PERMISSIONS } from "@/features/chat/constants/conversation-permissions";
import { AUDIT_PERMISSIONS } from "@/features/audit";
import {
  NOTIFICATION_BROADCAST_PERMISSIONS,
  NOTIFICATION_PERMISSIONS,
} from "@/features/notifications";
import { AGENT_SCHEDULE_PERMISSIONS } from "@/features/schedules/constants/schedule-permissions";

interface NavItem {
  title: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string;
  badgeVariant?: "default" | "warning" | "info";
  permission?: string;        // Quyền bắt buộc để hiển thị
  anyPermissions?: string[];  // Một trong các quyền để hiển thị
  superAdminOnly?: boolean;   // Chỉ hiển thị cho Super Admin
}

interface NavGroup {
  label: string;
  items: NavItem[];
}

export function AppSidebar() {
  const pathname = usePathname();
  const { isCollapsed, isMobileOpen, closeMobile, setIsMobileOpen } =
    useSidebar();
  const { t } = useTranslation();
  const { hasPermission, hasAnyPermission, isSuperAdmin } = useAuth();

  const navGroups: NavGroup[] = React.useMemo(
    () => [
      {
        label: t("admin.navTitle"),
        items: [
          {
            title: t("admin.organizations.title"),
            href: "/admin/organizations",
            icon: Building2,
            superAdminOnly: true,
          },
          {
            title: t("admin.users.title"),
            href: "/admin/users",
            icon: Users,
            superAdminOnly: true,
          },
          {
            title: t("admin.contacts.title"),
            href: "/admin/contacts",
            icon: Headset,
            superAdminOnly: true,
          },
        ],
      },
      {
        label: t("nav.systemManagement"),
        items: [
          {
            title: t("nav.overview"),
            href: WORKSPACE_HOME_ROUTE,
            icon: LayoutDashboard,
          },
          {
            title: t("chat.fullPageNavTitle"),
            href: CHAT_ROUTE,
            icon: Bot,
          },
          {
            title: t("chat.management.navTitle"),
            href: "/conversations",
            icon: MessageSquare,
            permission: AGENT_CONVERSATION_PERMISSIONS.READ,
          },
          {
            title: t("audit.navTitle"),
            href: "/audit-logs",
            icon: ScrollText,
            permission: AUDIT_PERMISSIONS.LOG_READ,
          },
          {
            title: t("notifications.title"),
            href: NOTIFICATIONS_ROUTE,
            icon: Bell,
            permission: NOTIFICATION_PERMISSIONS.READ,
          },
          {
            title: t("schedules.navTitle"),
            href: SCHEDULES_ROUTE,
            icon: CalendarClock,
            anyPermissions: [
              AGENT_SCHEDULE_PERMISSIONS.READ,
              AGENT_SCHEDULE_PERMISSIONS.MANAGE,
            ],
          },
          {
            title: t("notifications.broadcast.navTitle"),
            href: BROADCASTS_ROUTE,
            icon: Megaphone,
            anyPermissions: [
              NOTIFICATION_BROADCAST_PERMISSIONS.READ,
              NOTIFICATION_BROADCAST_PERMISSIONS.SEND,
            ],
          },
        ],
      },
      {
        label: t("masterData.navTitle"),
        items: [
          {
            title: t("masterData.customer.title"),
            href: "/master-data/customers",
            icon: Contact,
            anyPermissions: [...CUSTOMER_READ_ANY_PERMISSIONS],
          },
          {
            title: t("masterData.warehouse.title"),
            href: "/master-data/warehouses",
            icon: Warehouse,
            anyPermissions: [...WAREHOUSE_READ_ANY_PERMISSIONS],
          },
          {
            title: t("masterData.product.title"),
            href: "/master-data/products",
            icon: Package,
            anyPermissions: [...PRODUCT_READ_ANY_PERMISSIONS],
          },
          {
            title: t("masterData.vehicle.title"),
            href: "/master-data/vehicles",
            icon: Truck,
            anyPermissions: [...VEHICLE_READ_ANY_PERMISSIONS],
          },
          {
            title: t("masterData.driver.title"),
            href: "/master-data/drivers",
            icon: ContactRound,
            permission: DRIVER_PERMISSIONS.read,
          },
        ],
      },
      {
        label: t("orders.navGroup"),
        items: [
          {
            title: t("orders.navTitle"),
            href: "/orders",
            icon: ClipboardList,
            permission: ORDER_PERMISSIONS.read,
          },
          {
            title: t("shipments.navTitle"),
            href: "/shipments",
            icon: PackageOpen,
            permission: SHIPMENT_PERMISSIONS.read,
          },
          {
            title: t("routes.navTitle"),
            href: "/transport",
            icon: Route,
            permission: TRANSPORT_PERMISSIONS.tripRead,
          },
          {
            title: t("transport.driver.navTitle"),
            href: "/driver/trips",
            icon: MapPinned,
            permission: TRANSPORT_PERMISSIONS.driverRead,
          },
        ],
      },
      {
        label: t("inventory.navGroup"),
        items: [
          {
            title: t("inventory.navTitle"),
            href: "/inventory",
            icon: Boxes,
            anyPermissions: [
              "inventory:stock:read",
              "inventory:stock:adjust",
              "inventory:warehouse:read",
            ],
          },
          {
            title: t("forecast.navTitle"),
            href: "/forecast",
            icon: TrendingUp,
            anyPermissions: ["forecast:read", "forecast:run"],
          },
        ],
      },
    ],
    [t]
  );

  const visibleNavGroups = React.useMemo(() => {
    return navGroups
      .map((group) => {
        const visibleItems = group.items.filter((item) => {
          if (item.superAdminOnly && !isSuperAdmin) return false;
          if (item.permission && !hasPermission(item.permission)) return false;
          if (
            item.anyPermissions &&
            item.anyPermissions.length > 0 &&
            !hasAnyPermission(item.anyPermissions)
          ) {
            return false;
          }
          return true;
        });

        return {
          ...group,
          items: visibleItems,
        };
      })
      .filter((group) => group.items.length > 0);
  }, [navGroups, hasPermission, hasAnyPermission, isSuperAdmin]);

  const renderNavLinks = (collapsed: boolean) => (
    <div
      className={cn(
        "flex flex-col flex-1 py-4 overflow-y-auto overflow-x-hidden gap-3 px-3",
        collapsed
          ? "no-scrollbar scrollbar-none [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
          : "scrollbar-thin"
      )}
    >
      {visibleNavGroups.map((group, groupIdx) => (
        <div key={group.label || groupIdx} className="w-full space-y-1">
          {/* Subtle divider for collapsed mode when there are multiple groups */}
          {groupIdx > 0 && (
            <div
              className={cn(
                "transition-all duration-300 ease-[cubic-bezier(0.4,0,0.2,1)] overflow-hidden mx-auto",
                collapsed
                  ? "w-8 h-px bg-border/60 my-2 opacity-100"
                  : "w-0 h-0 opacity-0 my-0 pointer-events-none"
              )}
            />
          )}

          {/* Group Header Label */}
          <div
            className={cn(
              "overflow-hidden transition-all duration-300 ease-[cubic-bezier(0.4,0,0.2,1)] flex items-center px-2",
              collapsed
                ? "max-h-0 opacity-0 mb-0 pointer-events-none"
                : "max-h-6 opacity-100 mb-1.5"
            )}
          >
            <h2 className="text-[11px] font-semibold tracking-wider text-muted-foreground/80 uppercase truncate whitespace-nowrap">
              {group.label}
            </h2>
          </div>

          {/* Nav Items List */}
          <nav className="space-y-1 w-full">
            {group.items.map((item) => {
              const isActive =
                pathname === item.href || pathname.startsWith(`${item.href}/`);
              const Icon = item.icon;

              return (
                <Tooltip key={item.href} open={collapsed ? undefined : false}>
                  <TooltipTrigger asChild>
                    <Link
                      href={item.href}
                      onClick={closeMobile}
                      className={cn(
                        "group flex items-center h-10 w-full rounded-lg transition-colors duration-150 relative overflow-hidden",
                        isActive
                          ? "bg-primary text-primary-foreground shadow-xs font-semibold"
                          : "text-muted-foreground hover:bg-accent hover:text-foreground"
                      )}
                    >
                      {/* Fixed 40x40 (size-10) icon container - NEVER shifts horizontally */}
                      <div className="size-10 shrink-0 flex items-center justify-center">
                        <Icon
                          className={cn(
                            "size-5 transition-transform duration-200 group-hover:scale-105",
                            isActive
                              ? "text-primary-foreground"
                              : "text-muted-foreground group-hover:text-foreground"
                          )}
                        />
                      </div>

                      {/* Label & Badge: smooth slide & fade without causing layout shift */}
                      <div
                        className={cn(
                          "flex items-center min-w-0 flex-1 pr-2 transition-all duration-300 ease-[cubic-bezier(0.4,0,0.2,1)] overflow-hidden whitespace-nowrap",
                          collapsed
                            ? "opacity-0 max-w-0 -translate-x-2 pointer-events-none"
                            : "opacity-100 max-w-[200px] translate-x-0"
                        )}
                      >
                        <span className="truncate text-sm font-medium">
                          {item.title}
                        </span>

                        {item.badge && (
                          <span
                            className={cn(
                              "ml-auto rounded-full px-2 py-0.5 text-[10px] font-bold tracking-tight whitespace-nowrap shrink-0",
                              isActive
                                ? "bg-primary-foreground/20 text-primary-foreground"
                                : item.badgeVariant === "warning"
                                  ? "bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300"
                                  : "bg-muted text-muted-foreground"
                            )}
                          >
                            {item.badge}
                          </span>
                        )}
                      </div>
                    </Link>
                  </TooltipTrigger>
                  <TooltipContent side="right" className="flex items-center gap-2">
                    <span>{item.title}</span>
                    {item.badge && (
                      <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-semibold">
                        {item.badge}
                      </span>
                    )}
                  </TooltipContent>
                </Tooltip>
              );
            })}
          </nav>
        </div>
      ))}
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          "hidden md:flex md:flex-col shrink-0 border-r border-border/80 bg-sidebar relative z-30 select-none",
          "transition-[width] duration-300 ease-[cubic-bezier(0.4,0,0.2,1)] will-change-[width]",
          isCollapsed ? "w-16" : "w-64"
        )}
      >
        {/* Tenant Switcher Header */}
        <div
          className={cn(
            "flex h-18 items-center border-b border-border/70 relative transition-all duration-300 ease-[cubic-bezier(0.4,0,0.2,1)] overflow-hidden shrink-0",
            isCollapsed ? "justify-center px-2.5" : "px-3"
          )}
        >
          <TenantSwitcher collapsed={isCollapsed} className="w-full" />
        </div>

        {/* Navigation links */}
        {renderNavLinks(isCollapsed)}

        {/* Brand Footer */}
        <div className="flex h-16 items-center border-t border-border/70 px-3 relative overflow-hidden shrink-0">
          <Link
            href={WORKSPACE_HOME_ROUTE}
            className="flex items-center min-w-0 overflow-hidden w-full"
          >
            {/* Fixed size-10 icon container to align with nav icons below */}
            <div className="size-10 shrink-0 flex items-center justify-center">
              <div className="flex size-9 items-center justify-center rounded-xl overflow-hidden shadow-xs border border-border/50 bg-background">
                <Image
                  src="/fav_logo_logix.png"
                  alt="LogiX Logo"
                  width={36}
                  height={36}
                  className="size-full object-contain p-0.5"
                />
              </div>
            </div>
            <div
              className={cn(
                "flex flex-col min-w-0 transition-all duration-300 ease-[cubic-bezier(0.4,0,0.2,1)] whitespace-nowrap overflow-hidden ml-2",
                isCollapsed
                  ? "opacity-0 max-w-0 pointer-events-none -translate-x-2"
                  : "opacity-100 max-w-[150px] translate-x-0"
              )}
            >
              <span className="text-base font-bold tracking-tight text-sidebar-foreground truncate">
                Logi<span className="text-primary">X</span>
              </span>
              <span className="text-[10px] font-medium text-muted-foreground tracking-widest uppercase truncate">
                {t("nav.brandSubtitle")}
              </span>
            </div>
          </Link>
        </div>
      </aside>

      {/* Mobile Drawer (Sheet) */}
      <Sheet open={isMobileOpen} onOpenChange={setIsMobileOpen}>
        <SheetContent side="left" className="w-72 p-0 flex flex-col bg-sidebar">
          <SheetTitle className="sr-only">{t("nav.navigationMenu")}</SheetTitle>

          {/* Mobile Tenant Switcher Header */}
          <div className="flex h-16 items-center border-b border-border/70 px-3.5 shrink-0">
            <TenantSwitcher collapsed={false} className="w-full" />
          </div>

          {/* Navigation links */}
          {renderNavLinks(false)}

          {/* Mobile Brand Footer */}
          <div className="flex h-16 items-center border-t border-border/70 px-4 shrink-0">
            <Link
              href={WORKSPACE_HOME_ROUTE}
              onClick={closeMobile}
              className="flex items-center min-w-0 overflow-hidden w-full"
            >
              <div className="size-10 shrink-0 flex items-center justify-center">
                <div className="flex size-9 items-center justify-center rounded-xl overflow-hidden shadow-xs border border-border/50 bg-background">
                  <Image
                    src="/fav_logo_logix.png"
                    alt="LogiX Logo"
                    width={36}
                    height={36}
                    className="size-full object-contain p-0.5"
                  />
                </div>
              </div>
              <div className="flex flex-col min-w-0 ml-2">
                <span className="text-base font-bold tracking-tight text-sidebar-foreground truncate">
                  Logi<span className="text-primary">X</span>
                </span>
                <span className="text-[10px] font-medium text-muted-foreground tracking-widest uppercase truncate">
                  {t("nav.brandSubtitle")}
                </span>
              </div>
            </Link>
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
