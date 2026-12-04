"use client";

import * as React from "react";
import { NotificationsInboxScreen } from "@/features/notifications/client";

export default function NotificationsPage() {
  return (
    <React.Suspense fallback={null}>
      <NotificationsInboxScreen />
    </React.Suspense>
  );
}
