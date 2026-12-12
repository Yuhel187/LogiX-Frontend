import {
  escapeHtml,
  formatCellForText,
  formatExportTimestamp,
} from "./helpers";
import type { ExportDocument } from "./types";

/**
 * Generates a self-contained, A4 print-ready HTML document with crisp Vietnamese
 * typography, repeating table headers, summary totals, and an optional signature block.
 * All user/domain values are HTML-escaped to prevent XSS.
 */
export function buildPrintableHtml<T>(doc: ExportDocument<T>): string {
  const isVi = doc.metadata.locale === "vi";
  const orientation = doc.orientation ?? "landscape";
  const isPortrait = orientation === "portrait";
  const exportedAtText = formatExportTimestamp(
    doc.metadata.exportedAt,
    doc.metadata.locale
  );

  // Proportional column widths so table-layout: fixed fits A4 portrait & landscape cleanly
  const totalWeight = doc.columns.reduce(
    (sum, col) => sum + Math.max(col.width ?? 14, 8),
    0
  );
  const colGroupHtml =
    doc.columns.length > 0
      ? `<colgroup>${doc.columns
        .map((col) => {
          const pct = ((Math.max(col.width ?? 14, 8) / totalWeight) * 100).toFixed(2);
          return `<col style="width: ${pct}%;" />`;
        })
        .join("")}</colgroup>`
      : "";

  const orgNameHtml = doc.metadata.organizationName
    ? `<div class="org-name">${escapeHtml(doc.metadata.organizationName)}${doc.metadata.organizationCode
      ? ` <span class="org-code">(${escapeHtml(doc.metadata.organizationCode)})</span>`
      : ""
    }</div>`
    : `<div class="org-name">LogiX Logistics</div>`;

  const filterChipsHtml =
    doc.metadata.filters && doc.metadata.filters.length > 0
      ? `<div class="meta-box">
          <strong>${isVi ? "Bộ lọc áp dụng:" : "Applied filters:"}</strong>
          ${doc.metadata.filters
        .map(
          (f) =>
            `<span class="filter-chip"><strong>${escapeHtml(f.label)}:</strong> ${escapeHtml(f.value)}</span>`
        )
        .join(" ")}
        </div>`
      : "";

  const noteHtml = doc.metadata.note
    ? `<div class="meta-box note-box"><strong>${isVi ? "Ghi chú:" : "Note:"}</strong> ${escapeHtml(doc.metadata.note)}</div>`
    : "";

  const truncatedHtml = doc.metadata.truncated
    ? `<div class="meta-box warn-box">${isVi
      ? `Lưu ý: Báo cáo giới hạn tối đa ${doc.metadata.maxRows ?? doc.metadata.exportedRecords} dòng (tổng cộng ${doc.metadata.totalRecords} bản ghi khớp bộ lọc).`
      : `Note: Report capped at ${doc.metadata.maxRows ?? doc.metadata.exportedRecords} rows (${doc.metadata.totalRecords} matching records).`
    }</div>`
    : "";

  const headerCellsHtml = doc.columns
    .map((col) => {
      const align =
        col.align ??
        (col.type === "number" || col.type === "integer" ? "right" : "left");
      return `<th class="align-${align}">${escapeHtml(col.header)}</th>`;
    })
    .join("");

  const bodyRowsHtml =
    doc.rows.length === 0
      ? `<tr><td colspan="${Math.max(doc.columns.length, 1)}" class="empty-cell">${isVi ? "Không có dữ liệu phù hợp." : "No matching records."
      }</td></tr>`
      : doc.rows
        .map((row) => {
          const cells = doc.columns
            .map((col) => {
              const align =
                col.align ??
                (col.type === "number" || col.type === "integer"
                  ? "right"
                  : "left");
              const text = col.formatDisplay
                ? col.formatDisplay(row)
                : formatCellForText(
                  col.getValue(row),
                  doc.metadata.locale,
                  col.type
                );
              const numericClass =
                col.type === "number" || col.type === "integer"
                  ? " tabular-nums"
                  : "";
              return `<td class="align-${align}${numericClass}">${escapeHtml(text || "—")}</td>`;
            })
            .join("");
          return `<tr>${cells}</tr>`;
        })
        .join("");

  const hasSummary = doc.columns.some((col) => typeof col.summary === "function");
  const summaryRowHtml =
    hasSummary && doc.rows.length > 0
      ? `<tr class="summary-row">${doc.columns
        .map((col, idx) => {
          const align =
            col.align ??
            (col.type === "number" || col.type === "integer"
              ? "right"
              : "left");
          const val = col.summary
            ? formatCellForText(
              col.summary(doc.rows),
              doc.metadata.locale,
              col.type
            )
            : idx === 0
              ? (doc.summaryLabel ?? (isVi ? "Tổng cộng" : "Total"))
              : "";
          const numericClass =
            col.type === "number" || col.type === "integer"
              ? " tabular-nums"
              : "";
          return `<td class="align-${align}${numericClass}">${escapeHtml(val)}</td>`;
        })
        .join("")}</tr>`
      : "";

  const signatureHtml =
    doc.signature?.enabled && doc.signature.slots.length > 0
      ? `<section class="signature-section">
          ${doc.signature.dateLine
        ? `<div class="signature-date">${escapeHtml(doc.signature.dateLine)}</div>`
        : ""
      }
          <div class="signature-grid" style="grid-template-columns: repeat(${doc.signature.slots.length}, minmax(0, 1fr));">
            ${doc.signature.slots
        .map(
          (slot) => `<div class="signature-slot">
                  <div class="signature-title">${escapeHtml(slot.title)}</div>
                  ${slot.subtitle
              ? `<div class="signature-subtitle">${escapeHtml(slot.subtitle)}</div>`
              : ""
            }
                  <div class="signature-space"></div>
                  <div class="signature-name">${slot.signerName
              ? escapeHtml(slot.signerName)
              : "........................................"
            }</div>
                </div>`
        )
        .join("")}
          </div>
        </section>`
      : "";

  return `<!DOCTYPE html>
<html lang="${doc.metadata.locale}">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(doc.title)}</title>
  <style>
    @page {
      size: A4 ${orientation};
      margin: ${isPortrait ? "10mm 8mm" : "12mm 10mm"};
    }
    * {
      box-sizing: border-box;
    }
    html, body {
      width: 100%;
      margin: 0;
      padding: 0;
      font-family: "Segoe UI", "Inter", -apple-system, BlinkMacSystemFont, Roboto, Arial, sans-serif;
      font-size: ${isPortrait ? "9.5px" : "10.5px"};
      line-height: 1.4;
      color: #0f172a;
      background: #ffffff;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .doc-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 16px;
      padding-bottom: 8px;
      border-bottom: 2px solid #0f5132;
      margin-bottom: 12px;
    }
    .org-name {
      font-size: 13px;
      font-weight: 700;
      color: #0f5132;
    }
    .org-code {
      font-weight: 500;
      color: #475569;
    }
    .doc-meta {
      text-align: right;
      font-size: 9.5px;
      color: #475569;
    }
    .doc-title-block {
      text-align: center;
      margin: 10px 0 12px;
    }
    .doc-title {
      margin: 0;
      font-size: 16px;
      font-weight: 700;
      letter-spacing: 0.02em;
      text-transform: uppercase;
      color: #0f172a;
    }
    .doc-subtitle {
      margin: 3px 0 0;
      font-size: 10.5px;
      color: #475569;
    }
    .meta-box {
      margin-bottom: 8px;
      padding: 6px 10px;
      border: 1px solid #e2e8f0;
      border-radius: 4px;
      background: #f8fafc;
      font-size: 9.5px;
      color: #334155;
    }
    .filter-chip {
      display: inline-block;
      margin-left: 8px;
    }
    .note-box {
      background: #ffffff;
    }
    .warn-box {
      border-color: #f59e0b;
      background: #fffbeb;
      color: #92400e;
      font-weight: 600;
    }
    table {
      width: 100%;
      table-layout: fixed;
      border-collapse: collapse;
      margin-top: 8px;
      font-size: ${isPortrait ? "8.2px" : "9.5px"};
    }
    thead {
      display: table-header-group;
    }
    tr {
      page-break-inside: avoid;
    }
    th {
      background: #0f5132;
      color: #ffffff;
      font-weight: 600;
      padding: ${isPortrait ? "5px 4px" : "6px 7px"};
      border: 1px solid #0f5132;
      text-align: left;
      white-space: normal;
      overflow-wrap: break-word;
      word-break: break-word;
    }
    td {
      padding: ${isPortrait ? "4px 4px" : "5px 7px"};
      border: 1px solid #cbd5e1;
      vertical-align: top;
      overflow-wrap: anywhere;
      word-break: break-word;
    }
    tbody tr:nth-child(even) td {
      background: #f8fafc;
    }
    .summary-row td {
      background: #ecfdf5 !important;
      font-weight: 700;
      border-top: 2px solid #0f5132;
      border-bottom: 2px solid #0f5132;
    }
    .align-left { text-align: left; }
    .align-center { text-align: center; }
    .align-right { text-align: right; }
    .tabular-nums { font-variant-numeric: tabular-nums; }
    .empty-cell {
      text-align: center;
      padding: 18px;
      color: #64748b;
    }
    .signature-section {
      margin-top: 22px;
      page-break-inside: avoid;
      break-inside: avoid;
    }
    .signature-date {
      text-align: right;
      font-style: italic;
      font-size: 10px;
      color: #334155;
      margin-bottom: 10px;
      padding-right: 16px;
    }
    .signature-grid {
      display: grid;
      gap: 16px;
      text-align: center;
    }
    .signature-title {
      font-weight: 700;
      font-size: 10.5px;
      color: #0f172a;
    }
    .signature-subtitle {
      font-style: italic;
      font-size: 9px;
      color: #64748b;
      margin-top: 2px;
    }
    .signature-space {
      height: 68px;
    }
    .signature-name {
      font-weight: 600;
      font-size: 10px;
      color: #0f172a;
    }
  </style>
</head>
<body>
  <header class="doc-header">
    <div>
      ${orgNameHtml}
      <div style="font-size: 9.5px; color: #64748b; margin-top: 2px;">
        ${isVi ? "Hệ thống quản lý Logistics LogiX" : "LogiX Logistics Management System"}
      </div>
    </div>
    <div class="doc-meta">
      <div>${isVi ? "Thời gian xuất:" : "Exported at:"} <strong>${escapeHtml(exportedAtText)}</strong></div>
      ${doc.metadata.preparedBy
      ? `<div>${isVi ? "Người lập:" : "Prepared by:"} <strong>${escapeHtml(doc.metadata.preparedBy)}</strong></div>`
      : ""
    }
      <div>${isVi ? "Số bản ghi:" : "Records:"} <strong>${doc.metadata.exportedRecords}/${doc.metadata.totalRecords}</strong></div>
    </div>
  </header>

  <section class="doc-title-block">
    <h1 class="doc-title">${escapeHtml(doc.title)}</h1>
    ${doc.subtitle ? `<p class="doc-subtitle">${escapeHtml(doc.subtitle)}</p>` : ""}
  </section>

  ${filterChipsHtml}
  ${noteHtml}
  ${truncatedHtml}

  <table>
    ${colGroupHtml}
    <thead>
      <tr>${headerCellsHtml}</tr>
    </thead>
    <tbody>
      ${bodyRowsHtml}
      ${summaryRowHtml}
    </tbody>
  </table>

  ${signatureHtml}
</body>
</html>`;
}

