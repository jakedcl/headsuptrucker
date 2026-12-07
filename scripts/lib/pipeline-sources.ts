/**
 * Source ids for the weekly refresh pipeline. Keys are stable for metadata and UI grouping.
 */
export const PIPELINE_SOURCE_ID = {
  NY_NYSDOT: "ny-nysdot",
  NY_NYSDOT_LOAD: "ny-nysdot-load",
  NY_NYC_KML: "ny-nyc-kml",
  NY_NYC_LAYERS: "ny-nyc-layers",
  CT_CTDOT_CLEARANCES: "ct-ctdot-clearances",
  CT_CTDOT_CORRIDORS: "ct-ctdot-corridors",
  NJ_NJDOT_TRUCK: "nj-njdot-truck",
  NJ_OSM_MAXHEIGHT: "nj-osm-maxheight",
  NJ_CORRIDORS: "nj-corridors",
  NY_HV_PARKWAYS: "ny-hv-parkways",
} as const;

export type PipelineSourceId = (typeof PIPELINE_SOURCE_ID)[keyof typeof PIPELINE_SOURCE_ID];

export type SkippedPipelineSource = {
  id: PipelineSourceId;
  label: string;
  reason: string;
};

export type SourceRefreshRunReport = {
  refreshed: PipelineSourceId[];
  skipped: SkippedPipelineSource[];
};

export const ALL_FETCH_SOURCE_IDS: PipelineSourceId[] = [
  PIPELINE_SOURCE_ID.NY_NYSDOT,
  PIPELINE_SOURCE_ID.NY_NYSDOT_LOAD,
  PIPELINE_SOURCE_ID.NY_NYC_KML,
  PIPELINE_SOURCE_ID.CT_CTDOT_CLEARANCES,
  PIPELINE_SOURCE_ID.NJ_NJDOT_TRUCK,
  PIPELINE_SOURCE_ID.NJ_OSM_MAXHEIGHT,
];

export const ALL_PIPELINE_SOURCE_IDS: PipelineSourceId[] = [
  ...ALL_FETCH_SOURCE_IDS,
  PIPELINE_SOURCE_ID.NY_NYC_LAYERS,
  PIPELINE_SOURCE_ID.CT_CTDOT_CORRIDORS,
  PIPELINE_SOURCE_ID.NJ_CORRIDORS,
  PIPELINE_SOURCE_ID.NY_HV_PARKWAYS,
];

export function mergeRefreshReports(...reports: SourceRefreshRunReport[]): SourceRefreshRunReport {
  const refreshed = new Set<PipelineSourceId>();
  const skippedById = new Map<PipelineSourceId, SkippedPipelineSource>();

  for (const report of reports) {
    for (const id of report.refreshed) {
      skippedById.delete(id);
      refreshed.add(id);
    }
    for (const skip of report.skipped) {
      if (!refreshed.has(skip.id)) skippedById.set(skip.id, skip);
    }
  }

  return {
    refreshed: [...refreshed],
    skipped: [...skippedById.values()],
  };
}

/** Fail only when every tracked source was skipped this run. */
export function evaluateRefreshOutcome(report: SourceRefreshRunReport, trackIds: PipelineSourceId[]): {
  ok: boolean;
  allSkipped: boolean;
  anyRefreshed: boolean;
} {
  const refreshedSet = new Set(report.refreshed);
  const anyRefreshed = report.refreshed.length > 0;
  const allSkipped = trackIds.length > 0 && trackIds.every(id => !refreshedSet.has(id));
  const ok = !allSkipped;
  return { ok, allSkipped, anyRefreshed };
}

export function formatSkippedSourcesSummary(skipped: SkippedPipelineSource[]): string {
  if (skipped.length === 0) return "No sources were skipped.";
  return skipped.map(s => `- **${s.label}** (\`${s.id}\`): ${s.reason}`).join("\n");
}