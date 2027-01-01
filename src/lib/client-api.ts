import { ApiResponse } from "@/types/api";
import { fetchWithTimeout } from "@/lib/fetch-with-timeout";

export async function requestJson<T>(
  url: string,
  init?: RequestInit & { timeoutMs?: number; retries?: number; retryDelayMs?: number }
): Promise<T> {
  const { timeoutMs, retries, retryDelayMs, ...fetchInit } = init ?? {};
  const response = await fetchWithTimeout(url, {
    ...fetchInit,
    headers: {
      "Content-Type": "application/json",
      ...(fetchInit.headers ?? {}),
    },
    timeoutMs: timeoutMs ?? 15000,
    retries: retries ?? 1,
    retryDelayMs: retryDelayMs ?? 1000,
  });

  const payload = (await response.json()) as ApiResponse<T>;

  if (!payload.success) {
    throw new Error(payload.message);
  }

  return payload.data;
}
