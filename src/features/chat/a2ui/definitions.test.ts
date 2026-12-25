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
});
