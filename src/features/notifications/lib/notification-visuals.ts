import type * as React from "react";
import { formatDistanceToNow } from "date-fns";
import { enUS, vi } from "date-fns/locale";
import {
  AlertTriangle,
  CalendarCheck2,
  CheckCircle2,
  Info,
  Megaphone,
  Package,
  Truck,
} from "lucide-react";
import {
  NOTIFICATION_SEVERITIES,
  NOTIFICATION_TYPES,
  type NotificationItem,
} from "../schemas/notification.schema";

export interface NotificationVisual {
  Icon: React.ComponentType<{ className?: string }>;
  colorClass: string;
}

export function getNotificationVisual(
  item: Pick<NotificationItem, "type" | "severity">,
): NotificationVisual {
  switch (item.type) {
    case NOTIFICATION_TYPES.ORDER_PENDING_STOCK:
      return {
        Icon: Package,
        colorClass: "text-amber-600 dark:text-amber-400 bg-amber-500/10",
      };
    case NOTIFICATION_TYPES.TRIP_DISPATCHED:
      return {
        Icon: Truck,
        colorClass: "text-blue-600 dark:text-blue-400 bg-blue-500/10",
      };
    case NOTIFICATION_TYPES.DELIVERY_FAILED:
      return {
        Icon: AlertTriangle,
        colorClass: "text-destructive bg-destructive/10",
      };
    case NOTIFICATION_TYPES.DELIVERY_COMPLETED:
      return {
        Icon: CheckCircle2,
        colorClass:
          "text-emerald-600 dark:text-emerald-400 bg-emerald-500/10",
      };
    case NOTIFICATION_TYPES.ADMIN_BROADCAST:
      return {
        Icon: Megaphone,
        colorClass: "text-primary bg-primary/10",
      };
    case NOTIFICATION_TYPES.AGENT_SCHEDULE_COMPLETED:
      return {
        Icon: CalendarCheck2,
        colorClass:
          "text-emerald-600 dark:text-emerald-400 bg-emerald-500/10",
      };
    case NOTIFICATION_TYPES.AGENT_SCHEDULE_FAILED:
      return {
        Icon: AlertTriangle,
        colorClass: "text-amber-600 dark:text-amber-400 bg-amber-500/10",
      };
    default:
      if (item.severity === NOTIFICATION_SEVERITIES.CRITICAL) {
        return {
          Icon: AlertTriangle,
          colorClass: "text-destructive bg-destructive/10",
        };
      }
      if (item.severity === NOTIFICATION_SEVERITIES.WARNING) {
        return {
          Icon: AlertTriangle,
          colorClass: "text-amber-600 dark:text-amber-400 bg-amber-500/10",
        };
      }
      return {
        Icon: Info,
        colorClass: "text-blue-600 dark:text-blue-400 bg-blue-500/10",
      };
  }
}

export function formatRelativeTime(createdAt: string, locale: string): string {
  const date = new Date(createdAt);
  if (Number.isNaN(date.getTime())) return "";
  return formatDistanceToNow(date, {
    addSuffix: true,
    locale: locale === "en" ? enUS : vi,
  });
}

export function formatFullDateTime(createdAt: string, locale: string): string {
  const date = new Date(createdAt);
  if (Number.isNaN(date.getTime())) return createdAt;
  return new Intl.DateTimeFormat(locale === "en" ? "en-US" : "vi-VN", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}
