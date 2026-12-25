import fs from "node:fs";
import path from "node:path";
import { EventType, type BaseEvent } from "@ag-ui/client";
import {
  AgentRunner,
  type AgentRunnerConnectRequest,
  type AgentRunnerIsRunningRequest,
  type AgentRunnerRunRequest,
  type AgentRunnerStopRequest,
} from "@copilotkit/runtime/v2";
import { SqliteAgentRunner } from "@copilotkit/sqlite-runner";

const defaultDbPath = path.join(process.cwd(), ".data", "threads.db");
const sqliteDbPath = process.env.COPILOTKIT_SQLITE_PATH || defaultDbPath;

const dbDir = path.dirname(sqliteDbPath);
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

// Global singleton prevents reopening the SQLite handle across Next.js dev HMR reloads.
const globalForSqlite = globalThis as unknown as {
  sqliteRunner?: SqliteAgentRunner;
};

export const sqliteRunner =
  globalForSqlite.sqliteRunner ??
  new SqliteAgentRunner({ dbPath: sqliteDbPath });

if (process.env.NODE_ENV !== "production") {
  globalForSqlite.sqliteRunner = sqliteRunner;
}

export interface BackendThreadMessage {
  id: string;
  role: string;
  content: string;
  sequence: number;
  modelMessageId?: string | null;
  createdAt?: string;
}

export interface PendingInterruptStatus {
  threadId: string;
  hasPendingInterrupt: boolean;
  approvalId?: string | null;
  interruptId?: string | null;
}

interface SqliteRunnerWithInternals {
  db?: {
    prepare: (sql: string) => { run: (...args: unknown[]) => unknown };
  };
  getHistoricRuns?: (threadId: string) => Array<{
    events: BaseEvent[];
    input?: { messages?: Array<{ id: string }> };
  }>;
}

export function deleteThreadFromSqlite(threadId: string): void {
  try {
    const db = (sqliteRunner as unknown as SqliteRunnerWithInternals).db;
    if (db) {
      db.prepare("DELETE FROM agent_runs WHERE thread_id = ?").run(threadId);
      db.prepare("DELETE FROM run_state WHERE thread_id = ?").run(threadId);
    }
  } catch (err) {
    console.error("[sqliteRunner] Failed to delete thread from sqlite:", err);
  }
}

function isInterruptOutcome(outcome: unknown): boolean {
  if (outcome === "interrupt") return true;
  if (typeof outcome === "object" && outcome !== null) {
    const obj = outcome as { type?: unknown; interrupts?: unknown };
    return obj.type === "interrupt" || Array.isArray(obj.interrupts);
  }
  return false;
}

export function isInterruptEvent(event: BaseEvent): boolean {
  if (event.type === EventType.CUSTOM) {
    return (event as BaseEvent & { name?: unknown }).name === "on_interrupt";
  }
  if (event.type === EventType.RUN_FINISHED) {
    const rf = event as BaseEvent & { outcome?: unknown; interrupts?: unknown };
    return isInterruptOutcome(rf.outcome) || Array.isArray(rf.interrupts);
  }
  return false;
}

function parseTimestampMs(raw: unknown): number | null {
  if (typeof raw !== "string" || !raw.trim()) return null;
  const parsed = Date.parse(raw);
  return Number.isFinite(parsed) ? parsed : null;
}

