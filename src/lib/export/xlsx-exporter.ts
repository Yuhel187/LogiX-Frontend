import {
  buildFileTimestamp,
  formatExportTimestamp,
  neutralizeFormulaInjection,
  sanitizeFileName,
  sanitizeSheetName,
  toFiniteNumber,
  triggerBlobDownload,
} from "./helpers";
import type { ExportCellValue, ExportDocument } from "./types";

const HEADER_FILL = "FF0F5132"; // Deep emerald corporate header
const ZEBRA_FILL = "FFF8FAFC";
const SUMMARY_FILL = "FFECFDF5";
const BORDER_COLOR = "FFD1D5DB";
const DARK_BORDER_COLOR = "FF0F5132";
const MUTED_TEXT = "FF475569";

function normalizeExcelCellValue(
  value: ExportCellValue,
  type?: "text" | "number" | "integer" | "date"
): string | number | null {
  if (value === null || value === undefined) return null;
  if (type === "number" || type === "integer") {
    const num = toFiniteNumber(value);
    if (num !== null) return num;
  }
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  return neutralizeFormulaInjection(String(value));
}

/**
 * Builds a styled `.xlsx` workbook buffer using dynamically imported `exceljs`.
 */
export async function buildXlsxBuffer<T>(
  doc: ExportDocument<T>
): Promise<ArrayBuffer> {
  const ExcelJSModule = await import("exceljs");
  const ExcelJS = ExcelJSModule.default ?? ExcelJSModule;

  const workbook = new ExcelJS.Workbook();
  workbook.creator = doc.metadata.preparedBy || "LogiX";
  workbook.created = doc.metadata.exportedAt;
  workbook.modified = doc.metadata.exportedAt;

  const isVi = doc.metadata.locale === "vi";
  const colCount = Math.max(doc.columns.length, 1);

  const sheet = workbook.addWorksheet(sanitizeSheetName(doc.sheetName), {
    pageSetup: {
      paperSize: 9, // A4
      orientation: doc.orientation ?? "landscape",
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      margins: {
        left: 0.4,
        right: 0.4,
        top: 0.5,
        bottom: 0.5,
        header: 0.25,
        footer: 0.25,
      },
    },
  });

  // 1. Organization header
  let currentRow = 1;
  if (doc.metadata.organizationName) {
    const orgText = doc.metadata.organizationCode
      ? `${doc.metadata.organizationName} (${doc.metadata.organizationCode})`
      : doc.metadata.organizationName;
    const orgRow = sheet.getRow(currentRow);
    orgRow.getCell(1).value = neutralizeFormulaInjection(orgText);
    orgRow.getCell(1).font = {
      name: "Calibri",
      size: 11,
      bold: true,
      color: { argb: HEADER_FILL },
    };
    if (colCount > 1) {
      sheet.mergeCells(currentRow, 1, currentRow, colCount);
    }
    currentRow += 1;
  }

  // 2. Document title
  const titleRow = sheet.getRow(currentRow);
  titleRow.height = 28;
  titleRow.getCell(1).value = neutralizeFormulaInjection(doc.title.toUpperCase());
  titleRow.getCell(1).font = {
    name: "Calibri",
    size: 15,
    bold: true,
    color: { argb: "FF0F172A" },
  };
  titleRow.getCell(1).alignment = { vertical: "middle", horizontal: "center" };
  if (colCount > 1) {
    sheet.mergeCells(currentRow, 1, currentRow, colCount);
  }
  currentRow += 1;

  // 3. Optional subtitle
  if (doc.subtitle) {
    const subRow = sheet.getRow(currentRow);
    subRow.getCell(1).value = neutralizeFormulaInjection(doc.subtitle);
    subRow.getCell(1).font = {
      name: "Calibri",
      size: 10,
      italic: true,
      color: { argb: MUTED_TEXT },
    };
    subRow.getCell(1).alignment = { vertical: "middle", horizontal: "center" };
    if (colCount > 1) {
      sheet.mergeCells(currentRow, 1, currentRow, colCount);
    }
    currentRow += 1;
  }

  // 4. Metadata summary lines
  const exportedAtText = formatExportTimestamp(
    doc.metadata.exportedAt,
    doc.metadata.locale
  );
  const metaParts = [
    `${isVi ? "Thời gian xuất" : "Exported at"}: ${exportedAtText}`,
    doc.metadata.preparedBy
      ? `${isVi ? "Người lập" : "Prepared by"}: ${doc.metadata.preparedBy}`
      : null,
    `${isVi ? "Số bản ghi" : "Records"}: ${doc.metadata.exportedRecords}/${doc.metadata.totalRecords}`,
  ].filter(Boolean);

  const metaRow = sheet.getRow(currentRow);
  metaRow.getCell(1).value = neutralizeFormulaInjection(metaParts.join("   |   "));
  metaRow.getCell(1).font = {
    name: "Calibri",
    size: 10,
    color: { argb: MUTED_TEXT },
  };
  if (colCount > 1) {
    sheet.mergeCells(currentRow, 1, currentRow, colCount);
  }
  currentRow += 1;

  if (doc.metadata.filters && doc.metadata.filters.length > 0) {
    const filterText = doc.metadata.filters
      .map((f) => `${f.label}: ${f.value}`)
      .join("   |   ");
    const filterRow = sheet.getRow(currentRow);
    filterRow.getCell(1).value = neutralizeFormulaInjection(
      `${isVi ? "Bộ lọc áp dụng" : "Applied filters"}: ${filterText}`
    );
    filterRow.getCell(1).font = {
      name: "Calibri",
      size: 10,
      color: { argb: MUTED_TEXT },
    };
    if (colCount > 1) {
      sheet.mergeCells(currentRow, 1, currentRow, colCount);
    }
    currentRow += 1;
  }

  if (doc.metadata.note) {
    const noteRow = sheet.getRow(currentRow);
    noteRow.getCell(1).value = neutralizeFormulaInjection(
      `${isVi ? "Ghi chú" : "Note"}: ${doc.metadata.note}`
    );
    noteRow.getCell(1).font = {
      name: "Calibri",
      size: 10,
      italic: true,
      color: { argb: "FF334155" },
    };
    if (colCount > 1) {
      sheet.mergeCells(currentRow, 1, currentRow, colCount);
    }
    currentRow += 1;
  }

  if (doc.metadata.truncated) {
    const warnRow = sheet.getRow(currentRow);
    warnRow.getCell(1).value = isVi
      ? `Lưu ý: Dữ liệu được giới hạn tối đa ${doc.metadata.maxRows ?? doc.metadata.exportedRecords} dòng (tổng cộng ${doc.metadata.totalRecords} bản ghi khớp bộ lọc).`
      : `Note: Export capped at ${doc.metadata.maxRows ?? doc.metadata.exportedRecords} rows (${doc.metadata.totalRecords} matching records).`;
    warnRow.getCell(1).font = {
      name: "Calibri",
      size: 10,
      bold: true,
      color: { argb: "FFB45309" },
    };
    if (colCount > 1) {
      sheet.mergeCells(currentRow, 1, currentRow, colCount);
    }
    currentRow += 1;
  }

  // Blank row before table
  currentRow += 1;

  // 5. Table header row
  const headerRowNumber = currentRow;
  const headerRow = sheet.getRow(headerRowNumber);
  headerRow.height = 24;

  doc.columns.forEach((col, index) => {
    const cell = headerRow.getCell(index + 1);
    cell.value = col.header;
    cell.font = {
      name: "Calibri",
      size: 10,
      bold: true,
      color: { argb: "FFFFFFFF" },
    };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: HEADER_FILL },
    };
    cell.alignment = {
      vertical: "middle",
      horizontal:
        col.align ??
        (col.type === "number" || col.type === "integer" ? "right" : "left"),
      wrapText: true,
    };
    cell.border = {
      top: { style: "thin", color: { argb: DARK_BORDER_COLOR } },
      bottom: { style: "thin", color: { argb: DARK_BORDER_COLOR } },
      left: { style: "thin", color: { argb: DARK_BORDER_COLOR } },
      right: { style: "thin", color: { argb: DARK_BORDER_COLOR } },
    };
  });

  // Freeze header row and enable AutoFilter
  sheet.views = [{ state: "frozen", ySplit: headerRowNumber }];
  sheet.autoFilter = {
    from: { row: headerRowNumber, column: 1 },
    to: { row: headerRowNumber, column: colCount },
  };

  currentRow += 1;

  // Track max text length per column for auto-width
  const colMaxLengths = doc.columns.map((col) =>
    Math.max(col.width ?? 12, col.header.length + 3)
  );

  // 6. Data rows
  doc.rows.forEach((row, rowIndex) => {
    const excelRow = sheet.getRow(currentRow);
    const isEven = rowIndex % 2 === 1;

    doc.columns.forEach((col, colIndex) => {
      const cell = excelRow.getCell(colIndex + 1);
      const rawVal = col.getValue(row);
      const cellVal = normalizeExcelCellValue(rawVal, col.type);
      cell.value = cellVal;

      const textLen = cellVal === null ? 0 : String(cellVal).length + 2;
      if (textLen > colMaxLengths[colIndex]) {
        colMaxLengths[colIndex] = Math.min(textLen, 48);
      }

      cell.font = { name: "Calibri", size: 10, color: { argb: "FF0F172A" } };
      if (isEven) {
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: ZEBRA_FILL },
        };
      }
      if (col.type === "number" && typeof cellVal === "number") {
        cell.numFmt = "#,##0.###";
      } else if (col.type === "integer" && typeof cellVal === "number") {
        cell.numFmt = "#,##0";
      }
      cell.alignment = {
        vertical: "middle",
        horizontal:
          col.align ??
          (col.type === "number" || col.type === "integer" ? "right" : "left"),
        wrapText: true,
      };
      cell.border = {
        top: { style: "thin", color: { argb: BORDER_COLOR } },
        bottom: { style: "thin", color: { argb: BORDER_COLOR } },
        left: { style: "thin", color: { argb: BORDER_COLOR } },
        right: { style: "thin", color: { argb: BORDER_COLOR } },
      };
    });

    currentRow += 1;
  });

  // 7. Summary / Totals row
  const hasSummary = doc.columns.some((col) => typeof col.summary === "function");
  if (hasSummary && doc.rows.length > 0) {
    const summaryRow = sheet.getRow(currentRow);
    summaryRow.height = 22;

    doc.columns.forEach((col, colIndex) => {
      const cell = summaryRow.getCell(colIndex + 1);
      const rawSummary = col.summary
        ? col.summary(doc.rows)
        : colIndex === 0
          ? (doc.summaryLabel ?? (isVi ? "Tổng cộng" : "Total"))
          : null;
      const cellVal = normalizeExcelCellValue(rawSummary, col.type);
      cell.value = cellVal;
      cell.font = {
        name: "Calibri",
        size: 10,
        bold: true,
        color: { argb: "FF0F172A" },
      };
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: SUMMARY_FILL },
      };
      if (col.type === "number" && typeof cellVal === "number") {
        cell.numFmt = "#,##0.###";
      } else if (col.type === "integer" && typeof cellVal === "number") {
        cell.numFmt = "#,##0";
      }
      cell.alignment = {
        vertical: "middle",
        horizontal:
          col.align ??
          (col.type === "number" || col.type === "integer" ? "right" : "left"),
      };
      cell.border = {
        top: { style: "medium", color: { argb: DARK_BORDER_COLOR } },
        bottom: { style: "medium", color: { argb: DARK_BORDER_COLOR } },
        left: { style: "thin", color: { argb: BORDER_COLOR } },
        right: { style: "thin", color: { argb: BORDER_COLOR } },
      };
    });

    currentRow += 1;
  }

  // Apply column widths
  doc.columns.forEach((col, idx) => {
    sheet.getColumn(idx + 1).width = Math.max(
      col.width ?? 12,
      Math.min(colMaxLengths[idx], 48)
    );
  });

  // 8. Signature & Date Block
  if (doc.signature?.enabled && doc.signature.slots.length > 0) {
    currentRow += 2;
    const slots = doc.signature.slots;
    const totalCols = Math.max(colCount, slots.length);

    // Date line right-aligned across the last 2 columns (or full width)
    if (doc.signature.dateLine) {
      const dateRow = sheet.getRow(currentRow);
      const dateStartCol = Math.max(1, totalCols - Math.min(2, totalCols) + 1);
      dateRow.getCell(dateStartCol).value = doc.signature.dateLine;
      dateRow.getCell(dateStartCol).font = {
        name: "Calibri",
        size: 10,
        italic: true,
        color: { argb: "FF334155" },
      };
      dateRow.getCell(dateStartCol).alignment = { horizontal: "center" };
      if (totalCols > dateStartCol) {
        sheet.mergeCells(currentRow, dateStartCol, currentRow, totalCols);
      }
      currentRow += 1;
    }

    const titleSigRow = sheet.getRow(currentRow);
    const subSigRow = sheet.getRow(currentRow + 1);
    // Leave 4 blank rows for physical signature & stamp
    for (let blank = 2; blank <= 5; blank += 1) {
      sheet.getRow(currentRow + blank).height = 18;
    }
    const nameSigRow = sheet.getRow(currentRow + 6);

    const span = Math.floor(totalCols / slots.length);
    const remainder = totalCols % slots.length;
    let startCol = 1;

    slots.forEach((slot, idx) => {
      const width = span + (idx < remainder ? 1 : 0);
      const endCol = startCol + Math.max(width, 1) - 1;

      const titleCell = titleSigRow.getCell(startCol);
      titleCell.value = slot.title;
      titleCell.font = { name: "Calibri", size: 10, bold: true };
      titleCell.alignment = { horizontal: "center", vertical: "middle" };

      const subCell = subSigRow.getCell(startCol);
      subCell.value = slot.subtitle ?? "";
      subCell.font = {
        name: "Calibri",
        size: 9,
        italic: true,
        color: { argb: MUTED_TEXT },
      };
      subCell.alignment = { horizontal: "center", vertical: "middle" };

      const nameCell = nameSigRow.getCell(startCol);
      nameCell.value = slot.signerName
        ? neutralizeFormulaInjection(slot.signerName)
        : "........................................";
      nameCell.font = {
        name: "Calibri",
        size: 10,
        bold: Boolean(slot.signerName),
      };
      nameCell.alignment = { horizontal: "center", vertical: "middle" };

      if (endCol > startCol) {
        sheet.mergeCells(currentRow, startCol, currentRow, endCol);
        sheet.mergeCells(currentRow + 1, startCol, currentRow + 1, endCol);
        sheet.mergeCells(currentRow + 6, startCol, currentRow + 6, endCol);
      }

      startCol = endCol + 1;
    });
  }

  const buffer = await workbook.xlsx.writeBuffer();
  if (buffer instanceof ArrayBuffer) return buffer;
  const uint8 = new Uint8Array(buffer as ArrayLike<number>);
  return uint8.buffer.slice(
    uint8.byteOffset,
    uint8.byteOffset + uint8.byteLength
  );
}

export async function exportToXlsx<T>(doc: ExportDocument<T>): Promise<string> {
  const buffer = await buildXlsxBuffer(doc);
  const fileName = `${sanitizeFileName(doc.fileNameBase)}-${buildFileTimestamp(doc.metadata.exportedAt)}.xlsx`;
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  triggerBlobDownload(blob, fileName);
  return fileName;
}
