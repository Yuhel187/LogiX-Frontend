import { createCatalog, filterCatalog } from "@copilotkit/a2ui-renderer";
import type { CatalogDefinitions } from "@copilotkit/a2ui-renderer";
import {
  LOGIX_A2UI_CATALOG_ID,
  logixA2UIDefinitions,
} from "@/features/chat/a2ui/definitions";
import { logixA2UIRenderers } from "@/features/chat/a2ui/renderers";

// Exclude form-input and unused media primitives so the FE catalog SSOT never
// advertises or renders input forms.
const EXCLUDED_BASIC_COMPONENTS = new Set([
  "TextField",
  "CheckBox",
  "ChoicePicker",
  "Slider",
  "DateTimeInput",
  "AudioPlayer",
  "Video",
]);

// Cast across zod@4's bundled zod/v3 and @copilotkit/a2ui-renderer's zod@3.25
// (runtime shape is verified by definitions.test.ts).
const rawLogixCatalog = createCatalog(
  logixA2UIDefinitions as unknown as CatalogDefinitions,
  logixA2UIRenderers as unknown as Parameters<typeof createCatalog>[1],
  {
    catalogId: LOGIX_A2UI_CATALOG_ID,
    includeBasicCatalog: true,
  },
);

export const logixA2UICatalog = filterCatalog(
  rawLogixCatalog,
  (name) => !EXCLUDED_BASIC_COMPONENTS.has(name),
);
