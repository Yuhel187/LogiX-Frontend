// Server-only helper for Next.js Route Handlers proxying to agent-service via api-gateway.
export function getAguiBaseUrl(): string {
  const raw =
    process.env.LOGIX_AGUI_BASE_URL?.trim() ||
    process.env.NEXT_PUBLIC_LOGIX_AGUI_BASE_URL?.trim() ||
    "http://localhost:3000/api/v1/agent";
  return raw.replace(/\/+$/, "");
}

const BEARER_AUTH_PATTERN = /^Bearer\s+\S+$/i;

export function getBearerAuthorization(request: Request): string | null {
  const raw = request.headers.get("authorization");
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!BEARER_AUTH_PATTERN.test(trimmed)) return null;
  return trimmed;
}

export function buildUnauthorizedResponse(): Response {
  return Response.json(
    {
      statusCode: 401,
      message: "Authentication required",
      error: "Unauthorized",
    },
    {
      status: 401,
      headers: {
        "WWW-Authenticate": "Bearer",
      },
    },
  );
}

export function buildAgentForwardHeaders(request: Request): Record<string, string> {
  const authorization = getBearerAuthorization(request);
  const sessionId = request.headers.get("x-logix-chat-session-id");
  return {
    ...(authorization ? { Authorization: authorization } : {}),
    ...(sessionId ? { "x-logix-chat-session-id": sessionId } : {}),
  };
}
