import type { ExportCellValue, ExportSignatureConfig } from "./types";

const INVALID_FILENAME_CHARS = /[<>:"/\\|?*\x00-\x1F]+/g;
const INVALID_SHEET_CHARS = /[\\/?*[\]:]+/g;
const FORMULA_PREFIX = /^[=+\-@\t\r]/;
const NUMERIC_STRING = /^-?\d+(?:\.\d+)?$/;

export function sanitizeFileName(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(INVALID_FILENAME_CHARS, "-")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  return cleaned || "report";
}

export function sanitizeSheetName(raw: string): string {
  const cleaned = raw
    .replace(INVALID_SHEET_CHARS, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 31);
  return cleaned || "Report";
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Neutralizes spreadsheet formula injection (CSV/Excel) for untrusted string values
 * while preserving legitimate negative numbers.
 */
export function neutralizeFormulaInjection(value: string): string {
  if (!value) return value;
  if (NUMERIC_STRING.test(value.trim())) return value;
  if (FORMULA_PREFIX.test(value)) {
    return `'${value}`;
  }
  return value;
}

export function formatExportTimestamp(
  date: Date,
  locale: "vi" | "en"
): string {
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat(locale === "vi" ? "vi-VN" : "en-US", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function buildFileTimestamp(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}`;
}

/**
 * Parses a decimal string or number safely and returns a finite number (or null).
 */
export function toFiniteNumber(value: ExportCellValue): number | null {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return null;
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

/**
 * Sums decimal values with 3-decimal-place precision using integer milli-units
 * to avoid IEEE-754 floating-point drift (e.g. 0.1 + 0.2).
 */
export function sumDecimalValues(
  values: ReadonlyArray<string | number | null | undefined>
): number {
  let totalMilli = 0;
  for (const val of values) {
    const num = toFiniteNumber(val);
    if (num !== null) {
      totalMilli += Math.round(num * 1000);
    }
  }
  return totalMilli / 1000;
}

export function formatCellForText(
  value: ExportCellValue,
  locale: "vi" | "en",
  type?: "text" | "number" | "integer" | "date"
): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "boolean") {
    if (locale === "vi") return value ? "Có" : "Không";
    return value ? "Yes" : "No";
  }
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return "";
    if (type === "integer") {
      return new Intl.NumberFormat(locale === "vi" ? "vi-VN" : "en-US", {
        maximumFractionDigits: 0,
      }).format(value);
    }
    return new Intl.NumberFormat(locale === "vi" ? "vi-VN" : "en-US", {
      maximumFractionDigits: 3,
    }).format(value);
  }
  return String(value);
}

export function buildDefaultSignatureConfig(
  locale: "vi" | "en",
  preparedBy?: string,
  enabled = true
): ExportSignatureConfig {
  if (locale === "vi") {
    return {
      enabled,
      dateLine: "Ngày ...... tháng ...... năm 20....",
      slots: [
        {
          title: "Người lập biểu",
          subtitle: "(Ký, ghi rõ họ tên)",
          signerName: preparedBy,
        },
        {
          title: "Người kiểm tra",
          subtitle: "(Ký, ghi rõ họ tên)",
        },
        {
          title: "Phê duyệt",
          subtitle: "(Ký, đóng dấu, ghi rõ họ tên)",
        },
      ],
    };
  }
  return {
    enabled,
    dateLine: "Date: ...... / ...... / 20....",
    slots: [
      {
        title: "Prepared by",
        subtitle: "(Signature & full name)",
        signerName: preparedBy,
      },
      {
        title: "Reviewed by",
        subtitle: "(Signature & full name)",
      },
      {
        title: "Approved by",
        subtitle: "(Signature, stamp & full name)",
      },
    ],
  };
}

export function triggerBlobDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  anchor.style.display = "none";
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1500);
}
