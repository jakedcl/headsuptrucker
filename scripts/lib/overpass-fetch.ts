import { fetchTextWithRetry } from "./fetch-retry";
import { OSM_OVERPASS_MIRROR_URL, OSM_OVERPASS_URL } from "../sources/osm-nj-maxheight";

export async function fetchOverpassQuery(query: string): Promise<string> {
  const body = `data=${encodeURIComponent(query)}`;
  const init: RequestInit = {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  };

  const endpoints = [OSM_OVERPASS_URL, OSM_OVERPASS_MIRROR_URL];
  let lastError: Error | undefined;

  for (const [index, url] of endpoints.entries()) {
    try {
      return await fetchTextWithRetry(url, init, {
        attempts: 3,
        baseDelayMs: 2000,
        timeoutMs: 180_000,
        label: index === 0 ? "Overpass (primary)" : "Overpass (mirror)",
      });
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
      if (index < endpoints.length - 1) {
        console.warn(`  Overpass primary failed (${lastError.message}); trying mirror…`);
      }
    }
  }

  throw lastError ?? new Error("Overpass fetch failed on all endpoints");
}