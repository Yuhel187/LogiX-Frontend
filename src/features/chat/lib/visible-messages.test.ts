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

  it("hides failed or retrying A2UI activity rows when a later surface succeeds in the same turn", () => {
    const messages = [
      { id: "u1", role: "user", content: "Dự báo SP-GAO-25K" },
      {
        id: "act-fail",
        role: "activity",
        activityType: "a2ui-surface",
        content: { status: "failed", error: "Invalid A2UI payload" },
      },
      {
        id: "act-retry",
        role: "activity",
        activityType: "a2ui-surface",
        content: { status: "retrying", attempt: 1, maxAttempts: 2 },
      },
      {
        id: "act-ok",
        role: "activity",
        activityType: "a2ui-surface",
        content: { a2ui_operations: [{ version: "v0.9" }] },
      },
      { id: "a-final", role: "assistant", content: "Đã hiển thị dự báo." },
    ];

    expect(filterVisibleChatMessages(messages).map((m) => m.id)).toEqual([
      "u1",
      "act-ok",
      "a-final",
    ]);
  });

  it("preserves a terminal failed A2UI activity row when no surface or later text exists", () => {
    const messages = [
      { id: "u1", role: "user", content: "Hiển thị giao diện" },
      {
        id: "act-fail",
        role: "activity",
        activityType: "a2ui-surface",
        content: { status: "failed", error: "Invalid A2UI payload" },
      },
    ];

    expect(filterVisibleChatMessages(messages).map((m) => m.id)).toEqual([
      "u1",
      "act-fail",
    ]);
  });

  it("hides superseded failed or retrying A2UI activity rows followed by assistant text", () => {
    const messages = [
      { id: "u1", role: "user", content: "Phân tích tồn kho" },
      {
        id: "act-retrying",
        role: "activity",
        activityType: "a2ui-surface",
        content: { status: "retrying", attempt: 1, maxAttempts: 2 },
      },
      {
        id: "act-failed",
        role: "activity",
        activityType: "a2ui-surface",
        content: { status: "failed", error: "Invalid A2UI payload" },
      },
      { id: "a-text", role: "assistant", content: "Tồn kho hiện tại là 120." },
    ];

    expect(filterVisibleChatMessages(messages).map((m) => m.id)).toEqual([
      "u1",
      "a-text",
    ]);
  });
});
