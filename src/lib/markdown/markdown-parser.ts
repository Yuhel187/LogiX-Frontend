/**
 * Zero-dependency, XSS-safe Markdown parser & plain-text stripper.
 *
 * Produces typed AST blocks and inline tokens meant to be rendered strictly as
 * React elements (never HTML strings / dangerouslySetInnerHTML).
 */

export type MarkdownTableAlign = "left" | "center" | "right";

export type MarkdownInlineToken =
  | { type: "text"; value: string }
  | { type: "bold"; children: MarkdownInlineToken[] }
  | { type: "italic"; children: MarkdownInlineToken[] }
  | { type: "strike"; children: MarkdownInlineToken[] }
  | { type: "code"; value: string }
  | { type: "link"; label: string; href: string }
  | { type: "break" };

export type MarkdownBlock =
  | { type: "heading"; level: 1 | 2 | 3 | 4 | 5 | 6; children: MarkdownInlineToken[] }
  | { type: "paragraph"; children: MarkdownInlineToken[] }
  | { type: "list"; ordered: boolean; start: number; items: MarkdownInlineToken[][] }
  | { type: "blockquote"; blocks: MarkdownBlock[] }
  | { type: "code"; language: string | null; value: string }
  | {
      type: "table";
      headers: MarkdownInlineToken[][];
      alignments: MarkdownTableAlign[];
      rows: MarkdownInlineToken[][][];
    }
  | { type: "hr" };

const HEADING_RE = /^(#{1,6})\s+(.+?)\s*#*\s*$/;
const HR_RE = /^(?:\*{3,}|-{3,}|_{3,})\s*$/;
const UNORDERED_LIST_RE = /^\s{0,3}[-*+]\s+(.*)$/;
const ORDERED_LIST_RE = /^\s{0,3}(\d+)\.\s+(.*)$/;
const FENCE_RE = /^\s*```([\w-]*)\s*$/;
const TABLE_SEPARATOR_RE = /^\s*\|?\s*:?-{2,}:?\s*(?:\|\s*:?-{2,}:?\s*)*\|?\s*$/;
const TABLE_SEPARATOR_MULTILINE_RE = /^\s*\|?\s*:?-{2,}:?\s*(?:\|\s*:?-{2,}:?\s*)*\|?\s*$/gm;

/**
 * Only allow relative internal paths ("/...") or safe http(s) / mailto URLs.
 */
export function getSafeMarkdownHref(rawHref: string): string | null {
  const trimmed = rawHref.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith("/")) {
    if (trimmed.startsWith("//") || trimmed.startsWith("/\\")) {
      return null;
    }
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    if (
      parsed.protocol === "http:" ||
      parsed.protocol === "https:" ||
      parsed.protocol === "mailto:"
    ) {
      return trimmed;
    }
    return null;
  } catch {
    return null;
  }
}

function pushText(tokens: MarkdownInlineToken[], value: string): void {
  if (!value) return;
  const last = tokens[tokens.length - 1];
  if (last && last.type === "text") {
    last.value += value;
  } else {
    tokens.push({ type: "text", value });
  }
}

function isWordChar(ch: string | undefined): boolean {
  return Boolean(ch && /[A-Za-z0-9]/.test(ch));
}

function findClosingDelimiter(
  text: string,
  from: number,
  delimiter: string,
  requireBoundary = false,
): number {
  let idx = from;
  while (idx <= text.length - delimiter.length) {
    if (text.startsWith(delimiter, idx) && text[idx - 1] !== "\\") {
      if (!requireBoundary || !isWordChar(text[idx + delimiter.length])) {
        return idx;
      }
    }
    idx += 1;
  }
  return -1;
}

/**
 * Parse inline Markdown formatting into tokens.
 * Handles inline code, links, bold, strikethrough, italic (preserving snake_case),
 * backslash escapes, and newlines.
 */
export function parseInlineMarkdown(input: string): MarkdownInlineToken[] {
  const normalized = input.replace(/\r\n?/g, "\n");
  const tokens: MarkdownInlineToken[] = [];
  let i = 0;

  while (i < normalized.length) {
    const ch = normalized[i];

    // Escaped character
    if (ch === "\\" && i + 1 < normalized.length) {
      pushText(tokens, normalized[i + 1]);
      i += 2;
      continue;
    }

    // Newline inside a paragraph / blockquote
    if (ch === "\n") {
      tokens.push({ type: "break" });
      i += 1;
      continue;
    }

    // Inline code `...`
    if (ch === "`") {
      const end = normalized.indexOf("`", i + 1);
      if (end > i + 1) {
        tokens.push({ type: "code", value: normalized.slice(i + 1, end) });
        i = end + 1;
        continue;
      }
    }

    // Markdown link [label](href) with balanced parentheses support
    if (ch === "[") {
      const closeBracket = normalized.indexOf("]", i + 1);
      if (closeBracket > i && normalized[closeBracket + 1] === "(") {
        let depth = 1;
        let scan = closeBracket + 2;
        while (scan < normalized.length && depth > 0) {
          if (normalized[scan] === "\\") {
            scan += 2;
            continue;
          }
          if (normalized[scan] === "(") depth += 1;
          else if (normalized[scan] === ")") depth -= 1;
          if (depth === 0) break;
          scan += 1;
        }
        if (depth === 0 && scan > closeBracket + 1) {
          const label = normalized.slice(i + 1, closeBracket);
          const rawHref = normalized.slice(closeBracket + 2, scan);
          const safeHref = getSafeMarkdownHref(rawHref);
          if (safeHref) {
            tokens.push({ type: "link", label: label || safeHref, href: safeHref });
          } else {
            pushText(tokens, label);
          }
          i = scan + 1;
          continue;
        }
      }
    }

    // Bold **...** or __...__
    if (normalized.startsWith("**", i) || normalized.startsWith("__", i)) {
      const delim = normalized.slice(i, i + 2);
      const requireBoundary = delim === "__";
      if (!requireBoundary || !isWordChar(normalized[i - 1])) {
        const end = findClosingDelimiter(normalized, i + 2, delim, requireBoundary);
        if (end > i + 2) {
          tokens.push({
            type: "bold",
            children: parseInlineMarkdown(normalized.slice(i + 2, end)),
          });
          i = end + 2;
          continue;
        }
      }
    }

    // Strikethrough ~~...~~
    if (normalized.startsWith("~~", i)) {
      const end = findClosingDelimiter(normalized, i + 2, "~~");
      if (end > i + 2) {
        tokens.push({
          type: "strike",
          children: parseInlineMarkdown(normalized.slice(i + 2, end)),
        });
        i = end + 2;
        continue;
      }
    }

    // Italic *...* or _..._ (avoid splitting snake_case words like AGENT_SCHEDULE_COMPLETED)
    if (ch === "*" || ch === "_") {
      const isUnderscore = ch === "_";
      const validOpen =
        !isUnderscore || (!isWordChar(normalized[i - 1]) && normalized[i + 1] !== "_");
      if (validOpen && normalized[i + 1] && normalized[i + 1] !== " ") {
        const end = findClosingDelimiter(normalized, i + 1, ch, isUnderscore);
        if (end > i + 1 && normalized[end - 1] !== " ") {
          tokens.push({
            type: "italic",
            children: parseInlineMarkdown(normalized.slice(i + 1, end)),
          });
          i = end + 1;
          continue;
        }
      }
    }

    pushText(tokens, ch);
    i += 1;
  }

  return tokens;
}

