import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ALL_PIPELINE_SOURCE_IDS,
  PIPELINE_SOURCE_ID,
  evaluateRefreshOutcome,
  mergeRefreshReports,
} from "../scripts/lib/pipeline-sources";
import { isRetryableHttpStatus } from "../scripts/lib/fetch-retry";
import { formatStateRefreshLine, stateRefreshDates } from "../src/lib/source-freshness";

test("isRetryableHttpStatus includes 502 gateway failures", () => {
  assert.equal(isRetryableHttpStatus(502), true);
  assert.equal(isRetryableHttpStatus(404), false);
});

test("mergeRefreshReports keeps refreshed ids and retains skips only for non-refreshed", () => {
  const merged = mergeRefreshReports(
  {
      refreshed: [PIPELINE_SOURCE_ID.NY_NYSDOT],
      skipped: [{ id: PIPELINE_SOURCE_ID.NJ_OSM_MAXHEIGHT, label: "OSM", reason: "502" }],
    },
    {
      refreshed: [PIPELINE_SOURCE_ID.CT_CTDOT_CLEARANCES],
      skipped: [
        { id: PIPELINE_SOURCE_ID.NY_NYSDOT, label: "NY", reason: "stale skip row" },
        { id: PIPELINE_SOURCE_ID.NJ_OSM_MAXHEIGHT, label: "OSM", reason: "502" },
      ],
    },
  );
  assert.deepEqual(merged.refreshed.sort(), [PIPELINE_SOURCE_ID.CT_CTDOT_CLEARANCES, PIPELINE_SOURCE_ID.NY_NYSDOT].sort());
  assert.equal(merged.skipped.length, 1);
  assert.equal(merged.skipped[0]?.id, PIPELINE_SOURCE_ID.NJ_OSM_MAXHEIGHT);
});

test("evaluateRefreshOutcome fails only when nothing refreshed", () => {
  const partial = evaluateRefreshOutcome(
    {
      refreshed: [PIPELINE_SOURCE_ID.NY_NYSDOT],
      skipped: [{ id: PIPELINE_SOURCE_ID.NJ_OSM_MAXHEIGHT, label: "OSM", reason: "502" }],
    },
    ALL_PIPELINE_SOURCE_IDS,
  );
  assert.equal(partial.ok, true);
  assert.equal(partial.allSkipped, false);

  const totalSkip = evaluateRefreshOutcome(
    {
      refreshed: [],
      skipped: ALL_PIPELINE_SOURCE_IDS.map(id => ({ id, label: id, reason: "down" })),
    },
    ALL_PIPELINE_SOURCE_IDS,
  );
  assert.equal(totalSkip.ok, false);
  assert.equal(totalSkip.allSkipped, true);
});

test("stateRefreshDates uses the oldest timestamp per state", () => {
  const dates = stateRefreshDates({
    [PIPELINE_SOURCE_ID.NY_NYSDOT]: "2026-12-07T12:00:00.000Z",
    [PIPELINE_SOURCE_ID.NY_NYC_LAYERS]: "2026-11-30T12:00:00.000Z",
    [PIPELINE_SOURCE_ID.CT_CTDOT_CLEARANCES]: "2026-12-01T00:00:00.000Z",
    [PIPELINE_SOURCE_ID.NJ_OSM_MAXHEIGHT]: "2026-11-28T00:00:00.000Z",
  });
  assert.equal(dates.NY, "2026-11-30T12:00:00.000Z");
  assert.equal(dates.CT, "2026-12-01T00:00:00.000Z");
  assert.equal(dates.NJ, "2026-11-28T00:00:00.000Z");
});

test("formatStateRefreshLine renders a compact per-state summary", () => {
  const line = formatStateRefreshLine({
    [PIPELINE_SOURCE_ID.NY_NYSDOT]: "2026-12-07T12:00:00.000Z",
    [PIPELINE_SOURCE_ID.CT_CTDOT_CLEARANCES]: "2026-12-07T08:00:00.000Z",
    [PIPELINE_SOURCE_ID.NJ_OSM_MAXHEIGHT]: "2026-11-30T12:00:00.000Z",
  });
  assert.match(line ?? "", /NY data updated/);
  assert.match(line ?? "", /CT updated/);
  assert.match(line ?? "", /NJ updated/);
});