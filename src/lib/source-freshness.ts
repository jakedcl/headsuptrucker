import { PIPELINE_SOURCE_ID, type PipelineSourceId } from "../../scripts/lib/pipeline-sources";

export type SourceLastUpdatedMap = Partial<Record<PipelineSourceId, string>>;

const STATE_SOURCES: Record<"NY" | "CT" | "NJ", PipelineSourceId[]> = {
  NY: [
    PIPELINE_SOURCE_ID.NY_NYSDOT,
    PIPELINE_SOURCE_ID.NY_NYSDOT_LOAD,
    PIPELINE_SOURCE_ID.NY_NYC_KML,
    PIPELINE_SOURCE_ID.NY_NYC_LAYERS,
    PIPELINE_SOURCE_ID.NY_HV_PARKWAYS,
  ],
  CT: [PIPELINE_SOURCE_ID.CT_CTDOT_CLEARANCES, PIPELINE_SOURCE_ID.CT_CTDOT_CORRIDORS],
  NJ: [
    PIPELINE_SOURCE_ID.NJ_NJDOT_TRUCK,
    PIPELINE_SOURCE_ID.NJ_OSM_MAXHEIGHT,
    PIPELINE_SOURCE_ID.NJ_CORRIDORS,
  ],
};

/** Short label for UI: "Nov 30" in America/New_York. */
export function formatSourceRefreshDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "unknown";
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "America/New_York",
  }).format(date);
}

/**
 * Per-state "last refreshed" uses the oldest known timestamp among that state's pipeline sources
 * so partial outages surface honestly.
 */
export function stateRefreshDates(
  sourceLastUpdated: SourceLastUpdatedMap | undefined,
): { NY?: string; CT?: string; NJ?: string } {
  if (!sourceLastUpdated) return {};
  const out: { NY?: string; CT?: string; NJ?: string } = {};
  for (const [state, ids] of Object.entries(STATE_SOURCES) as Array<["NY" | "CT" | "NJ", PipelineSourceId[]]>) {
    const stamps = ids.map(id => sourceLastUpdated[id]).filter((v): v is string => Boolean(v));
    if (stamps.length === 0) continue;
    stamps.sort();
    out[state] = stamps[0];
  }
  return out;
}

export function formatStateRefreshLine(sourceLastUpdated: SourceLastUpdatedMap | undefined): string | null {
  const dates = stateRefreshDates(sourceLastUpdated);
  const parts: string[] = [];
  if (dates.NY) parts.push(`NY data updated ${formatSourceRefreshDate(dates.NY)}`);
  if (dates.CT) parts.push(`CT updated ${formatSourceRefreshDate(dates.CT)}`);
  if (dates.NJ) parts.push(`NJ updated ${formatSourceRefreshDate(dates.NJ)}`);
  return parts.length > 0 ? parts.join(" · ") : null;
}