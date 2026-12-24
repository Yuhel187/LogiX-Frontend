"use client";

import * as React from "react";
import { useInterrupt } from "@copilotkit/react-core/v2";
import { normalizeApprovalData } from "@/features/chat/lib/parse-approval-data";
import { UniversalApprovalCard } from "./universal-approval-card";

export interface ChatInterruptHandlerProps {
  agentId: string;
}

export function ChatInterruptHandler({ agentId }: ChatInterruptHandlerProps) {
  useInterrupt({
    agentId,
    render: ({ event, interrupt, resolve, cancel }) => {
      const data = normalizeApprovalData(interrupt, event);
      return (
        <UniversalApprovalCard
          data={data}
          onResolve={(decision) => resolve(decision, interrupt?.id)}
          onCancel={() => cancel(interrupt?.id)}
        />
      );
    },
  });

  return null;
}
