import { z } from "zod/v3";

export const LOGIX_A2UI_CATALOG_ID = "logix.copilot";

export const logixToneSchema = z
  .enum(["neutral", "success", "warning", "danger", "info"])
  .default("neutral");

const metricChildSchema = z.union([
  z.string(),
  z
    .object({
      id: z.string().optional(),
      component: z.literal("Metric").optional(),
      label: z.string().optional(),
      value: z.string().optional(),
      delta: z.string().optional(),
      tone: logixToneSchema.optional(),
    })
    .passthrough(),
]);

const infoCardChildSchema = z.union([
  z.string(),
  z
    .object({
      id: z.string().optional(),
      component: z.literal("InfoCard.Children").optional(),
      title: z.string().optional(),
      body: z.string().optional(),
      items: z.array(z.string()).max(8).optional(),
      tone: logixToneSchema.optional(),
    })
    .passthrough(),
]);

export const logixA2UIDefinitions = {
  InfoCard: {
    description:
      "Concise status, advisory, alert, or summary card with title, body, optional status badge, tone, highlights, and optional InfoCard.Children blocks.",
    props: z.object({
      title: z.string().describe("Short card title."),
      body: z.string().describe("Concise explanation or recommendation."),
      status: z
        .string()
        .optional()
        .describe("Optional short status badge near the title."),
      tone: logixToneSchema.describe("Semantic visual tone for the card."),
      highlights: z
        .array(z.string())
        .max(6)
        .optional()
        .describe("Optional short bullet highlights."),
      children: z
        .array(infoCardChildSchema)
        .max(6)
        .optional()
        .describe("Optional InfoCard.Children IDs or inline child objects."),
    }),
  },
  "InfoCard.Children": {
    description:
      "Child subsection inside InfoCard for concise grouped details or bullet items.",
    props: z.object({
      title: z.string().optional().describe("Optional subsection title."),
      body: z.string().optional().describe("Optional subsection body."),
      items: z
        .array(z.string())
        .max(8)
        .optional()
        .describe("Optional bullet items."),
      tone: logixToneSchema.optional().describe("Semantic tone."),
    }),
  },
  MetricGrid: {
    description:
      "KPI dashboard grid showing 1 to 6 numeric or status metrics (e.g., 7-day forecast total, available stock, shortfall, MAPE/RMSE, distance saved %, status counts).",
    props: z.object({
      title: z.string().optional().describe("Optional metric grid heading."),
      metrics: z
        .array(
          z.object({
            label: z.string().describe("Metric label."),
            value: z.string().describe("Formatted metric value."),
            delta: z
              .string()
              .optional()
              .describe("Optional comparison, percentage, or context note."),
            tone: logixToneSchema.describe("Semantic tone for this metric."),
          }),
        )
        .min(1)
        .max(6)
        .optional(),
      children: z
        .array(metricChildSchema)
        .max(6)
        .optional()
        .describe("Optional Metric component IDs or inline Metric objects."),
    }),
  },
  Metric: {
    description: "Single KPI metric tile used inside MetricGrid.",
    props: z.object({
      label: z.string().describe("Metric label."),
      value: z.string().describe("Formatted metric value."),
      delta: z.string().optional().describe("Optional change or note."),
      tone: logixToneSchema.describe("Semantic tone."),
    }),
  },
  KeyValueList: {
    description:
      "Compact structured key-value card for a single record detail (order, shipment, trip, warehouse, vehicle, driver, or organization metadata).",
    props: z.object({
      title: z.string().optional().describe("Optional card title."),
      items: z
        .array(
          z.object({
            label: z.string().describe("Field label."),
            value: z.string().describe("Field value."),
          }),
        )
        .min(1)
        .max(16),
    }),
  },
  SimpleTable: {
    description:
      "Multi-column data table for lists of orders, shipments, stockout risks, inventory balances, trips, schedules, or master data records. Known status/risk tokens render as colored pills.",
    props: z.object({
      title: z.string().optional().describe("Optional table title."),
      columns: z
        .array(z.string().describe("Column header text."))
        .min(1)
        .max(12),
      rows: z
        .array(
          z
            .array(z.string())
            .describe("Row cell values aligned with columns."),
        )
        .min(1)
        .max(100),
    }),
  },
  TrendChart: {
    description:
      "Time-series line/area chart for SKU demand forecasts (with optional lower/upper confidence interval bounds) or daily stock movements.",
    props: z.object({
      title: z.string().describe("Chart title."),
      description: z
        .string()
        .optional()
        .describe("Optional chart subtitle or time range note."),
      valueLabel: z
        .string()
        .optional()
        .describe("Legend label for the primary series."),
      unit: z
        .string()
        .optional()
        .describe("Optional unit suffix for tooltip values."),
      data: z
        .array(
          z.object({
            label: z.string().describe("Date or time bucket label."),
            value: z.number().describe("Primary predicted or actual value."),
            lower: z
              .number()
              .optional()
              .describe("Optional lower confidence interval bound."),
            upper: z
              .number()
              .optional()
              .describe("Optional upper confidence interval bound."),
          }),
        )
        .min(2)
        .max(60),
    }),
  },
  BarChart: {
    description:
      "Categorical comparison bar chart (1 or 2 series), ideal for available stock vs predicted demand per SKU, baseline vs OR-Tools route distance, or orders per warehouse.",
    props: z.object({
      title: z.string().describe("Chart title."),
      description: z.string().optional().describe("Optional subtitle."),
      primaryLabel: z
        .string()
        .optional()
        .describe("Legend label for the primary bar series."),
      secondaryLabel: z
        .string()
        .optional()
        .describe("Legend label for the optional secondary bar series."),
      unit: z.string().optional().describe("Optional unit suffix."),
      data: z
        .array(
          z.object({
            label: z.string().describe("Category label."),
            value: z.number().describe("Primary numeric value."),
            secondaryValue: z
              .number()
              .optional()
              .describe("Optional secondary comparison value."),
          }),
        )
        .min(1)
        .max(20),
    }),
  },
  PieChart: {
    description:
      "Donut chart for proportional distribution across 2 to 8 categories (e.g., order status breakdown, stockout risk severity, trip statuses).",
    props: z.object({
      title: z.string().describe("Chart title."),
      description: z.string().optional().describe("Optional subtitle."),
      data: z
        .array(
          z.object({
            label: z.string().describe("Category label."),
            value: z.number().describe("Numeric value for this category."),
          }),
        )
        .min(2)
        .max(8),
    }),
  },
  RouteTimeline: {
    description:
      "Ordered vertical delivery stop sequence for trips, OR-Tools route proposals, and assigned driver trips.",
    props: z.object({
      title: z.string().describe("Timeline title (e.g., trip code)."),
      subtitle: z
        .string()
        .optional()
        .describe("Optional subtitle (e.g., vehicle/driver or plan version)."),
      summary: z
        .string()
        .optional()
        .describe("Optional compact summary (e.g., total km, savings)."),
      stops: z
        .array(
          z.object({
            sequence: z
              .number()
              .describe("Stop order number (1, 2, 3, ...)."),
            title: z.string().describe("Stop name, customer, or shipment code."),
            subtitle: z
              .string()
              .optional()
              .describe("Optional address or load info."),
            status: z
              .enum(["completed", "current", "pending", "failed"])
              .default("pending")
              .describe("Stop delivery status."),
            meta: z
              .string()
              .optional()
              .describe("Optional short badge text (e.g., weight, ETA, code)."),
          }),
        )
        .min(1)
        .max(40),
    }),
  },
  AlertList: {
    description:
      "Use to highlight risks/warnings such as low stock, SLA delays, overdue trips. 1-8 alerts ordered by severity.",
    props: z.object({
      title: z.string().optional().describe("Optional alert list heading."),
      alerts: z
        .array(
          z.object({
            severity: z
              .enum(["info", "warning", "danger", "success"])
              .default("warning")
              .describe("Alert severity level."),
            title: z.string().describe("Short alert title."),
            detail: z
              .string()
              .optional()
              .describe("Optional explanation or recommended action."),
            meta: z
              .string()
              .optional()
              .describe("Optional short tag (e.g., SKU, warehouse, time)."),
          }),
        )
        .min(1)
        .max(8),
    }),
  },
  ProgressList: {
    description:
      "Use for percentage/capacity indicators such as warehouse utilization, on-time delivery rate, vehicle load. 1-8 items.",
    props: z.object({
      title: z.string().optional().describe("Optional progress list heading."),
      items: z
        .array(
          z.object({
            label: z.string().describe("Indicator label."),
            value: z.number().min(0).describe("Current numeric value."),
            max: z
              .number()
              .optional()
              .default(100)
              .describe("Maximum numeric value (defaults to 100)."),
            unit: z.string().optional().describe("Optional unit suffix."),
            tone: logixToneSchema
              .optional()
              .describe("Optional semantic bar tone."),
          }),
        )
        .min(1)
        .max(8),
    }),
  },
  ActionPanel: {
    description:
      "Interactive option-picker or recommended next-step panel with 1 to 8 clickable non-destructive buttons that send a follow-up chat prompt when clicked (ideal for choosing a warehouse, SKU, trip, order, or next step).",
    props: z.object({
      title: z.string().describe("Panel title."),
      description: z
        .string()
        .describe("Short context or guidance for the suggested actions."),
      actions: z
        .array(
          z.object({
            label: z.string().describe("Short button label."),
            intent: z
              .string()
              .describe("Semantic intent identifier for this suggestion."),
            prompt: z
              .string()
              .optional()
              .describe(
                "Optional explicit follow-up prompt sent when clicked; defaults to label.",
              ),
          }),
        )
        .min(1)
        .max(8),
    }),
  },
};