export function isTerminalInterruptExpired(
  events: readonly BaseEvent[],
  nowMs: number = Date.now(),
): boolean {
  const expirations: number[] = [];

  for (const event of events) {
    if (event.type === EventType.RUN_FINISHED) {
      const rf = event as BaseEvent & {
        outcome?: { interrupts?: Array<{ expiresAt?: unknown; expires_at?: unknown }> } | string;
        interrupts?: Array<{ expiresAt?: unknown; expires_at?: unknown }>;
      };
      const outcomeInterrupts =
        typeof rf.outcome === "object" &&
        rf.outcome !== null &&
        Array.isArray(rf.outcome.interrupts)
          ? rf.outcome.interrupts
          : [];
      const topInterrupts = Array.isArray(rf.interrupts) ? rf.interrupts : [];
      for (const item of [...outcomeInterrupts, ...topInterrupts]) {
        const ts =
          parseTimestampMs(item?.expiresAt) ?? parseTimestampMs(item?.expires_at);
        if (ts !== null) expirations.push(ts);
      }
    } else if (
      event.type === EventType.CUSTOM &&
      (event as BaseEvent & { name?: unknown }).name === "on_interrupt"
    ) {
      const rawVal = (event as BaseEvent & { value?: unknown }).value;
      let parsedVal: Record<string, unknown> | null = null;
      if (typeof rawVal === "string") {
        try {
          const decoded: unknown = JSON.parse(rawVal);
          if (typeof decoded === "object" && decoded !== null) {
            parsedVal = decoded as Record<string, unknown>;
          }
        } catch {
          // Ignore malformed JSON values
        }
      } else if (typeof rawVal === "object" && rawVal !== null) {
        parsedVal = rawVal as Record<string, unknown>;
      }
      if (parsedVal) {
        const ts =
          parseTimestampMs(parsedVal.expires_at) ??
          parseTimestampMs(parsedVal.expiresAt);
        if (ts !== null) expirations.push(ts);
      }
    }
  }

  return expirations.length > 0 && expirations.every((ts) => ts <= nowMs);
}

/**
 * Removes stale interrupt events from historic runs.
 * Interrupts from any non-terminal run or from a run that ended in RUN_ERROR
 * are always stripped; the terminal run keeps its interrupt only when
 * `allowTerminalInterrupt` is true.
 */
export function sanitizeHistoricEvents(
  events: readonly BaseEvent[],
  allowTerminalInterrupt: boolean
): BaseEvent[] {
  if (events.length === 0) return [];

  let lastRunStartIdx = 0;
  for (let i = 0; i < events.length; i += 1) {
    if (events[i]?.type === EventType.RUN_STARTED) {
      lastRunStartIdx = i;
    }
  }

  const terminalHasError = events
    .slice(lastRunStartIdx)
    .some((event) => event.type === EventType.RUN_ERROR);
  const keepTerminalInterrupt = allowTerminalInterrupt && !terminalHasError;

  const sanitized: BaseEvent[] = [];
  for (let i = 0; i < events.length; i += 1) {
    const event = events[i]!;
    const isTerminalRun = i >= lastRunStartIdx;
    const allowInterruptHere = isTerminalRun && keepTerminalInterrupt;

    if (
      event.type === EventType.CUSTOM &&
      (event as BaseEvent & { name?: unknown }).name === "on_interrupt"
    ) {
      if (!allowInterruptHere) continue;
      sanitized.push(event);
      continue;
    }

    if (event.type === EventType.RUN_FINISHED) {
      const rf = event as BaseEvent & {
        outcome?: unknown;
        interrupts?: unknown;
      };
      if (
        !allowInterruptHere &&
        (isInterruptOutcome(rf.outcome) || rf.interrupts !== undefined)
      ) {
        const cleaned = { ...rf };
        delete cleaned.outcome;
        delete cleaned.interrupts;
        sanitized.push(cleaned);
        continue;
      }
    }

    if (event.type === EventType.STATE_SNAPSHOT && !allowInterruptHere) {
      const snapEvent = event as BaseEvent & { snapshot?: unknown };
      if (
        typeof snapEvent.snapshot === "object" &&
        snapEvent.snapshot !== null &&
        !Array.isArray(snapEvent.snapshot)
      ) {
        const snapshot = snapEvent.snapshot as Record<string, unknown>;
        if ("pending_approval" in snapshot || "pending_decision" in snapshot) {
          const cleanedSnapshot = { ...snapshot };
          delete cleanedSnapshot.pending_approval;
          delete cleanedSnapshot.pending_decision;
          sanitized.push({
            ...snapEvent,
            snapshot: cleanedSnapshot,
          } as BaseEvent);
          continue;
        }
      }
    }

    if (event.type === EventType.ACTIVITY_SNAPSHOT) {
      const activityEvent = event as BaseEvent & {
        activityType?: unknown;
        content?: Record<string, unknown> | null;
      };
      if (activityEvent.activityType === "a2ui-surface") {
        const ops = activityEvent.content?.a2ui_operations;
        if (!Array.isArray(ops) || ops.length === 0) {
          // Drop dangling "building" / "retrying" skeletons persisted by earlier middleware runs.
          continue;
        }
      }
    }

    sanitized.push(event);
  }

  return sanitized;
}

