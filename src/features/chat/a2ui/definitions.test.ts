import { describe, expect, it } from "vitest";
import {
  LOGIX_A2UI_CATALOG_ID,
  logixA2UIDefinitions,
  logixA2UISchema,
} from "./definitions";
import { logixA2UICatalog } from "./catalog";

describe("LogiX A2UI catalog contract", () => {
  it("uses Zod v3 schemas compatible with @a2ui/web_core GenericBinder", () => {
    for (const [, def] of Object.entries(logixA2UIDefinitions)) {
      const internalDef = (def.props as unknown as { _def?: { typeName?: string } })
        ._def;
      expect(internalDef?.typeName).toBe("ZodObject");
    }
  });

  it("keeps catalog definitions and JSON schema components in sync without forms", () => {
    const defKeys = Object.keys(logixA2UIDefinitions).sort();
    const schemaKeys = Object.keys(logixA2UISchema.components).sort();

    expect(logixA2UISchema.catalogId).toBe(LOGIX_A2UI_CATALOG_ID);
    expect(schemaKeys).toEqual(defKeys);
    expect(defKeys).not.toContain("DynamicForm");
    expect(defKeys).toEqual(
      expect.arrayContaining([
        "InfoCard",
        "InfoCard.Children",
        "MetricGrid",
        "Metric",
        "KeyValueList",
        "SimpleTable",
        "TrendChart",
        "BarChart",
        "PieChart",
        "RouteTimeline",
        "AlertList",
        "ProgressList",
        "ActionPanel",
      ]),
    );
  });

  it("initializes the A2UI catalog with registered custom components and excludes form/media inputs", () => {
    expect(logixA2UICatalog.id).toBe(LOGIX_A2UI_CATALOG_ID);

    for (const name of Object.keys(logixA2UIDefinitions)) {
      expect(logixA2UICatalog.components.has(name)).toBe(true);
    }

    for (const layoutName of ["Column", "Row", "Card", "Text", "Divider", "List"]) {
      expect(logixA2UICatalog.components.has(layoutName)).toBe(true);
    }

    for (const excluded of [
      "DynamicForm",
      "TextField",
      "CheckBox",
      "ChoicePicker",
      "Slider",
      "DateTimeInput",
      "AudioPlayer",
      "Video",
    ]) {
      expect(logixA2UICatalog.components.has(excluded)).toBe(false);
    }
  });

  it("allows up to 8 clickable actions in ActionPanel and rejects more than 8", () => {
    const schema = logixA2UIDefinitions.ActionPanel.props;
    const makeActions = (count: number) =>
      Array.from({ length: count }, (_, i) => ({
        label: `Option ${i + 1}`,
        intent: `select_option_${i + 1}`,
        prompt: `Chọn phương án ${i + 1}`,
      }));

    expect(
      schema.safeParse({
        title: "Chọn kho",
        description: "Chọn kho cần dự báo",
        actions: makeActions(8),
      }).success,
    ).toBe(true);

    expect(
      schema.safeParse({
        title: "Chọn kho",
        description: "Chọn kho cần dự báo",
        actions: makeActions(9),
      }).success,
    ).toBe(false);

    expect(
      logixA2UISchema.components.ActionPanel.allOf[1].properties.actions
        .maxItems,
    ).toBe(8);
  });

  it("parses AlertList and ProgressList payloads cleanly", () => {
    const alertResult = logixA2UIDefinitions.AlertList.props.safeParse({
      title: "Cảnh báo tồn kho",
      alerts: [
        {
          severity: "danger",
          title: "SKU-001 sắp hết hàng",
          detail: "Tồn khả dụng thấp hơn dự báo 7 ngày.",
          meta: "WH-HCM-01",
        },
        {
          title: "Đơn SO-102 trễ SLA",
        },
      ],
    });
    expect(alertResult.success).toBe(true);
    if (alertResult.success) {
      expect(alertResult.data.alerts[1]?.severity).toBe("warning");
    }

    const progressResult = logixA2UIDefinitions.ProgressList.props.safeParse({
      title: "Công suất kho",
      items: [
        { label: "WH-HCM-01", value: 92, max: 100, unit: "%" },
        { label: "WH-HN-01", value: 45, unit: "pallet", tone: "info" },
      ],
    });
    expect(progressResult.success).toBe(true);
    if (progressResult.success) {
      expect(progressResult.data.items[0]?.tone).toBeUndefined();
      expect(progressResult.data.items[1]?.max).toBe(100);
    }
  });
});
