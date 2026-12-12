"use client";

import * as React from "react";
import {
  AlertCircle,
  Download,
  FileSpreadsheet,
  FileText,
  Loader2,
  Printer,
} from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { isApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import {
  DEFAULT_EXPORT_MAX_ROWS,
  buildDefaultSignatureConfig,
  exportToCsv,
  exportToPrintPdf,
  exportToXlsx,
  type ExportColumn,
  type ExportDocument,
  type ExportFilterEntry,
  type ExportFormat,
  type ExportOrientation,
  type ExportScope,
  type ExportSignatureSlot,
} from "@/lib/export";
import { useTranslation } from "@/lib/i18n";

export interface ExportFetchResult<T> {
  items: T[];
  total: number;
  truncated?: boolean;
}

export interface ExportReportDialogProps<T> {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Default report title (user can customize before exporting). */
  defaultTitle: string;
  /** Optional subtitle shown under title. */
  subtitle?: string;
  /** Base filename without extension or timestamp. */
  fileNameBase: string;
  /** Excel worksheet name (auto-sanitized to <= 31 chars). */
  sheetName: string;
  /** All available columns the user can choose from. */
  columns: ExportColumn<T>[];
  /** Items currently displayed on the active page. */
  currentPageItems: T[];
  /** Total matching records reported by the server. */
  totalRecords: number;
  /** Active filter badges shown in the dialog & exported header. */
  activeFilters?: ExportFilterEntry[];
  /** Default page orientation for PDF/Excel print setup. */
  defaultOrientation?: ExportOrientation;
  /** Optional custom signature slots (defaults to Prepared / Reviewed / Approved). */
  signatureSlots?: ExportSignatureSlot[];
  /** Maximum rows fetched for "filtered" scope. */
  maxRows?: number;
  /**
   * Fetches all rows matching the active filters (up to maxRows).
   * Called only when user selects scope = "filtered".
   */
  fetchAllFiltered: (
    signal: AbortSignal,
    onProgress: (loaded: number, total: number) => void
  ) => Promise<ExportFetchResult<T>>;
  /**
   * Optional enrichment hook run on the final row set (both current_page and filtered)
   * before building the document (e.g., resolving warehouse/product labels).
   */
  prepareRows?: (rows: T[], signal: AbortSignal) => Promise<T[]>;
}

export function ExportReportDialog<T>({
  open,
  onOpenChange,
  defaultTitle,
  subtitle,
  fileNameBase,
  sheetName,
  columns,
  currentPageItems,
  totalRecords,
  activeFilters = [],
  defaultOrientation = "landscape",
  signatureSlots,
  maxRows = DEFAULT_EXPORT_MAX_ROWS,
  fetchAllFiltered,
  prepareRows,
}: ExportReportDialogProps<T>) {
  const { t, locale } = useTranslation();
  const { activeTenant, user } = useAuth();
  const resolvedLocale: "vi" | "en" = locale === "en" ? "en" : "vi";

  const defaultSelectedKeys = React.useMemo(
    () =>
      columns
        .filter((col) => col.defaultSelected !== false)
        .map((col) => col.key),
    [columns]
  );

  const [format, setFormat] = React.useState<ExportFormat>("xlsx");
  const [scope, setScope] = React.useState<ExportScope>("filtered");
  const [selectedKeys, setSelectedKeys] = React.useState<string[]>(
    defaultSelectedKeys
  );
  const [reportTitle, setReportTitle] = React.useState<string>(defaultTitle);
  const [note, setNote] = React.useState<string>("");
  const [includeSignature, setIncludeSignature] = React.useState<boolean>(true);
  const [orientation, setOrientation] =
    React.useState<ExportOrientation>(defaultOrientation);
  const [isExporting, setIsExporting] = React.useState(false);
  const [progress, setProgress] = React.useState<{
    loaded: number;
    total: number;
  } | null>(null);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  const abortRef = React.useRef<AbortController | null>(null);

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && isExporting) {
      abortRef.current?.abort();
      abortRef.current = null;
      setIsExporting(false);
      setProgress(null);
    }
    if (nextOpen) {
      setErrorMessage(null);
      setReportTitle(defaultTitle);
      setSelectedKeys(defaultSelectedKeys);
      setOrientation(defaultOrientation);
    }
    onOpenChange(nextOpen);
  };

  const handleFormatChange = (nextFormat: ExportFormat) => {
    setFormat(nextFormat);
    setIncludeSignature(nextFormat !== "csv");
  };

  const toggleColumn = (key: string) => {
    setSelectedKeys((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]
    );
  };

  const selectAllColumns = () => {
    setSelectedKeys(columns.map((c) => c.key));
  };

  const resetDefaultColumns = () => {
    setSelectedKeys(defaultSelectedKeys);
  };

  const activeColumns = React.useMemo(
    () => columns.filter((col) => selectedKeys.includes(col.key)),
    [columns, selectedKeys]
  );

  const handleExport = async () => {
    if (activeColumns.length === 0 || isExporting) return;

    const controller = new AbortController();
    abortRef.current = controller;
    setIsExporting(true);
    setErrorMessage(null);
    setProgress(null);

    try {
      let rows: T[];
      let total = totalRecords;
      let truncated = false;

      if (scope === "current_page") {
        rows = currentPageItems;
        total = Math.max(totalRecords, currentPageItems.length);
      } else {
        const fetched = await fetchAllFiltered(
          controller.signal,
          (loaded, expected) => {
            setProgress({ loaded, total: expected });
          }
        );
        rows = fetched.items;
        total = fetched.total;
        truncated = Boolean(fetched.truncated);
      }

      if (controller.signal.aborted) return;

      if (prepareRows && rows.length > 0) {
        rows = await prepareRows(rows, controller.signal);
      }

      if (controller.signal.aborted) return;

      if (rows.length === 0) {
        setErrorMessage(t("reports.export.errors.noData"));
        return;
      }

      const defaultSig = buildDefaultSignatureConfig(
        resolvedLocale,
        user?.displayName || user?.email,
        includeSignature
      );

      const doc: ExportDocument<T> = {
        fileNameBase,
        sheetName,
        title: reportTitle.trim() || defaultTitle,
        subtitle,
        columns: activeColumns,
        rows,
        orientation,
        metadata: {
          organizationName: activeTenant?.name,
          organizationCode: activeTenant?.code,
          preparedBy: user?.displayName || user?.email,
          exportedAt: new Date(),
          locale: resolvedLocale,
          filters: activeFilters,
          note: note.trim() || undefined,
          totalRecords: total,
          exportedRecords: rows.length,
          truncated,
          maxRows,
        },
        signature: includeSignature
          ? {
              ...defaultSig,
              enabled: true,
              slots: signatureSlots ?? defaultSig.slots,
            }
          : { enabled: false, slots: [] },
      };

      if (format === "xlsx") {
        const fileName = await exportToXlsx(doc);
        toast.success(
          t("reports.export.toast.downloaded", { fileName, count: rows.length })
        );
      } else if (format === "csv") {
        const fileName = exportToCsv(doc, {
          includeMetadataHeader: includeSignature,
        });
        toast.success(
          t("reports.export.toast.downloaded", { fileName, count: rows.length })
        );
      } else {
        await exportToPrintPdf(doc);
        toast.success(
          t("reports.export.toast.printReady", { count: rows.length })
        );
      }

      if (truncated) {
        toast.warning(
          t("reports.export.toast.truncated", {
            exported: rows.length,
            total,
          })
        );
      }

      onOpenChange(false);
    } catch (err: unknown) {
      if (
        (err instanceof DOMException && err.name === "AbortError") ||
        controller.signal.aborted
      ) {
        return;
      }
      if (isApiError(err) && err.status === 403) {
        setErrorMessage(t("reports.export.errors.forbidden"));
      } else {
        setErrorMessage(
          err instanceof Error && err.message
            ? err.message
            : t("reports.export.errors.failed")
        );
      }
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      setIsExporting(false);
      setProgress(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="flex max-h-[90vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl">
        <DialogHeader className="shrink-0 border-b px-6 pt-5 pb-4">
          <DialogTitle className="flex items-center gap-2">
            <Download className="size-4.5 text-primary" aria-hidden="true" />
            <span>{t("reports.export.dialogTitle")}</span>
          </DialogTitle>
          <DialogDescription>
            {t("reports.export.dialogDescription")}
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-4">
          {errorMessage ? (
            <Alert variant="destructive">
              <AlertCircle className="size-4" aria-hidden="true" />
              <AlertDescription>{errorMessage}</AlertDescription>
            </Alert>
          ) : null}

          {/* 1. Format selection */}
          <div className="space-y-2.5">
            <Label className="text-sm font-medium">
              {t("reports.export.format.label")}
            </Label>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              {(
                [
                  {
                    value: "xlsx" as const,
                    icon: FileSpreadsheet,
                    title: t("reports.export.format.xlsxTitle"),
                    desc: t("reports.export.format.xlsxDesc"),
                  },
                  {
                    value: "pdf" as const,
                    icon: Printer,
                    title: t("reports.export.format.pdfTitle"),
                    desc: t("reports.export.format.pdfDesc"),
                  },
                  {
                    value: "csv" as const,
                    icon: FileText,
                    title: t("reports.export.format.csvTitle"),
                    desc: t("reports.export.format.csvDesc"),
                  },
                ] as const
              ).map((option) => {
                const Icon = option.icon;
                const active = format === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    disabled={isExporting}
                    onClick={() => handleFormatChange(option.value)}
                    className={`flex flex-col items-start gap-1 rounded-lg border p-3 text-left transition-colors ${
                      active
                        ? "border-primary bg-primary/5 ring-1 ring-primary/30"
                        : "border-border hover:bg-muted/50"
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <Icon
                        className={`size-4 ${
                          active ? "text-primary" : "text-muted-foreground"
                        }`}
                        aria-hidden="true"
                      />
                      <span className="text-sm font-medium">{option.title}</span>
                    </div>
                    <span className="text-xs text-muted-foreground">
                      {option.desc}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Data scope */}
          <div className="space-y-2.5">
            <Label className="text-sm font-medium">
              {t("reports.export.scope.label")}
            </Label>
            <RadioGroup
              value={scope}
              onValueChange={(val) => setScope(val as ExportScope)}
              disabled={isExporting}
              className="grid grid-cols-1 gap-2 sm:grid-cols-2"
            >
              <label
                htmlFor="export-scope-filtered"
                className="flex cursor-pointer items-start gap-2.5 rounded-lg border p-3 hover:bg-muted/40"
              >
                <RadioGroupItem
                  id="export-scope-filtered"
                  value="filtered"
                  className="mt-0.5"
                />
                <div className="space-y-0.5">
                  <div className="text-sm font-medium">
                    {t("reports.export.scope.filtered")}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {t("reports.export.scope.filteredHint", {
                      total: totalRecords,
                      max: maxRows,
                    })}
                  </div>
                </div>
              </label>

              <label
                htmlFor="export-scope-page"
                className="flex cursor-pointer items-start gap-2.5 rounded-lg border p-3 hover:bg-muted/40"
              >
                <RadioGroupItem
                  id="export-scope-page"
                  value="current_page"
                  className="mt-0.5"
                />
                <div className="space-y-0.5">
                  <div className="text-sm font-medium">
                    {t("reports.export.scope.currentPage")}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {t("reports.export.scope.currentPageHint", {
                      count: currentPageItems.length,
                    })}
                  </div>
                </div>
              </label>
            </RadioGroup>

            {activeFilters.length > 0 ? (
              <div className="flex flex-wrap items-center gap-1.5 rounded-md bg-muted/50 px-3 py-2 text-xs">
                <span className="font-medium text-muted-foreground">
                  {t("reports.export.activeFilters")}:
                </span>
                {activeFilters.map((f) => (
                  <Badge
                    key={`${f.label}-${f.value}`}
                    variant="secondary"
                    className="font-normal"
                  >
                    {f.label}: {f.value}
                  </Badge>
                ))}
              </div>
            ) : null}
          </div>

          <Separator />

          {/* 3. Columns picker */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Label className="text-sm font-medium">
                  {t("reports.export.columns.label")}
                </Label>
                <Badge variant="outline" className="text-xs">
                  {activeColumns.length}/{columns.length}
                </Badge>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-xs"
                  disabled={isExporting}
                  onClick={selectAllColumns}
                >
                  {t("reports.export.columns.selectAll")}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-xs"
                  disabled={isExporting}
                  onClick={resetDefaultColumns}
                >
                  {t("reports.export.columns.reset")}
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2 rounded-lg border p-3 sm:grid-cols-2">
              {columns.map((col) => {
                const checked = selectedKeys.includes(col.key);
                const checkboxId = `export-col-${col.key}`;
                return (
                  <label
                    key={col.key}
                    htmlFor={checkboxId}
                    className="flex cursor-pointer items-center gap-2 text-sm"
                  >
                    <Checkbox
                      id={checkboxId}
                      checked={checked}
                      disabled={isExporting}
                      onCheckedChange={() => toggleColumn(col.key)}
                    />
                    <span className="truncate">{col.header}</span>
                  </label>
                );
              })}
            </div>
            {activeColumns.length === 0 ? (
              <p className="text-xs text-destructive">
                {t("reports.export.columns.atLeastOne")}
              </p>
            ) : null}
          </div>

          <Separator />

          {/* 4. Report metadata & signature options */}
          <div className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="export-report-title">
                  {t("reports.export.options.titleLabel")}
                </Label>
                <Input
                  id="export-report-title"
                  value={reportTitle}
                  disabled={isExporting}
                  maxLength={140}
                  onChange={(e) => setReportTitle(e.target.value)}
                  placeholder={defaultTitle}
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="export-report-note">
                  {t("reports.export.options.noteLabel")}
                </Label>
                <Textarea
                  id="export-report-note"
                  rows={2}
                  value={note}
                  disabled={isExporting}
                  maxLength={400}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder={t("reports.export.options.notePlaceholder")}
                />
              </div>
            </div>

            <div className="flex flex-col gap-3 rounded-lg border p-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-0.5">
                <Label
                  htmlFor="export-include-signature"
                  className="text-sm font-medium"
                >
                  {t("reports.export.options.signatureLabel")}
                </Label>
                <p className="text-xs text-muted-foreground">
                  {t("reports.export.options.signatureDesc")}
                </p>
              </div>
              <Switch
                id="export-include-signature"
                checked={includeSignature}
                disabled={isExporting}
                onCheckedChange={setIncludeSignature}
              />
            </div>

            {format !== "csv" ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3">
                <div className="space-y-0.5">
                  <Label className="text-sm font-medium">
                    {t("reports.export.options.orientationLabel")}
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    {t("reports.export.options.orientationDesc")}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant={orientation === "landscape" ? "default" : "outline"}
                    disabled={isExporting}
                    onClick={() => setOrientation("landscape")}
                  >
                    {t("reports.export.options.landscape")}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={orientation === "portrait" ? "default" : "outline"}
                    disabled={isExporting}
                    onClick={() => setOrientation("portrait")}
                  >
                    {t("reports.export.options.portrait")}
                  </Button>
                </div>
              </div>
            ) : null}
          </div>
        </div>

        <DialogFooter className="shrink-0 gap-2 border-t px-6 py-4 sm:gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => handleOpenChange(false)}
          >
            {isExporting
              ? t("reports.export.actions.cancelExport")
              : t("reports.export.actions.close")}
          </Button>
          <Button
            type="button"
            disabled={isExporting || activeColumns.length === 0}
            onClick={handleExport}
          >
            {isExporting ? (
              <>
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                <span>
                  {progress
                    ? t("reports.export.actions.fetchingProgress", {
                        loaded: progress.loaded,
                        total: progress.total,
                      })
                    : t("reports.export.actions.exporting")}
                </span>
              </>
            ) : (
              <>
                {format === "pdf" ? (
                  <Printer className="size-4" aria-hidden="true" />
                ) : (
                  <Download className="size-4" aria-hidden="true" />
                )}
                <span>
                  {format === "pdf"
                    ? t("reports.export.actions.printPdf")
                    : t("reports.export.actions.download")}
                </span>
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
