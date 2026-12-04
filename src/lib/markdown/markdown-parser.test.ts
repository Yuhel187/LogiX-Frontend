import { describe, expect, it } from "vitest";
import {
  getSafeMarkdownHref,
  parseInlineMarkdown,
  parseMarkdownBlocks,
  stripMarkdown,
} from "./markdown-parser";

describe("markdown-parser", () => {
  it("parses headings, paragraphs, bold, italic, strike, code, and preserves snake_case", () => {
    const md = [
      "# Báo cáo tồn kho",
      "",
      "Trạng thái **Đủ hàng** tại _Kho HCM_ với mã `SKU_001` (`AGENT_SCHEDULE_COMPLETED`) và ~~hết hạn~~.",
    ].join("\n");

    const blocks = parseMarkdownBlocks(md);
    expect(blocks).toHaveLength(2);
    expect(blocks[0]).toMatchObject({ type: "heading", level: 1 });
    expect(blocks[1]).toMatchObject({ type: "paragraph" });

    const inline = parseInlineMarkdown(
      "**Đủ hàng** tại _Kho HCM_ mã `SKU_001` và AGENT_SCHEDULE_COMPLETED",
    );
    expect(inline).toEqual([
      { type: "bold", children: [{ type: "text", value: "Đủ hàng" }] },
      { type: "text", value: " tại " },
      { type: "italic", children: [{ type: "text", value: "Kho HCM" }] },
      { type: "text", value: " mã " },
      { type: "code", value: "SKU_001" },
      { type: "text", value: " và AGENT_SCHEDULE_COMPLETED" },
    ]);
  });

  it("validates markdown links and blocks unsafe protocols like javascript: and data:", () => {
    expect(getSafeMarkdownHref("/orders/123")).toBe("/orders/123");
    expect(getSafeMarkdownHref("https://example.com/docs")).toBe(
      "https://example.com/docs",
    );
    expect(getSafeMarkdownHref("//evil.test/phish")).toBeNull();
    expect(getSafeMarkdownHref("javascript:alert(1)")).toBeNull();
    expect(getSafeMarkdownHref("data:text/html,<script>alert(1)</script>")).toBeNull();

    const tokens = parseInlineMarkdown(
      "[Xem đơn](/orders/1) và [XSS](javascript:alert(1))",
    );
    expect(tokens).toEqual([
      { type: "link", label: "Xem đơn", href: "/orders/1" },
      { type: "text", value: " và XSS" },
    ]);
  });

  it("parses ordered/unordered lists, blockquotes, fenced code blocks, and GFM tables", () => {
    const md = [
      "- Sản phẩm A: 100",
      "- Sản phẩm B: 20",
      "",
      "1. Bước một",
      "2. Bước hai",
      "",
      "> Lưu ý: Kiểm tra lại hạn mức",
      "",
      "```json",
      '{"ok": true}',
      "```",
      "",
      "| Kho | Tồn kho | Trạng thái |",
      "| :--- | :---: | ---: |",
      "| HCM | 120 | **Đủ** |",
      "| HN | 5 | Thiếu |",
    ].join("\n");

    const blocks = parseMarkdownBlocks(md);
    expect(blocks.map((b) => b.type)).toEqual([
      "list",
      "list",
      "blockquote",
      "code",
      "table",
    ]);

    expect(blocks[0]).toMatchObject({ type: "list", ordered: false });
    expect(blocks[1]).toMatchObject({ type: "list", ordered: true, start: 1 });
    expect(blocks[3]).toMatchObject({
      type: "code",
      language: "json",
      value: '{"ok": true}',
    });
    expect(blocks[4]).toMatchObject({
      type: "table",
      alignments: ["left", "center", "right"],
    });
    if (blocks[4].type === "table") {
      expect(blocks[4].rows).toHaveLength(2);
    }
  });

  it("strips Markdown syntax cleanly for notification previews and toasts", () => {
    const md = [
      "## Tổng hợp đơn trễ",
      "",
      "- **ORD-001**: [Xem chi tiết](/orders/1)",
      "- `ORD-002`: Trạng thái `PENDING_STOCK`",
      "",
      "| Kho | SL |",
      "| --- | --- |",
      "| HCM | 3 |",
    ].join("\n");

    expect(stripMarkdown(md)).toBe(
      "Tổng hợp đơn trễ • ORD-001: Xem chi tiết • ORD-002: Trạng thái PENDING_STOCK Kho SL HCM 3",
    );
  });
});
