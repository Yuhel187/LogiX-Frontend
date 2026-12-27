import { HttpAgent } from "@ag-ui/client";
import {
  CopilotRuntime,
  createCopilotRuntimeHandler,
} from "@copilotkit/runtime/v2";
import type { AgentsConfig } from "@copilotkit/runtime/v2";
import {
  buildUnauthorizedResponse,
  getAguiBaseUrl,
  getBearerAuthorization,
} from "@/lib/agui-server";
import { createLogixAgentRunner } from "@/lib/sqlite-runner";

process.env.COPILOTKIT_TELEMETRY_DISABLED = "true";
process.env.DO_NOT_TRACK = "1";

const AGENT_ID = "logix-copilot";

function createLogixAgent(
  aguiBaseUrl: string,
  agentId: string,
  sessionId?: string | null,
  authorization?: string | null,
) {
  const headers: Record<string, string> = {
    ...(authorization ? { Authorization: authorization } : {}),
  };

  return new HttpAgent({
    url: `${aguiBaseUrl}/runs`,
    agentId,
    description: "LogiX Copilot Agent over AG-UI",
    headers: Object.keys(headers).length > 0 ? headers : undefined,
    fetch: async (url, requestInit) => {
      try {
        const body = JSON.parse(String(requestInit.body ?? "{}"));
        const response = await fetch(url, {
          ...requestInit,
          body: JSON.stringify({
            ...body,
            forwardedProps: {
              ...(body.forwardedProps ?? {}),
              metadata: {
                ...(body.forwardedProps?.metadata ?? {}),
                ...(sessionId ? { sessionId } : {}),
                source: "copilotkit-runtime",
              },
            },
          }),
        });
        return response;
      } catch (err) {
        console.warn("[createLogixAgent] Backend agent warning:", err);
        return new Response(
          JSON.stringify({
            error: "Backend agent is currently unreachable",
          }),
          { status: 503, headers: { "Content-Type": "application/json" } }
        );
      }
    },
  });
}

function normalizeCopilotKitRequest(request: Request) {
  const url = new URL(request.url);
  if (url.pathname.endsWith("/infoRequest")) {
    url.pathname = url.pathname.replace(/\/infoRequest$/, "/info");
    return new Request(url, request);
  }
  return request;
}

function handleCopilotKitRequest(request: Request) {
  const authorization =
    request.method === "OPTIONS" ? null : getBearerAuthorization(request);
  if (request.method !== "OPTIONS" && !authorization) {
    return buildUnauthorizedResponse();
  }

  // Resolve at request time so runtime Kubernetes ConfigMap values take effect.
  const aguiBaseUrl = getAguiBaseUrl();

  const url = new URL(request.url);
  const sessionId =
    request.headers.get("x-logix-chat-session-id") ??
    url.searchParams.get("sessionId");

  const agents = {
    default: createLogixAgent(aguiBaseUrl, "default", sessionId, authorization),
    [AGENT_ID]: createLogixAgent(aguiBaseUrl, AGENT_ID, sessionId, authorization),
    "prebuilt-sidebar": createLogixAgent(
      aguiBaseUrl,
      "prebuilt-sidebar",
      sessionId,
      authorization
    ),
  } as unknown as AgentsConfig;

  const runtime = new CopilotRuntime({
    agents,
    runner: createLogixAgentRunner({
      aguiBaseUrl,
      authorization,
      sessionId,
    }),
    ɵtelemetry: {
      capture: async () => {},
    },
  } as unknown as ConstructorParameters<typeof CopilotRuntime>[0]);

  const normalized = normalizeCopilotKitRequest(request);
  const normalizedUrl = new URL(normalized.url);
  const isSingleRouteRequest =
    normalized.method === "POST" &&
    (normalizedUrl.pathname === "/api/copilotkit" ||
      normalizedUrl.pathname === "/api/copilotkit/");

  const handler = createCopilotRuntimeHandler({
    runtime,
    basePath: "/api/copilotkit",
    cors: true,
    ...(isSingleRouteRequest ? { mode: "single-route" as const } : {}),
  });

  return handler(normalized);
}

export function GET(request: Request) {
  return handleCopilotKitRequest(request);
}

export function POST(request: Request) {
  return handleCopilotKitRequest(request);
}

export function OPTIONS(request: Request) {
  return handleCopilotKitRequest(request);
}