const toneJsonSchema = {
  type: "string",
  enum: ["neutral", "success", "warning", "danger", "info"],
  default: "neutral",
} as const;

export const logixA2UISchema = {
  catalogId: LOGIX_A2UI_CATALOG_ID,
  components: {
    InfoCard: {
      allOf: [
        { $ref: "common_types.json#/$defs/ComponentCommon" },
        {
          description:
            "Concise visual answer card with title, body, optional status badge, tone, highlights, and optional InfoCard.Children.",
          properties: {
            component: { const: "InfoCard" },
            title: { type: "string" },
            body: { type: "string" },
            status: { type: "string" },
            tone: toneJsonSchema,
            highlights: {
              type: "array",
              items: { type: "string" },
              maxItems: 6,
            },
            children: {
              type: "array",
              maxItems: 6,
              items: {
                anyOf: [
                  { type: "string" },
                  {
                    type: "object",
                    properties: {
                      id: { type: "string" },
                      component: { const: "InfoCard.Children" },
                      title: { type: "string" },
                      body: { type: "string" },
                      items: {
                        type: "array",
                        maxItems: 8,
                        items: { type: "string" },
                      },
                      tone: toneJsonSchema,
                    },
                    required: ["component"],
                  },
                ],
              },
            },
          },
          required: ["component", "title", "body"],
        },
      ],
    },
    "InfoCard.Children": {
      allOf: [
        { $ref: "common_types.json#/$defs/ComponentCommon" },
        {
          description: "Child subsection inside InfoCard.",
          properties: {
            component: { const: "InfoCard.Children" },
            title: { type: "string" },
            body: { type: "string" },
            items: {
              type: "array",
              maxItems: 8,
              items: { type: "string" },
            },
            tone: toneJsonSchema,
          },
          required: ["component"],
        },
      ],
    },
    MetricGrid: {
      allOf: [
        { $ref: "common_types.json#/$defs/ComponentCommon" },
        {
          description:
            "KPI grid for 1 to 6 metrics (demand totals, stock levels, model error metrics, route savings, status counts).",
          properties: {
            component: { const: "MetricGrid" },
            title: { type: "string" },
            metrics: {
              type: "array",
              minItems: 1,
              maxItems: 6,
              items: {
                type: "object",
                properties: {
                  label: { type: "string" },
                  value: { type: "string" },
                  delta: { type: "string" },
                  tone: toneJsonSchema,
                },
                required: ["label", "value"],
              },
            },
            children: {
              type: "array",
              maxItems: 6,
              items: {
                anyOf: [
                  { type: "string" },
                  {
                    type: "object",
                    properties: {
                      id: { type: "string" },
                      component: { const: "Metric" },
                      label: { type: "string" },
                      value: { type: "string" },
                      delta: { type: "string" },
                      tone: toneJsonSchema,
                    },
                    required: ["component", "label", "value"],
                  },
                ],
              },
            },
          },
          required: ["component"],
        },
      ],
    },
    Metric: {
      allOf: [
        { $ref: "common_types.json#/$defs/ComponentCommon" },
        {
          description: "Single KPI metric tile inside MetricGrid.",
          properties: {
            component: { const: "Metric" },
            label: { type: "string" },
            value: { type: "string" },
            delta: { type: "string" },
            tone: toneJsonSchema,
          },
          required: ["component", "label", "value"],
        },
      ],
    },
    KeyValueList: {
      allOf: [
        { $ref: "common_types.json#/$defs/ComponentCommon" },
        {
          description:
            "Structured key-value metadata card for single order, shipment, trip, warehouse, vehicle, driver, or organization details.",
          properties: {
            component: { const: "KeyValueList" },
            title: { type: "string" },
            items: {
              type: "array",
              minItems: 1,
              maxItems: 16,
              items: {
                type: "object",
                properties: {
                  label: { type: "string" },
                  value: { type: "string" },
                },
                required: ["label", "value"],
              },
            },
          },
          required: ["component", "items"],
        },
      ],
    },
    SimpleTable: {
      allOf: [
        { $ref: "common_types.json#/$defs/ComponentCommon" },
        {
          description:
            "Tabular list view for orders, shipments, stockout risks, inventory balances, trips, schedules, or master data records.",
          properties: {
            component: { const: "SimpleTable" },
            title: { type: "string" },
            columns: {
              type: "array",
              minItems: 1,
              maxItems: 12,
              items: { type: "string" },
            },
            rows: {
              type: "array",
              minItems: 1,
              maxItems: 100,
              items: {
                type: "array",
                items: { type: "string" },
              },
            },
          },
          required: ["component", "columns", "rows"],
        },
      ],
    },
    TrendChart: {
      allOf: [
        { $ref: "common_types.json#/$defs/ComponentCommon" },
        {
          description:
            "Time-series line/area chart for SKU demand forecasts (optional lower/upper confidence interval) or stock movement trends.",
          properties: {
            component: { const: "TrendChart" },
            title: { type: "string" },
            description: { type: "string" },
            valueLabel: { type: "string" },
            unit: { type: "string" },
            data: {
              type: "array",
              minItems: 2,
              maxItems: 60,
              items: {
                type: "object",
                properties: {
                  label: { type: "string" },
                  value: { type: "number" },
                  lower: { type: "number" },
                  upper: { type: "number" },
                },
                required: ["label", "value"],
              },
            },
          },
          required: ["component", "title", "data"],
        },
      ],
    },
    BarChart: {
      allOf: [
        { $ref: "common_types.json#/$defs/ComponentCommon" },
        {
          description:
            "Categorical comparison bar chart with 1 or 2 series (stock vs demand, baseline vs optimized distance, orders by warehouse).",
          properties: {
            component: { const: "BarChart" },
            title: { type: "string" },
            description: { type: "string" },
            primaryLabel: { type: "string" },
            secondaryLabel: { type: "string" },
            unit: { type: "string" },
            data: {
              type: "array",
              minItems: 1,
              maxItems: 20,
              items: {
                type: "object",
                properties: {
                  label: { type: "string" },
                  value: { type: "number" },
                  secondaryValue: { type: "number" },
                },
                required: ["label", "value"],
              },
            },
          },
          required: ["component", "title", "data"],
        },
      ],
    },
    PieChart: {
      allOf: [
        { $ref: "common_types.json#/$defs/ComponentCommon" },
        {
          description:
            "Donut chart showing proportional breakdown across 2 to 8 categories.",
          properties: {
            component: { const: "PieChart" },
            title: { type: "string" },
            description: { type: "string" },
            data: {
              type: "array",
              minItems: 2,
              maxItems: 8,
              items: {
                type: "object",
                properties: {
                  label: { type: "string" },
                  value: { type: "number" },
                },
                required: ["label", "value"],
              },
            },
          },
          required: ["component", "title", "data"],
        },
      ],
    },
    RouteTimeline: {
      allOf: [
        { $ref: "common_types.json#/$defs/ComponentCommon" },
        {
          description:
            "Ordered vertical stop sequence for delivery trips and OR-Tools route optimization proposals.",
          properties: {
            component: { const: "RouteTimeline" },
            title: { type: "string" },
            subtitle: { type: "string" },
            summary: { type: "string" },
            stops: {
              type: "array",
              minItems: 1,
              maxItems: 40,
              items: {
                type: "object",
                properties: {
                  sequence: { type: "number" },
                  title: { type: "string" },
                  subtitle: { type: "string" },
                  status: {
                    type: "string",
                    enum: ["completed", "current", "pending", "failed"],
                    default: "pending",
                  },
                  meta: { type: "string" },
                },
                required: ["sequence", "title"],
              },
            },
          },
          required: ["component", "title", "stops"],
        },
      ],
    },
    AlertList: {
      allOf: [
        { $ref: "common_types.json#/$defs/ComponentCommon" },
        {
          description:
            "Use to highlight risks/warnings such as low stock, SLA delays, overdue trips. 1-8 alerts ordered by severity.",
          properties: {
            component: { const: "AlertList" },
            title: { type: "string" },
            alerts: {
              type: "array",
              minItems: 1,
              maxItems: 8,
              items: {
                type: "object",
                properties: {
                  severity: {
                    type: "string",
                    enum: ["info", "warning", "danger", "success"],
                    default: "warning",
                  },
                  title: { type: "string" },
                  detail: { type: "string" },
                  meta: { type: "string" },
                },
                required: ["title"],
              },
            },
          },
          required: ["component", "alerts"],
        },
      ],
    },
    ProgressList: {
      allOf: [
        { $ref: "common_types.json#/$defs/ComponentCommon" },
        {
          description:
            "Use for percentage/capacity indicators such as warehouse utilization, on-time delivery rate, vehicle load. 1-8 items.",
          properties: {
            component: { const: "ProgressList" },
            title: { type: "string" },
            items: {
              type: "array",
              minItems: 1,
              maxItems: 8,
              items: {
                type: "object",
                properties: {
                  label: { type: "string" },
                  value: { type: "number", minimum: 0 },
                  max: { type: "number", default: 100 },
                  unit: { type: "string" },
                  tone: toneJsonSchema,
                },
                required: ["label", "value"],
              },
            },
          },
          required: ["component", "items"],
        },
      ],
    },
    ActionPanel: {
      allOf: [
        { $ref: "common_types.json#/$defs/ComponentCommon" },
        {
          description:
            "Interactive option-picker or recommended next-step panel with 1 to 8 non-destructive buttons that send a follow-up chat prompt.",
          properties: {
            component: { const: "ActionPanel" },
            title: { type: "string" },
            description: { type: "string" },
            actions: {
              type: "array",
              minItems: 1,
              maxItems: 8,
              items: {
                type: "object",
                properties: {
                  label: { type: "string" },
                  intent: { type: "string" },
                  prompt: { type: "string" },
                },
                required: ["label", "intent"],
              },
            },
          },
          required: ["component", "title", "description", "actions"],
        },
      ],
    },
  },
} as const;
