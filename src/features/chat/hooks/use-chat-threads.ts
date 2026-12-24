"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@/lib/auth";
import {
  clearSessionAndThread,
  getOrCreateSessionId,
} from "@/features/chat/lib/session";

export interface ChatThread {
  threadId: string;
  title: string | null;
  createdAt: string;
  updatedAt: string;
}

export function useChatThreads() {
  const [threads, setThreads] = useState<ChatThread[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const {
    accessToken,
    isAuthenticated,
    isLoading: authLoading,
    activeTenant,
    user,
    refreshSession,
  } = useAuth();
  const isRefreshingRef = useRef(false);

  const recoverUnauthorized = useCallback(async (): Promise<boolean> => {
    if (isRefreshingRef.current) return false;
    isRefreshingRef.current = true;
    try {
      await refreshSession();
      return true;
    } catch {
      clearSessionAndThread();
      setThreads([]);
      return false;
    } finally {
      isRefreshingRef.current = false;
    }
  }, [refreshSession]);

  const fetchThreads = useCallback(async (allowRetry = true) => {
    if (authLoading || !isAuthenticated || !accessToken) return;
    setIsLoading(true);
    setError(null);
    try {
      const sessionId = getOrCreateSessionId();
      const res = await fetch("/api/agent/threads", {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          ...(sessionId ? { "x-logix-chat-session-id": sessionId } : {}),
        },
        cache: "no-store",
      });
      if (res.status === 401) {
        if (allowRetry) {
          await recoverUnauthorized();
        } else {
          clearSessionAndThread();
          setThreads([]);
        }
        return;
      }
      if (!res.ok) {
        throw new Error(`Failed to fetch threads: ${res.statusText}`);
      }
      const data: ChatThread[] = await res.json();
      setThreads(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error("[useChatThreads] fetch error:", err);
      setError(err instanceof Error ? err.message : "Failed to load threads");
    } finally {
      setIsLoading(false);
    }
  }, [accessToken, authLoading, isAuthenticated, recoverUnauthorized]);

  const deleteThread = useCallback(
    async (threadId: string) => {
      if (!accessToken) return false;
      const previous = [...threads];
      setThreads((prev) => prev.filter((t) => t.threadId !== threadId));

      try {
        const sessionId = getOrCreateSessionId();
        const res = await fetch(
          `/api/agent/threads/${encodeURIComponent(threadId)}`,
          {
            method: "DELETE",
            headers: {
              Authorization: `Bearer ${accessToken}`,
              ...(sessionId ? { "x-logix-chat-session-id": sessionId } : {}),
            },
          }
        );

        if (res.status === 401) {
          setThreads(previous);
          await recoverUnauthorized();
          return false;
        }

        if (!res.ok) {
          throw new Error("Failed to delete thread");
        }
        return true;
      } catch (err) {
        console.error("[useChatThreads] delete error:", err);
        setThreads(previous);
        return false;
      }
    },
    [accessToken, recoverUnauthorized, threads]
  );

  useEffect(() => {
    let ignore = false;
    const run = async () => {
      if (authLoading || !isAuthenticated || !accessToken) {
        setThreads([]);
        return;
      }
      if (!ignore) {
        await fetchThreads();
      }
    };
    void run();
    return () => {
      ignore = true;
    };
  }, [accessToken, activeTenant?.id, authLoading, fetchThreads, isAuthenticated, user?.id]);

  return {
    threads,
    isLoading,
    error,
    fetchThreads,
    deleteThread,
  };
}