function normalizeSnapshotRole(role: string): "user" | "assistant" {
  return role.trim().toUpperCase() === "USER" ? "user" : "assistant";
}

export function buildHydratedMessagesEvents(
  threadId: string,
  messages: readonly BackendThreadMessage[]
): BaseEvent[] {
  const runId = `hydrated-${threadId}`;
  const ordered = [...messages].sort((a, b) => a.sequence - b.sequence);
  const snapshotMessages = ordered.map((msg) => ({
    id: msg.id,
    role: normalizeSnapshotRole(msg.role),
    content: msg.content,
  }));

  return [
    {
      type: EventType.RUN_STARTED,
      threadId,
      runId,
    } as BaseEvent,
    {
      type: EventType.MESSAGES_SNAPSHOT,
      messages: snapshotMessages,
    } as unknown as BaseEvent,
    {
      type: EventType.RUN_FINISHED,
      threadId,
      runId,
    } as BaseEvent,
  ];
}

function countStoredSqliteMessages(
  runs: Array<{
    events: BaseEvent[];
    input?: { messages?: Array<{ id: string }> };
  }>
): number {
  const ids = new Set<string>();
  for (const run of runs) {
    for (const msg of run.input?.messages ?? []) {
      if (msg?.id) ids.add(msg.id);
    }
    for (const event of run.events) {
      if (
        event.type === EventType.TEXT_MESSAGE_CONTENT &&
        "messageId" in event &&
        typeof event.messageId === "string"
      ) {
        ids.add(event.messageId);
      }
      if (event.type === EventType.RUN_STARTED) {
        const inputMsgs = (
          event as BaseEvent & { input?: { messages?: Array<{ id: string }> } }
        ).input?.messages;
        for (const msg of inputMsgs ?? []) {
          if (msg?.id) ids.add(msg.id);
        }
      }
    }
  }
  return ids.size;
}

async function fetchBackendMessages(
  aguiBaseUrl: string,
  threadId: string,
  headers: Record<string, string>
): Promise<BackendThreadMessage[] | null> {
  try {
    const res = await fetch(
      `${aguiBaseUrl}/threads/${encodeURIComponent(threadId)}/messages`,
      {
        method: "GET",
        headers,
        signal: AbortSignal.timeout(4_000),
        cache: "no-store",
      }
    );
    if (!res.ok) return null;
    const data: unknown = await res.json();
    return Array.isArray(data) ? (data as BackendThreadMessage[]) : null;
  } catch {
    return null;
  }
}

async function fetchPendingInterrupt(
  aguiBaseUrl: string,
  threadId: string,
  headers: Record<string, string>
): Promise<PendingInterruptStatus | null> {
  try {
    const res = await fetch(
      `${aguiBaseUrl}/threads/${encodeURIComponent(threadId)}/pending-interrupt`,
      {
        method: "GET",
        headers,
        signal: AbortSignal.timeout(3_000),
        cache: "no-store",
      }
    );
    if (!res.ok) return null;
    return (await res.json()) as PendingInterruptStatus;
  } catch {
    return null;
  }
}

export interface LogixAgentRunnerOptions {
  aguiBaseUrl: string;
  authorization?: string | null;
  sessionId?: string | null;
  baseRunner?: SqliteAgentRunner;
}

type ObservableConstructor = new (
  subscribe: (subscriber: {
    next: (value: BaseEvent) => void;
    error: (err: unknown) => void;
    complete: () => void;
  }) => (() => void) | void
) => ReturnType<SqliteAgentRunner["connect"]>;

export class LogixAgentRunner extends AgentRunner {
  private readonly baseRunner: SqliteAgentRunner;
  private readonly aguiBaseUrl: string;
  private readonly forwardHeaders: Record<string, string>;

  constructor(options: LogixAgentRunnerOptions) {
    super();
    this.baseRunner = options.baseRunner ?? sqliteRunner;
    this.aguiBaseUrl = options.aguiBaseUrl.replace(/\/+$/, "");
    this.forwardHeaders = {
      ...(options.authorization ? { Authorization: options.authorization } : {}),
      ...(options.sessionId ? { "x-logix-chat-session-id": options.sessionId } : {}),
    };
  }

  run(request: AgentRunnerRunRequest) {
    return this.baseRunner.run(request);
  }

