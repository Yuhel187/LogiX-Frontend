"use client";

import * as React from "react";
import Link from "next/link";
import {
  parseMarkdownBlocks,
  type MarkdownBlock,
  type MarkdownInlineToken,
  type MarkdownTableAlign,
} from "@/lib/markdown";
import { cn } from "@/lib/utils";

export interface MarkdownContentProps {
  content: string;
  variant?: "default" | "compact";
  className?: string;
}

function renderInlineTokens(
  tokens: MarkdownInlineToken[],
  keyPrefix: string,
): React.ReactNode[] {
  return tokens.map((token, idx) => {
    const key = `${keyPrefix}-${idx}`;
    switch (token.type) {
      case "text":
        return <React.Fragment key={key}>{token.value}</React.Fragment>;
      case "break":
        return <br key={key} />;
      case "bold":
        return (
          <strong key={key} className="font-semibold text-foreground">
            {renderInlineTokens(token.children, key)}
          </strong>
        );
      case "italic":
        return (
          <em key={key} className="italic">
            {renderInlineTokens(token.children, key)}
          </em>
        );
      case "strike":
        return (
          <del key={key} className="line-through opacity-80">
            {renderInlineTokens(token.children, key)}
          </del>
        );
      case "code":
        return (
          <code
            key={key}
            className="rounded bg-muted px-1.5 py-0.5 font-mono text-[0.85em] text-foreground border border-border/50"
          >
            {token.value}
          </code>
        );
      case "link":
        if (token.href.startsWith("/")) {
          return (
            <Link
              key={key}
              href={token.href}
              className="font-medium text-primary underline underline-offset-4 hover:text-primary/80"
            >
              {token.label}
            </Link>
          );
        }
        return (
          <a
            key={key}
            href={token.href}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-primary underline underline-offset-4 hover:text-primary/80"
          >
            {token.label}
          </a>
        );
    }
  });
}

function alignClass(align: MarkdownTableAlign | undefined): string {
  if (align === "center") return "text-center";
  if (align === "right") return "text-right";
  return "text-left";
}

function renderBlocks(
  blocks: MarkdownBlock[],
  variant: "default" | "compact",
  keyPrefix: string,
): React.ReactNode[] {
  const isCompact = variant === "compact";

  return blocks.map((block, idx) => {
    const key = `${keyPrefix}-${idx}`;
    switch (block.type) {
      case "heading": {
        const headingClasses: Record<number, string> = {
          1: isCompact ? "text-sm font-bold" : "text-lg font-bold tracking-tight",
          2: isCompact ? "text-xs font-bold" : "text-base font-semibold tracking-tight",
          3: isCompact ? "text-xs font-semibold" : "text-sm font-semibold",
          4: "text-sm font-semibold",
          5: "text-xs font-semibold uppercase tracking-wide text-muted-foreground",
          6: "text-xs font-medium uppercase tracking-wide text-muted-foreground",
        };
        const Tag = `h${block.level}` as const;
        return (
          <Tag
            key={key}
            className={cn(
              "text-foreground leading-snug pt-1 first:pt-0",
              headingClasses[block.level],
            )}
          >
            {renderInlineTokens(block.children, key)}
          </Tag>
        );
      }

      case "paragraph":
        return (
          <p key={key} className="leading-relaxed break-words">
            {renderInlineTokens(block.children, key)}
          </p>
        );

      case "list": {
        const ListTag = block.ordered ? "ol" : "ul";
        return (
          <ListTag
            key={key}
            start={block.ordered && block.start !== 1 ? block.start : undefined}
            className={cn(
              "space-y-1 pl-5 break-words",
              block.ordered ? "list-decimal" : "list-disc",
            )}
          >
            {block.items.map((itemTokens, itemIdx) => (
              <li key={`${key}-li-${itemIdx}`} className="leading-relaxed pl-0.5">
                {renderInlineTokens(itemTokens, `${key}-li-${itemIdx}`)}
              </li>
            ))}
          </ListTag>
        );
      }

      case "blockquote":
        return (
          <blockquote
            key={key}
            className="border-l-2 border-primary/40 pl-3.5 py-0.5 text-muted-foreground space-y-2 italic"
          >
            {renderBlocks(block.blocks, variant, `${key}-bq`)}
          </blockquote>
        );

      case "code":
        return (
          <div
            key={key}
            className="rounded-lg border border-border/60 bg-muted/60 overflow-hidden"
          >
            {block.language && (
              <div className="border-b border-border/50 bg-muted/80 px-3 py-1 text-[10px] font-mono uppercase tracking-wider text-muted-foreground">
                {block.language}
              </div>
            )}
            <pre className="p-3 overflow-x-auto text-xs font-mono leading-relaxed text-foreground">
              <code>{block.value}</code>
            </pre>
          </div>
        );

      case "table":
        return (
          <div
            key={key}
            className="overflow-x-auto rounded-lg border border-border/60 bg-background/60"
          >
            <table className="w-full border-collapse text-xs">
              <thead className="bg-muted/50 border-b border-border/60">
                <tr>
                  {block.headers.map((headerTokens, colIdx) => (
                    <th
                      key={`${key}-th-${colIdx}`}
                      className={cn(
                        "px-3 py-2 font-semibold text-foreground whitespace-nowrap",
                        alignClass(block.alignments[colIdx]),
                      )}
                    >
                      {renderInlineTokens(headerTokens, `${key}-th-${colIdx}`)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border/40">
                {block.rows.map((row, rowIdx) => (
                  <tr
                    key={`${key}-tr-${rowIdx}`}
                    className="hover:bg-muted/30 transition-colors"
                  >
                    {row.map((cellTokens, colIdx) => (
                      <td
                        key={`${key}-td-${rowIdx}-${colIdx}`}
                        className={cn(
                          "px-3 py-2 text-foreground/90 align-top",
                          alignClass(block.alignments[colIdx]),
                        )}
                      >
                        {renderInlineTokens(
                          cellTokens,
                          `${key}-td-${rowIdx}-${colIdx}`,
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );

      case "hr":
        return <hr key={key} className="border-border/60 my-2" />;
    }
  });
}

/**
 * Reusable safe Markdown renderer for notifications, AI summaries, broadcasts,
 * and detail panels. Uses pure React rendering with no HTML injection.
 */
export function MarkdownContent({
  content,
  variant = "default",
  className,
}: MarkdownContentProps) {
  const blocks = React.useMemo(() => parseMarkdownBlocks(content), [content]);

  if (blocks.length === 0) {
    return null;
  }

  return (
    <div
      className={cn(
        variant === "compact"
          ? "space-y-2 text-xs text-foreground/90"
          : "space-y-3 text-sm text-foreground/90",
        className,
      )}
    >
      {renderBlocks(blocks, variant, "md")}
    </div>
  );
}
