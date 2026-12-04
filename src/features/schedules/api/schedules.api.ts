import { ApiError, authFetch, toQueryString } from "@/lib/api";
import { apiBaseUrl } from "@/lib/config";
import {
  scheduleItemSchema,
  scheduleListResponseSchema,
  scheduleRunListResponseSchema,
  type CreateSchedulePayload,
  type ScheduleItem,
  type ScheduleListResponse,
  type ScheduleRunListResponse,
  type ScheduleStatus,
} from "../schemas/schedule.schema";

const BASE_URL = `${apiBaseUrl}/agent/schedules`;

async function handleScheduleResponse<T>(response: Response): Promise<T> {
  const data: unknown = await response.json().catch(() => ({}));

  if (response.ok) {
    return data as T;
  }

  let message = "Không thể xử lý yêu cầu lịch tự động.";
  let code: string | undefined;

  if (data && typeof data === "object") {
    const obj = data as Record<string, unknown>;
    const nested =
      (obj.message && typeof obj.message === "object"
        ? (obj.message as Record<string, unknown>)
        : null) ??
      (obj.detail && typeof obj.detail === "object"
        ? (obj.detail as Record<string, unknown>)
        : null);

    if (nested) {
      if (typeof nested.message === "string" && nested.message) {
        message = nested.message;
      }
      if (typeof nested.code === "string" && nested.code) {
        code = nested.code;
      }
    } else {
      if (typeof obj.message === "string" && obj.message) {
        message = obj.message;
      } else if (typeof obj.detail === "string" && obj.detail) {
        message = obj.detail;
      }
      if (typeof obj.code === "string" && obj.code) {
        code = obj.code;
      } else if (typeof obj.error === "string" && obj.error) {
        code = obj.error;
      }
    }
  }

  throw new ApiError(response.status, message, code);
}

export async function listSchedulesApi(
  params: { status?: ScheduleStatus; limit?: number } = {},
  signal?: AbortSignal,
): Promise<ScheduleListResponse> {
  const query = toQueryString({
    status: params.status,
    limit: params.limit,
  });
  const response = await authFetch(`${BASE_URL}${query}`, {
    method: "GET",
    signal,
  });
  return scheduleListResponseSchema.parse(
    await handleScheduleResponse<unknown>(response),
  );
}

export async function getScheduleApi(
  scheduleId: string,
  signal?: AbortSignal,
): Promise<ScheduleItem> {
  const response = await authFetch(
    `${BASE_URL}/${encodeURIComponent(scheduleId)}`,
    { method: "GET", signal },
  );
  return scheduleItemSchema.parse(
    await handleScheduleResponse<unknown>(response),
  );
}

export async function createScheduleApi(
  payload: CreateSchedulePayload,
): Promise<ScheduleItem> {
  const response = await authFetch(BASE_URL, {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return scheduleItemSchema.parse(
    await handleScheduleResponse<unknown>(response),
  );
}

export async function pauseScheduleApi(
  scheduleId: string,
  expectedVersion?: number,
): Promise<ScheduleItem> {
  const response = await authFetch(
    `${BASE_URL}/${encodeURIComponent(scheduleId)}/pause`,
    {
      method: "POST",
      body: JSON.stringify(
        expectedVersion !== undefined ? { expectedVersion } : {},
      ),
    },
  );
  return scheduleItemSchema.parse(
    await handleScheduleResponse<unknown>(response),
  );
}

export async function resumeScheduleApi(
  scheduleId: string,
  expectedVersion?: number,
): Promise<ScheduleItem> {
  const response = await authFetch(
    `${BASE_URL}/${encodeURIComponent(scheduleId)}/resume`,
    {
      method: "POST",
      body: JSON.stringify(
        expectedVersion !== undefined ? { expectedVersion } : {},
      ),
    },
  );
  return scheduleItemSchema.parse(
    await handleScheduleResponse<unknown>(response),
  );
}

export async function cancelScheduleApi(
  scheduleId: string,
  expectedVersion?: number,
): Promise<ScheduleItem> {
  const query = toQueryString({
    expectedVersion,
  });
  const response = await authFetch(
    `${BASE_URL}/${encodeURIComponent(scheduleId)}${query}`,
    { method: "DELETE" },
  );
  return scheduleItemSchema.parse(
    await handleScheduleResponse<unknown>(response),
  );
}

export async function listScheduleRunsApi(
  scheduleId: string,
  limit = 20,
  signal?: AbortSignal,
): Promise<ScheduleRunListResponse> {
  const query = toQueryString({ limit });
  const response = await authFetch(
    `${BASE_URL}/${encodeURIComponent(scheduleId)}/runs${query}`,
    { method: "GET", signal },
  );
  return scheduleRunListResponseSchema.parse(
    await handleScheduleResponse<unknown>(response),
  );
}
