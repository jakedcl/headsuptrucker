/**
 * HTTP fetch with exponential backoff for transient upstream failures.
 */

export type FetchRetryOptions = {
  attempts?: number;
  baseDelayMs?: number;
  timeoutMs?: number;
  userAgent?: string;
  /** Status codes that should be retried (default: 408, 429, 500–504). */
  retryStatuses?: Set<number>;
  label?: string;
};

const DEFAULT_RETRY_STATUSES = new Set([408, 429, 500, 502, 503, 504]);

function sleep(ms: number) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

export function isRetryableHttpStatus(status: number, retryStatuses = DEFAULT_RETRY_STATUSES): boolean {
  return retryStatuses.has(status);
}

export async function fetchTextWithRetry(
  url: string,
  init: RequestInit = {},
  options: FetchRetryOptions = {},
): Promise<string> {
  const attempts = options.attempts ?? 4;
  const baseDelayMs = options.baseDelayMs ?? 1500;
  const timeoutMs = options.timeoutMs ?? 120_000;
  const retryStatuses = options.retryStatuses ?? DEFAULT_RETRY_STATUSES;
  const label = options.label ?? url;

  let lastError: Error | undefined;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      const response = await fetch(url, {
        ...init,
        headers: {
          "User-Agent": options.userAgent ?? "HeadsUpClearanceMap/0.1 (https://github.com/jakedcl/headsuptrucker)",
          ...(init.headers || {}),
        },
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!response.ok) {
        const err = new Error(`${response.status} downloading ${label}`);
        if (isRetryableHttpStatus(response.status, retryStatuses) && attempt < attempts) {
          lastError = err;
          const delay = baseDelayMs * 2 ** (attempt - 1);
          console.warn(`  [retry] ${label}: HTTP ${response.status}, waiting ${delay}ms (${attempt}/${attempts})`);
          await sleep(delay);
          continue;
        }
        throw err;
      }
      return await response.text();
    } catch (error) {
      const err = error instanceof Error ? error : new Error(String(error));
      lastError = err;
      const retryable =
        err.name === "TimeoutError" ||
        err.message.includes("fetch failed") ||
        err.message.includes("ECONNRESET") ||
        /^\d{3} downloading/.test(err.message);
      if (retryable && attempt < attempts) {
        const delay = baseDelayMs * 2 ** (attempt - 1);
        console.warn(`  [retry] ${label}: ${err.message}, waiting ${delay}ms (${attempt}/${attempts})`);
        await sleep(delay);
        continue;
      }
      throw err;
    }
  }
  throw lastError ?? new Error(`Failed to download ${label}`);
}