export const DEFAULT_EXPORT_PAGE_SIZE = 100;
export const DEFAULT_EXPORT_MAX_ROWS = 2000;

export interface PaginatedFetchResult<T> {
  items: T[];
  total: number;
  truncated: boolean;
}

export interface FetchAllPagesOptions<T> {
  fetchPage: (
    page: number,
    pageSize: number,
    signal?: AbortSignal
  ) => Promise<{ items: T[]; total: number }>;
  pageSize?: number;
  maxRows?: number;
  signal?: AbortSignal;
  onProgress?: (loaded: number, total: number) => void;
}

/**
 * Fetches paginated records sequentially up to `maxRows` with cancellation support.
 * Returns `truncated = true` when the server has more records than `maxRows`.
 */
export async function fetchAllPages<T>({
  fetchPage,
  pageSize = DEFAULT_EXPORT_PAGE_SIZE,
  maxRows = DEFAULT_EXPORT_MAX_ROWS,
  signal,
  onProgress,
}: FetchAllPagesOptions<T>): Promise<PaginatedFetchResult<T>> {
  const collected: T[] = [];
  let page = 1;
  let total = 0;

  while (collected.length < maxRows) {
    if (signal?.aborted) {
      throw new DOMException("Export canceled", "AbortError");
    }

    const result = await fetchPage(page, pageSize, signal);

    if (signal?.aborted) {
      throw new DOMException("Export canceled", "AbortError");
    }

    total = Math.max(total, result.total);
    if (result.items.length === 0) {
      break;
    }

    const remaining = maxRows - collected.length;
    if (result.items.length <= remaining) {
      collected.push(...result.items);
    } else {
      collected.push(...result.items.slice(0, remaining));
    }

    onProgress?.(collected.length, Math.min(total || collected.length, maxRows));

    if (collected.length >= total || result.items.length < pageSize) {
      break;
    }

    page += 1;
  }

  return {
    items: collected,
    total: Math.max(total, collected.length),
    truncated: total > collected.length,
  };
}