function splitTableRow(line: string): string[] {
  let trimmed = line.trim();
  if (trimmed.startsWith("|")) trimmed = trimmed.slice(1);
  if (trimmed.endsWith("|")) trimmed = trimmed.slice(0, -1);

  const cells: string[] = [];
  let current = "";
  for (let idx = 0; idx < trimmed.length; idx += 1) {
    if (trimmed[idx] === "\\" && trimmed[idx + 1] === "|") {
      current += "|";
      idx += 1;
      continue;
    }
    if (trimmed[idx] === "|") {
      cells.push(current.trim());
      current = "";
      continue;
    }
    current += trimmed[idx];
  }
  cells.push(current.trim());
  return cells;
}

function parseTableAlignments(separatorLine: string, colCount: number): MarkdownTableAlign[] {
  const cells = splitTableRow(separatorLine);
  const alignments: MarkdownTableAlign[] = [];
  for (let i = 0; i < colCount; i += 1) {
    const cell = (cells[i] ?? "").trim();
    const startsColon = cell.startsWith(":");
    const endsColon = cell.endsWith(":");
    if (startsColon && endsColon) {
      alignments.push("center");
    } else if (endsColon) {
      alignments.push("right");
    } else {
      alignments.push("left");
    }
  }
  return alignments;
}

function isTableStart(lines: string[], idx: number): boolean {
  if (idx + 1 >= lines.length) return false;
  const headerLine = lines[idx];
  const sepLine = lines[idx + 1];
  if (!headerLine.includes("|")) return false;
  if (!TABLE_SEPARATOR_RE.test(sepLine)) return false;
  return splitTableRow(headerLine).length > 0;
}

function isBlockBoundary(lines: string[], idx: number): boolean {
  const line = lines[idx];
  if (!line.trim()) return true;
  if (FENCE_RE.test(line)) return true;
  if (HEADING_RE.test(line)) return true;
  if (HR_RE.test(line.trim())) return true;
  if (line.trimStart().startsWith(">")) return true;
  if (UNORDERED_LIST_RE.test(line)) return true;
  if (ORDERED_LIST_RE.test(line)) return true;
  if (isTableStart(lines, idx)) return true;
  return false;
}

/**
 * Parse Markdown string into block AST nodes.
 */
