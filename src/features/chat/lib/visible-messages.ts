/**
 * Filters out unrendered AG-UI rows (`role: "tool"`, empty `render_a2ui`-only
 * assistant stubs, and superseded transient/failed A2UI activity skeletons)
 * before CopilotChatMessageView counts rows for virtualization.
 *
 * `CopilotChatAssistantMessage` still receives the original unfiltered `messages`
 * array internally, so business tool results remain available to renderers.
 */
const SUPERSEDABLE_A2UI_STATUSES = new Set(["failed", "retrying", "building"]);

function hasNonEmptyText(content: unknown): boolean {
  if (typeof content === "string") {
    return content.trim().length > 0;
  }
  if (Array.isArray(content)) {
    return content.length > 0;
  }
  return Boolean(content);
}

function getA2UIActivityMeta(content: unknown): {
  hasOperations: boolean;
  status: string | null;
} {
  if (typeof content !== "object" || content === null || Array.isArray(content)) {
    return { hasOperations: false, status: null };
  }
  const record = content as Record<string, unknown>;
  const ops = record.a2ui_operations;
  const status = typeof record.status === "string" ? record.status : null;
  return {
    hasOperations: Array.isArray(ops) && ops.length > 0,
    status,
  };
}

export function filterVisibleChatMessages<
  T extends {
    role?: string;
    content?: unknown;
    activityType?: string;
    toolCalls?: Array<{ function?: { name?: string } }>;
  },
>(messages: T[]): T[] {
  const dropIndices = new Set<number>();
  const turns: number[][] = [];
  let currentTurn: number[] = [];

  for (let i = 0; i < messages.length; i += 1) {
    if (messages[i]?.role === "user") {
      if (currentTurn.length > 0) {
        turns.push(currentTurn);
      }
      currentTurn = [i];
    } else {
      currentTurn.push(i);
    }
  }
  if (currentTurn.length > 0) {
    turns.push(currentTurn);
  }

  for (const turn of turns) {
    let hasRenderedA2UISurface = false;
    let lastTextAssistantIdx = -1;

    for (const idx of turn) {
      const msg = messages[idx];
      if (!msg) continue;
      if (msg.role === "activity" && getA2UIActivityMeta(msg.content).hasOperations) {
        hasRenderedA2UISurface = true;
      }
      if (msg.role === "assistant" && hasNonEmptyText(msg.content)) {
        lastTextAssistantIdx = idx;
      }
    }

    for (const idx of turn) {
      const msg = messages[idx];
      if (msg?.role !== "activity") continue;
      const { hasOperations, status } = getA2UIActivityMeta(msg.content);
      if (
        !hasOperations &&
        status !== null &&
        SUPERSEDABLE_A2UI_STATUSES.has(status) &&
        (hasRenderedA2UISurface || idx < lastTextAssistantIdx)
      ) {
        dropIndices.add(idx);
      }
    }
  }

  return messages.filter((message, idx) => {
    if (dropIndices.has(idx)) {
      return false;
    }

    if (message.role === "tool") {
      return false;
    }

    if (message.role === "assistant") {
      const hasTextContent = hasNonEmptyText(message.content);
      const toolCalls = Array.isArray(message.toolCalls)
        ? message.toolCalls
        : [];
      const isOnlyRenderA2UIStub =
        !hasTextContent &&
        toolCalls.length > 0 &&
        toolCalls.every((tc) => tc.function?.name === "render_a2ui");

      if (isOnlyRenderA2UIStub) {
        return false;
      }
    }

    return true;
  });
}
