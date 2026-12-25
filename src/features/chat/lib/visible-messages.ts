/**
 * Filters out unrendered AG-UI rows (`role: "tool"` and empty `render_a2ui`-only
 * assistant stubs) before CopilotChatMessageView counts rows for virtualization.
 *
 * `CopilotChatAssistantMessage` still receives the original unfiltered `messages`
 * array internally, so business tool results remain available to renderers.
 */
export function filterVisibleChatMessages<
  T extends {
    role?: string;
    content?: unknown;
    toolCalls?: Array<{ function?: { name?: string } }>;
  },
>(messages: T[]): T[] {
  return messages.filter((message) => {
    if (message.role === "tool") {
      return false;
    }

    if (message.role === "assistant") {
      const hasTextContent =
        typeof message.content === "string"
          ? message.content.trim().length > 0
          : Array.isArray(message.content)
            ? message.content.length > 0
            : Boolean(message.content);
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
