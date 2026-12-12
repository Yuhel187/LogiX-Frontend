export type ExportFormat = "xlsx" | "csv" | "pdf";

export type ExportScope = "filtered" | "current_page";

export type ExportOrientation = "landscape" | "portrait";

export type ExportCellValue = string | number | boolean | null | undefined;

export interface ExportColumn<T> {
  key: string;
  header: string;
  getValue: (row: T) => ExportCellValue;
  type?: "text" | "number" | "integer" | "date";
  width?: number;
  align?: "left" | "center" | "right";
  defaultSelected?: boolean;
  formatDisplay?: (row: T) => string;
  summary?: (rows: T[]) => ExportCellValue;
}

export interface ExportFilterEntry {
  label: string;
  value: string;
}

export interface ExportMetadata {
  organizationName?: string;
  organizationCode?: string;
  preparedBy?: string;
  exportedAt: Date;
  locale: "vi" | "en";
  filters?: ExportFilterEntry[];
  note?: string;
  totalRecords: number;
  exportedRecords: number;
  truncated?: boolean;
  maxRows?: number;
}

export interface ExportSignatureSlot {
  title: string;
  subtitle?: string;
  signerName?: string;
}

export interface ExportSignatureConfig {
  enabled: boolean;
  dateLine?: string;
  slots: ExportSignatureSlot[];
}

export interface ExportDocument<T> {
  fileNameBase: string;
  sheetName: string;
  title: string;
  subtitle?: string;
  columns: ExportColumn<T>[];
  rows: T[];
  metadata: ExportMetadata;
  signature?: ExportSignatureConfig;
  orientation?: ExportOrientation;
  summaryLabel?: string;
}
