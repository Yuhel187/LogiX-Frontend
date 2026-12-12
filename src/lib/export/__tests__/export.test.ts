import { describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import {
  buildCsvContent,
  buildDefaultSignatureConfig,
  buildPrintableHtml,
  buildXlsxBuffer,
  escapeHtml,
  fetchAllPages,
  neutralizeFormulaInjection,
  sanitizeFileName,
  sanitizeSheetName,
  sumDecimalValues,
  type ExportDocument,
} from "../index";

interface SampleRow {
  code: string;
  name: string;
  weight: string;
}

function makeSampleDoc(
  overrides?: Partial<ExportDocument<SampleRow>>
): ExportDocument<SampleRow> {
  return {
    fileNameBase: "logix-orders-report",
    sheetName: "DonHang",
    title: "Báo cáo đơn hàng",
    subtitle: "Tổng hợp đơn hàng tháng 12",
    columns: [
      { key: "code", header: "Mã đơn", getValue: (r) => r.code },
      { key: "name", header: "Khách hàng", getValue: (r) => r.name },
      {
        key: "weight",
        header: "Khối lượng (kg)",
        type: "number",
        getValue: (r) => Number(r.weight),
        summary: (rows) => sumDecimalValues(rows.map((r) => r.weight)),
      },
    ],
    rows: [
      { code: "SO-001", name: 'Công ty "A", Hà Nội', weight: "10.1" },
      { code: "SO-002", name: "=CMD|' /C calc'!A0", weight: "20.2" },
    ],
    metadata: {
      organizationName: "LogiX Logistics",
      organizationCode: "LOGIX",
      preparedBy: "Nguyễn Văn A",
      exportedAt: new Date("2026-12-09T10:30:00Z"),
      locale: "vi",
      filters: [{ label: "Trạng thái", value: "Hoàn tất" }],
      note: "Báo cáo đối soát <script>alert(1)</script>",
      totalRecords: 2,
      exportedRecords: 2,
    },
    signature: buildDefaultSignatureConfig("vi", "Nguyễn Văn A", true),
    ...overrides,
  };
}

describe("export helpers", () => {
  it("neutralizes spreadsheet formula prefixes while keeping negative numbers", () => {
    expect(neutralizeFormulaInjection("=SUM(A1:A2)")).toBe("'=SUM(A1:A2)");
    expect(neutralizeFormulaInjection("+1+1")).toBe("'+1+1");
    expect(neutralizeFormulaInjection("@cmd")).toBe("'@cmd");
    expect(neutralizeFormulaInjection("-123.45")).toBe("-123.45");
    expect(neutralizeFormulaInjection("Normal text")).toBe("Normal text");
  });

  it("sanitizes filenames and Excel sheet names", () => {
    expect(sanitizeFileName('Orders: 2026/12*?"<>|')).toBe("Orders-2026-12");
    expect(sanitizeSheetName("Sheet:A/B?C*D[E]F".repeat(5)).length).toBeLessThanOrEqual(31);
  });

  it("sums decimal strings accurately without floating-point drift", () => {
    expect(sumDecimalValues(["0.1", "0.2", "1.005"])).toBe(1.305);
  });

  it("escapes HTML special characters", () => {
    expect(escapeHtml(`<img src="x" onerror='alert(1)'> &`)).toBe(
      "&lt;img src=&quot;x&quot; onerror=&#39;alert(1)&#39;&gt; &amp;"
    );
  });
});

describe("buildCsvContent", () => {
  it("prepends UTF-8 BOM, escapes quotes/commas, neutralizes formulas, and includes summary + signature", () => {
    const csv = buildCsvContent(makeSampleDoc(), { includeMetadataHeader: true });
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain('"Công ty ""A"", Hà Nội"');
    expect(csv).toContain("'=CMD|' /C calc'!A0");
    expect(csv).toContain("Tổng cộng,,30.3");
    expect(csv).toContain("Ngày ...... tháng ...... năm 20....");
    expect(csv).toContain("Người lập biểu,Người kiểm tra,Phê duyệt");
  });
});

describe("buildPrintableHtml", () => {
  it("escapes XSS payloads and renders table, summary row, and signature block", () => {
    const html = buildPrintableHtml(makeSampleDoc());
    expect(html).not.toContain("<script>alert(1)</script>");
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(html).toContain("Báo cáo đơn hàng");
    expect(html).toContain("Tổng cộng");
    expect(html).toContain("signature-section");
    expect(html).toContain("Ngày ...... tháng ...... năm 20....");
    expect(html).toContain("Người lập biểu");
    expect(html).toContain("Nguyễn Văn A");
  });

  it("omits signature section when disabled", () => {
    const html = buildPrintableHtml(
      makeSampleDoc({ signature: { enabled: false, slots: [] } })
    );
    expect(html).not.toContain('class="signature-section"');
  });

  it("uses fixed table layout, proportional colgroup, and compact portrait styles for A4 portrait", () => {
    const html = buildPrintableHtml(
      makeSampleDoc({ orientation: "portrait" })
    );
    expect(html).toContain("size: A4 portrait;");
    expect(html).toContain("table-layout: fixed;");
    expect(html).toContain("<colgroup>");
    expect(html).toContain("font-size: 8.2px;");
  });
});

describe("buildXlsxBuffer", () => {
  it("produces a valid Excel workbook with header, rows, totals, and signature block", async () => {
    const buffer = await buildXlsxBuffer(makeSampleDoc());
    expect(buffer.byteLength).toBeGreaterThan(1000);

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buffer);
    const sheet = wb.getWorksheet("DonHang");
    expect(sheet).toBeDefined();

    const texts: string[] = [];
    sheet?.eachRow((row) => {
      row.eachCell((cell) => {
        if (cell.value !== null && cell.value !== undefined) {
          texts.push(String(cell.value));
        }
      });
    });

    expect(texts).toContain("BÁO CÁO ĐƠN HÀNG");
    expect(texts).toContain("SO-001");
    expect(texts).toContain("'=CMD|' /C calc'!A0");
    expect(texts).toContain("Tổng cộng");
    expect(texts).toContain("30.3");
    expect(texts).toContain("Ngày ...... tháng ...... năm 20....");
    expect(texts).toContain("Người lập biểu");
    expect(texts).toContain("Phê duyệt");
  });
});