export function parseMarkdownBlocks(input: string): MarkdownBlock[] {
  const trimmed = input.replace(/\r\n?/g, "\n");
  if (!trimmed.trim()) return [];

  const lines = trimmed.split("\n");
  const blocks: MarkdownBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Blank lines
    if (!line.trim()) {
      i += 1;
      continue;
    }

    // Fenced code block ```lang
    const fenceMatch = FENCE_RE.exec(line);
    if (fenceMatch) {
      const lang = fenceMatch[1]?.trim() || null;
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !/^\s*```\s*$/.test(lines[i])) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length && /^\s*```\s*$/.test(lines[i])) {
        i += 1;
      }
      blocks.push({ type: "code", language: lang, value: codeLines.join("\n") });
      continue;
    }

    // Heading #..######
    const headingMatch = HEADING_RE.exec(line);
    if (headingMatch) {
      const level = headingMatch[1].length as 1 | 2 | 3 | 4 | 5 | 6;
      blocks.push({
        type: "heading",
        level,
        children: parseInlineMarkdown(headingMatch[2]),
      });
      i += 1;
      continue;
    }

    // Horizontal rule
    if (HR_RE.test(line.trim())) {
      blocks.push({ type: "hr" });
      i += 1;
      continue;
    }

    // GFM Table
    if (isTableStart(lines, i)) {
      const headerCells = splitTableRow(lines[i]);
      const alignments = parseTableAlignments(lines[i + 1], headerCells.length);
      const headers = headerCells.map((cell) => parseInlineMarkdown(cell));
      const rows: MarkdownInlineToken[][][] = [];
      i += 2;
      while (i < lines.length && lines[i].trim() && lines[i].includes("|")) {
        const rawCells = splitTableRow(lines[i]);
        const normalizedRow = Array.from({ length: headerCells.length }, (_, col) =>
          parseInlineMarkdown(rawCells[col] ?? ""),
        );
        rows.push(normalizedRow);
        i += 1;
      }
      blocks.push({ type: "table", headers, alignments, rows });
      continue;
    }

    // Blockquote
    if (line.trimStart().startsWith(">")) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trimStart().startsWith(">")) {
        quoteLines.push(lines[i].replace(/^\s*>\s?/, ""));
        i += 1;
      }
      blocks.push({
        type: "blockquote",
        blocks: parseMarkdownBlocks(quoteLines.join("\n")),
      });
      continue;
    }

    // Unordered list
    if (UNORDERED_LIST_RE.test(line)) {
      const items: MarkdownInlineToken[][] = [];
      while (i < lines.length) {
        const match = UNORDERED_LIST_RE.exec(lines[i]);
        if (!match) break;
        items.push(parseInlineMarkdown(match[1].trim()));
        i += 1;
      }
      blocks.push({ type: "list", ordered: false, start: 1, items });
      continue;
    }

    // Ordered list
    const orderedMatch = ORDERED_LIST_RE.exec(line);
    if (orderedMatch) {
      const start = Number.parseInt(orderedMatch[1], 10) || 1;
      const items: MarkdownInlineToken[][] = [];
      while (i < lines.length) {
        const match = ORDERED_LIST_RE.exec(lines[i]);
        if (!match) break;
        items.push(parseInlineMarkdown(match[2].trim()));
        i += 1;
      }
      blocks.push({ type: "list", ordered: true, start, items });
      continue;
    }

    // Paragraph (join contiguous plain lines until next block boundary)
    const paraLines: string[] = [];
    while (i < lines.length && !isBlockBoundary(lines, i)) {
      paraLines.push(lines[i].replace(/  $/, ""));
      i += 1;
    }
    blocks.push({
      type: "paragraph",
      children: parseInlineMarkdown(paraLines.join("\n")),
    });
  }

  return blocks;
}

/**
 * Strip Markdown syntax down to clean, compact plain text for dropdowns,
 * toasts, and single/two-line list snippets.
 */
export function stripMarkdown(input: string): string {
  if (!input) return "";

  return input
    .replace(/\r\n?/g, "\n")
    // Fenced code markers
    .replace(/```[\w-]*\n?/g, "")
    .replace(/```/g, "")
    // Headings & blockquotes
    .replace(/^\s{0,3}#{1,6}\s+/gm, "")
    .replace(/^\s*>\s?/gm, "")
    // Horizontal rules & table separator lines
    .replace(/^\s*(?:\*{3,}|-{3,}|_{3,})\s*$/gm, "")
    .replace(TABLE_SEPARATOR_MULTILINE_RE, "")
    // List markers
    .replace(/^\s{0,3}(?:[-*+]|\d+\.)\s+/gm, "• ")
    // Links & images -> readable label
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    // Inline code, bold, strike, italic (avoid touching snake_case)
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/__([^_]+)__/g, "$1")
    .replace(/~~([^~]+)~~/g, "$1")
    .replace(/(?<![A-Za-z0-9])_([^_]+)_(?![A-Za-z0-9])/g, "$1")
    .replace(/\*([^*\n]+)\*/g, "$1")
    // Table pipes
    .replace(/\|/g, " ")
    // Collapse newlines and repeated spaces
    .replace(/\s*\n+\s*/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim();
}
