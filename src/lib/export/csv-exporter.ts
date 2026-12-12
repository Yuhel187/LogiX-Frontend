import {
  buildFileTimestamp,
  formatExportTimestamp,
  neutralizeFormulaInjection,
  sanitizeFileName,
  triggerBlobDownload,
} from "./helpers";
import type { ExportCellValue, ExportDocument } from "./types";

const UTF8_BOM = "\uFEFF";

function serializeCsvCell(value: ExportCellValue): string {
  if (value === null || value === undefined) return "";
  const raw = typeof value === "string" ? neutralizeFormulaInjection(value) : String(value);
  if (/[",\r\n]/.test(raw)) {
    return `"${raw.replace(/"/g, '""')}"`;
  }
  return raw;
}

function toCsvRow(values: ReadonlyArray<ExportCellValue>): string {
  return values.map(serializeCsvCell).join(",");
}

export interface CsvExportOptions {
  includeMetadataHeader?: boolean;
}

/**
 * Generates RFC-4180 CSV content with UTF-8 BOM and formula-injection protection.
 */
export function buildCsvContent<T>(
  doc: ExportDocument<T>,
  options: CsvExportOptions = {}
): string {
  const { includeMetadataHeader = false } = options;
  const lines: string[] = [];
  const isVi = doc.metadata.locale === "vi";

  if (includeMetadataHeader) {
    lines.push(toCsvRow([doc.title]));
    if (doc.metadata.organizationName) {
      lines.push(
        toCsvRow([
          isVi ? "Đơn vị" : "Organization",
          doc.metadata.organizationName,
        ])
      );
    }
    lines.push(
      toCsvRow([
        isVi ? "Thời gian xuất" : "Exported at",
        formatExportTimestamp(doc.metadata.exportedAt, doc.metadata.locale),
      ])
    );
    if (doc.metadata.preparedBy) {
      lines.push(
        toCsvRow([isVi ? "Người lập" : "Prepared by", doc.metadata.preparedBy])
      );
    }
    if (doc.metadata.filters?.length) {
      const summary = doc.metadata.filters
        .map((f) => `${f.label}: ${f.value}`)
        .join(" | ");
      lines.push(toCsvRow([isVi ? "Bộ lọc" : "Filters", summary]));
    }
    if (doc.metadata.note) {
      lines.push(toCsvRow([isVi ? "Ghi chú" : "Note", doc.metadata.note]));
    }
    lines.push("");
  }

  // Column headers
  lines.push(toCsvRow(doc.columns.map((col) => col.header)));

  // Data rows
  for (const row of doc.rows) {
    lines.push(
      toCsvRow(
        doc.columns.map((col) => {
          const val = col.getValue(row);
          if (typeof val === "number" || typeof val === "boolean") return val;
          return col.formatDisplay ? col.formatDisplay(row) : val;
        })
      )
    );
  }

  // Optional summary row
  const hasSummary = doc.columns.some((col) => typeof col.summary === "function");
  if (hasSummary && doc.rows.length > 0) {
    const summaryCells = doc.columns.map((col, idx) => {
      if (col.summary) return col.summary(doc.rows);
      if (idx === 0) return doc.summaryLabel ?? (isVi ? "Tổng cộng" : "Total");
      return "";
    });
    lines.push(toCsvRow(summaryCells));
  }

  // Optional signature block at bottom when explicitly enabled
  if (doc.signature?.enabled && doc.signature.slots.length > 0) {
    lines.push("");
    if (doc.signature.dateLine) {
      lines.push(toCsvRow([doc.signature.dateLine]));
    }
    lines.push(toCsvRow(doc.signature.slots.map((s) => s.title)));
    lines.push(toCsvRow(doc.signature.slots.map((s) => s.subtitle ?? "")));
    lines.push("");
    lines.push("");
    lines.push(toCsvRow(doc.signature.slots.map((s) => s.signerName ?? "")));
  }

  return `${UTF8_BOM}${lines.join("\r\n")}\r\n`;
}

export function exportToCsv<T>(
  doc: ExportDocument<T>,
  options?: CsvExportOptions
): string {
  const csv = buildCsvContent(doc, options);
  const fileName = `${sanitizeFileName(doc.fileNameBase)}-${buildFileTimestamp(doc.metadata.exportedAt)}.csv`;
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  triggerBlobDownload(blob, fileName);
  return fileName;
}
