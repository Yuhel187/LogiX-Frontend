import { describe, expect, it } from "vitest";
import { filterVisibleChatMessages } from "./visible-messages";

describe("filterVisibleChatMessages", () => {
  it("drops tool messages and empty render_a2ui-only assistant stubs while preserving visible rows", () => {
    const messages = [
      { id: "u1", role: "user", content: "Kiểm tra tồn kho" },
      {
        id: "a1",
        role: "assistant",
        content: "",
        toolCalls: [{ function: { name: "list_inventory_balances" } }],
      },
      { id: "t1", role: "tool", content: '{"items":[]}' },
      {
        id: "a2",
        role: "assistant",
        content: "   ",
        toolCalls: [{ function: { name: "render_a2ui" } }],
      },
      { id: "t2", role: "tool", content: '{"status":"rendered"}' },
      { id: "act1", role: "activity", content: { a2ui_operations: [] } },
      {
        id: "a3",
        role: "assistant",
        content: "Đây là kết quả tồn kho.",
        toolCalls: [{ function: { name: "render_a2ui" } }],
      },
    ];

    const visible = filterVisibleChatMessages(messages);
    expect(visible.map((m) => m.id)).toEqual(["u1", "a1", "act1", "a3"]);
  });

  it("keeps mixed tool-call assistant messages that also call non-A2UI tools", () => {
    const messages = [
      {
        id: "a-mixed",
        role: "assistant",
        content: "",
        toolCalls: [
          { function: { name: "list_orders" } },
          { function: { name: "render_a2ui" } },
        ],
      },
    ];

    expect(filterVisibleChatMessages(messages).map((m) => m.id)).toEqual([
      "a-mixed",
    ]);
  });
});