/**
 * Renders the printable A4 HTML inside a hidden iframe and invokes the browser print dialog
 * (Save as PDF / Print) without opening popups or polluting the active page DOM.
 */
export async function exportToPrintPdf<T>(
  doc: ExportDocument<T>
): Promise<void> {
  const html = buildPrintableHtml(doc);

  await new Promise<void>((resolve, reject) => {
    const iframe = document.createElement("iframe");
    iframe.setAttribute("aria-hidden", "true");
    iframe.style.position = "fixed";
    iframe.style.left = "-9999px";
    iframe.style.top = "0";
    iframe.style.width = "1px";
    iframe.style.height = "1px";
    iframe.style.border = "0";
    iframe.style.opacity = "0";
    iframe.style.pointerEvents = "none";

    let handled = false;

    const cleanup = () => {
      if (iframe.parentNode) {
        iframe.parentNode.removeChild(iframe);
      }
    };

    iframe.onload = () => {
      if (handled) return;
      handled = true;

      try {
        const win = iframe.contentWindow;
        if (!win) {
          cleanup();
          reject(new Error("Print window is unavailable"));
          return;
        }
        win.addEventListener(
          "afterprint",
          () => {
            window.setTimeout(cleanup, 200);
          },
          { once: true }
        );
        // Wait one frame so styles & layout settle before opening the print dialog
        win.requestAnimationFrame(() => {
          win.focus();
          win.print();
          window.setTimeout(cleanup, 60_000);
          resolve();
        });
      } catch (err) {
        cleanup();
        reject(err);
      }
    };

    // Use srcdoc before appending so Chrome/Edge does not fire an initial about:blank onload
    iframe.srcdoc = html;
    document.body.appendChild(iframe);
  });
}