describe("fetchAllPages", () => {
  it("fetches multiple pages until total is reached", async () => {
    const pages = [
      { items: [1, 2], total: 5 },
      { items: [3, 4], total: 5 },
      { items: [5], total: 5 },
    ];
    const progressCalls: Array<[number, number]> = [];
    const res = await fetchAllPages<number>({
      pageSize: 2,
      maxRows: 10,
      fetchPage: async (page) => pages[page - 1] ?? { items: [], total: 5 },
      onProgress: (loaded, total) => progressCalls.push([loaded, total]),
    });

    expect(res.items).toEqual([1, 2, 3, 4, 5]);
    expect(res.total).toBe(5);
    expect(res.truncated).toBe(false);
    expect(progressCalls).toEqual([
      [2, 5],
      [4, 5],
      [5, 5],
    ]);
  });

  it("caps at maxRows and sets truncated = true", async () => {
    const res = await fetchAllPages<number>({
      pageSize: 2,
      maxRows: 3,
      fetchPage: async (page) => ({
        items: [page * 10 + 1, page * 10 + 2],
        total: 10,
      }),
    });

    expect(res.items).toEqual([11, 12, 21]);
    expect(res.total).toBe(10);
    expect(res.truncated).toBe(true);
  });

  it("aborts cleanly when signal is aborted", async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(
      fetchAllPages<number>({
        signal: controller.signal,
        fetchPage: async () => ({ items: [1], total: 1 }),
      })
    ).rejects.toMatchObject({ name: "AbortError" });
  });
});
