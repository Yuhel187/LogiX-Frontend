import { isApiError, GENERIC_API_ERROR_MESSAGE } from "@/lib/api";

export function resolveErrorMessage(
  error: unknown,
  forbiddenMessage?: string
): string {
  if (isApiError(error)) {
    if (error.status === 403 && forbiddenMessage) return forbiddenMessage;
    return error.message;
  }
  if (error instanceof Error && error.message) return error.message;
  return GENERIC_API_ERROR_MESSAGE;
}
