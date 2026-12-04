"use client";

import * as React from "react";
import { SchedulesScreen } from "@/features/schedules/client";

export default function SchedulesPage() {
  return (
    <React.Suspense fallback={null}>
      <SchedulesScreen />
    </React.Suspense>
  );
}
