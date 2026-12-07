/**
 * Fetch NJ clearance inputs:
 * 1) Geocode 2024 Truck Map structure numbers via NJDOT Bridges FeatureServer
 * 2) OpenStreetMap maxheight tags for New Jersey (Overpass)
 *
 * Writes data/raw/nj-truck-map-bridges.geojson + data/raw/osm-nj-maxheight.json
 * on success only, then updates manifest hashes for those files.
 */
import { mkdir } from "node:fs/promises";
import {
  NJ_BRIDGES_URL,
  NJ_TRUCK_MAP_2024,
  brkeyCandidates,
} from "./sources/nj-truck-map";
import { OSM_NJ_QUERY } from "./sources/osm-nj-maxheight";
import { fetchTextWithRetry } from "./lib/fetch-retry";
import { fetchOverpassQuery } from "./lib/overpass-fetch";
import {
  PIPELINE_SOURCE_ID,
  type SkippedPipelineSource,
  type SourceRefreshRunReport,
} from "./lib/pipeline-sources";
import { commitRawFiles, readRawManifest, writeRawManifest } from "./lib/manifest-sources";

const RAW = "data/raw";
await mkdir(RAW, { recursive: true });

async function download(url: string, init?: RequestInit) {
  return fetchTextWithRetry(
    url,
    init,
    {
      label: url,
      timeoutMs: 180_000,
      attempts: 4,
      userAgent: "HeadsUpClearanceMap/0.1 (https://github.com/jakedcl/headsuptrucker)",
    },
  );
}

async function fetchBridgeMatches() {
  const features: unknown[] = [];
  for (const row of NJ_TRUCK_MAP_2024) {
    const keys = brkeyCandidates(row.structureNumber);
    const where = keys.map(k => `BRKEY='${k.replace(/'/g, "''")}'`).join(" OR ");
    const query = new URLSearchParams({
      where,
      outFields: "OBJECTID,BRKEY,FACILITY,FEATINT,STRUCNAME,VCLRUNDER,VCLROVER,COUNTY",
      returnGeometry: "true",
      outSR: "4326",
      f: "geojson",
    });
    const page = JSON.parse(await download(`${NJ_BRIDGES_URL}/query?${query}`));
    if (!Array.isArray(page.features)) throw new Error(`Bad Bridges response for ${row.structureNumber}`);
    for (const f of page.features) {
      (f.properties ||= {})._truckMapStructure = row.structureNumber;
      features.push(f);
    }
  }
  return { type: "FeatureCollection", features };
}

export async function fetchNjSources(): Promise<SourceRefreshRunReport> {
  const refreshed: SourceRefreshRunReport["refreshed"] = [];
  const skipped: SkippedPipelineSource[] = [];
  let manifest = await readRawManifest();

  console.log("Fetching NJDOT Bridges matches for truck-map structures…");
  try {
    const bridges = await fetchBridgeMatches();
    const contents = `${JSON.stringify(bridges)}\n`;
    manifest = await commitRawFiles(manifest, PIPELINE_SOURCE_ID.NJ_NJDOT_TRUCK, {
      "nj-truck-map-bridges.geojson": contents,
    });
    manifest.njTruckMapBridgeCount = bridges.features.length;
    refreshed.push(PIPELINE_SOURCE_ID.NJ_NJDOT_TRUCK);
    console.log(`  ${bridges.features.length} bridge features`);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    console.error(`  Skipping NJ truck-map bridges (keeping last snapshot): ${reason}`);
    skipped.push({ id: PIPELINE_SOURCE_ID.NJ_NJDOT_TRUCK, label: "NJDOT truck-map bridges", reason });
  }

  console.log("Fetching OpenStreetMap maxheight for New Jersey…");
  try {
    const osmText = await fetchOverpassQuery(OSM_NJ_QUERY);
    const osm = JSON.parse(osmText);
    if (!Array.isArray(osm.elements)) throw new Error("Overpass response missing elements");
    manifest = await commitRawFiles(manifest, PIPELINE_SOURCE_ID.NJ_OSM_MAXHEIGHT, {
      "osm-nj-maxheight.json": `${JSON.stringify(osm)}\n`,
    });
    manifest.osmNjMaxheightCount = osm.elements.length;
    refreshed.push(PIPELINE_SOURCE_ID.NJ_OSM_MAXHEIGHT);
    console.log(`  ${osm.elements.length} OSM elements`);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    console.error(`  Skipping OSM NJ maxheight (keeping last snapshot): ${reason}`);
    skipped.push({ id: PIPELINE_SOURCE_ID.NJ_OSM_MAXHEIGHT, label: "OpenStreetMap NJ maxheight (Overpass)", reason });
  }

  if (refreshed.length > 0) {
    manifest.njClearancesRetrievedAt = new Date().toISOString();
  }
  await writeRawManifest(manifest);
  return { refreshed, skipped };
}

async function main() {
  const report = await fetchNjSources();
  console.log(
    `NJ fetch finished: ${report.refreshed.length} refreshed, ${report.skipped.length} skipped (last snapshots kept).`,
  );
  if (report.refreshed.length === 0 && report.skipped.length > 0) {
    console.error("All NJ raw snapshots were skipped.");
    process.exitCode = 1;
  }
  return report;
}

const isDirectRun = process.argv[1]?.replace(/\\/g, "/").endsWith("scripts/fetch-nj-clearances.ts");
if (isDirectRun) {
  await main();
}