  isRunning(request: AgentRunnerIsRunningRequest) {
    return this.baseRunner.isRunning(request);
  }

  stop(request: AgentRunnerStopRequest) {
    return this.baseRunner.stop(request);
  }

  connect(request: AgentRunnerConnectRequest) {
    const threadId = request.threadId;
    const baseConnect = this.baseRunner.connect(request);
    const hasAuth = Boolean(this.forwardHeaders.Authorization);
    const runs =
      (this.baseRunner as unknown as SqliteRunnerWithInternals).getHistoricRuns?.(
        threadId
      ) ?? [];

    const ObservableCtor = Object.getPrototypeOf(baseConnect)
      .constructor as ObservableConstructor;

    return new ObservableCtor((subscriber) => {
      let unsubscribed = false;
      let innerSub: { unsubscribe: () => void } | null = null;

      const relayFromBase = (allowTerminalInterrupt: boolean) => {
        if (unsubscribed) return;
        const buffered: BaseEvent[] = [];
        innerSub = baseConnect.subscribe({
          next: (event) => buffered.push(event),
          error: (err) => {
            if (!unsubscribed) subscriber.error(err);
          },
          complete: () => {
            if (unsubscribed) return;
            const cleaned = sanitizeHistoricEvents(
              buffered,
              allowTerminalInterrupt
            );
            for (const ev of cleaned) {
              subscriber.next(ev);
            }
            subscriber.complete();
          },
        });
      };

      const execute = async () => {
        const running = await this.baseRunner.isRunning({ threadId });
        if (unsubscribed) return;

        // Live in-flight run: bridge raw events untouched.
        if (running) {
          innerSub = baseConnect.subscribe({
            next: (ev) => {
              if (!unsubscribed) subscriber.next(ev);
            },
            error: (err) => {
              if (!unsubscribed) subscriber.error(err);
            },
            complete: () => {
              if (!unsubscribed) subscriber.complete();
            },
          });
          return;
        }

        // Bug 1 fix: hydrate scheduled threads or threads missing from SQLite via PostgreSQL.
        const isScheduledThread = threadId.startsWith("sched_");
        if (hasAuth && (runs.length === 0 || isScheduledThread)) {
          const backendMessages = await fetchBackendMessages(
            this.aguiBaseUrl,
            threadId,
            this.forwardHeaders
          );
          if (unsubscribed) return;
          const sqliteMsgCount = countStoredSqliteMessages(runs);
          if (
            backendMessages &&
            backendMessages.length > 0 &&
            (runs.length === 0 || backendMessages.length > sqliteMsgCount)
          ) {
            const hydrated = buildHydratedMessagesEvents(
              threadId,
              backendMessages
            );
            for (const ev of hydrated) {
              subscriber.next(ev);
            }
            subscriber.complete();
            return;
          }
        }

        // Bug 2 fix: verify with backend before replaying any stored interrupt card.
        const hasAnyHistoricInterrupt = runs.some((run) =>
          run.events.some(isInterruptEvent)
        );
        let allowTerminalInterrupt = false;
        const lastRunEvents = runs[runs.length - 1]?.events ?? [];
        const terminalExpired = isTerminalInterruptExpired(lastRunEvents);
        if (hasAnyHistoricInterrupt) {
          if (hasAuth) {
            const pending = await fetchPendingInterrupt(
              this.aguiBaseUrl,
              threadId,
              this.forwardHeaders
            );
            if (unsubscribed) return;
            if (pending !== null) {
              allowTerminalInterrupt =
                pending.hasPendingInterrupt === true && !terminalExpired;
            } else {
              // Transient backend check failure: allow only if last run itself ended with non-expired interrupt & no error.
              allowTerminalInterrupt =
                lastRunEvents.some(isInterruptEvent) &&
                !lastRunEvents.some((ev) => ev.type === EventType.RUN_ERROR) &&
                !terminalExpired;
            }
          }
        }

        relayFromBase(allowTerminalInterrupt);
      };

      void execute().catch((err) => {
        if (!unsubscribed) subscriber.error(err);
      });

      return () => {
        unsubscribed = true;
        innerSub?.unsubscribe();
      };
    });
  }
}

export function createLogixAgentRunner(
  options: LogixAgentRunnerOptions
): LogixAgentRunner {
  return new LogixAgentRunner(options);
}
