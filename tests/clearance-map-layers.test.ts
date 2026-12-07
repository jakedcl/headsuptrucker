import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buildClearanceMapFeatures,
  clusterSeverity,
} from "../src/lib/clearance-map-layers";
import type { ClearanceCollection, ClearanceRecord } from "../src/lib/types";

function record(overrides: Pick<ClearanceRecord, "id" | "postedClearanceInches">): ClearanceRecord {
  return {
    structureId: overrides.id,
    road: "Main St",
    crossing: "I-95",
    location: "",
    appliesTo: "under",
    county: "KINGS",
    state: "NY",
    owner: "TEST",
    direction: null,
    clearanceType: "posted",
    sources: [],
    notes: [],
    ...overrides,
  };
}

const sample: ClearanceCollection = {
  type: "FeatureCollection",
  features: [
    {
      type: "Feature",
      geometry: { type: "Point", coordinates: [-73.9, 40.7] },
      properties: record({ id: "a", postedClearanceInches: 107 }),
    },
    {
      type: "Feature",
      geometry: { type: "Point", coordinates: [-73.91, 40.71] },
      properties: record({ id: "b", postedClearanceInches: 150 }),
    },
  ],
};

test("clusterSeverity prefers danger over caution", () => {
  assert.equal(clusterSeverity(1, 2), "danger");
  assert.equal(clusterSeverity(0, 1), "caution");
  assert.equal(clusterSeverity(0, 0), "clear");
});

test("buildClearanceMapFeatures filters by vehicle height unless showAll", () => {
  const scoped = buildClearanceMapFeatures(sample, 108, false);
  assert.equal(scoped.length, 1);
  assert.equal(scoped[0].properties?.id, "a");
  assert.equal(scoped[0].properties?.severity, "danger");
  assert.equal(scoped[0].properties?.heightLabel, "8′ 11″");
  const all = buildClearanceMapFeatures(sample, 108, true);
  assert.equal(all.length, 2);
  assert.equal(all[1].properties?.severity, "clear");
});