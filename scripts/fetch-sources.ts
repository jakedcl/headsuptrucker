import { mkdir } from "node:fs/promises";
import { NYSDOT_URL } from "./sources/nysdot-posted-height";
import { NYC_URL, normalizeNyc } from "./sources/nyc-low-bridges";
import { CTDOT_URL } from "./sources/ctdot-posted-height";
import { NYSDOT_LOAD_URL } from "./sources/nysdot-posted-load";
import { fetchTextWithRetry } from "./lib/fetch-retry";
import {
  PIPELINE_SOURCE_ID,
  type SkippedPipelineSource,
  type SourceRefreshRunReport,
} from "./lib/pipeline-sources";
import { commitRawFiles, readRawManifest, writeRawManifest } from "./lib/manifest-sources";

const directory = "data/raw";
await mkdir(directory, { recursive: true });

async function download(url: string, label?: string) {
  return fetchTextWithRetry(url, {}, { label: label ?? url, timeoutMs: 120_000 });
}

async function downloadCtdot(): Promise<string> {
  const where = "PostedVertUnderClrncFt > 0 OR PostedVertClrncFt_6000029 > 0";
  const features: unknown[] = [];
  let offset = 0;
  for (;;) {
    const query = new URLSearchParams({
      where,
      outFields: "*",
      outSR: "4326",
      returnGeometry: "true",
      orderByFields: "OBJECTID",
      resultOffset: String(offset),
      resultRecordCount: "2000",
      f: "geojson",
    });
    const page = JSON.parse(await download(`${CTDOT_URL}/query?${query}`, "CTDOT posted clearances"));
    if (!Array.isArray(page.features)) throw new Error("CTDOT response missing features array");
    features.push(...page.features);
    if (!page.properties?.exceededTransferLimit && !page.exceededTransferLimit) break;
    if (page.features.length === 0) break;
    offset += page.features.length;
  }
  return JSON.stringify({ type: "FeatureCollection", features });
}

const nysQuery = new URLSearchParams({
  where: "1=1",
  outFields: "*",
  outSR: "4326",
  returnGeometry: "true",
  orderByFields: "OBJECTID",
  f: "geojson",
});
const nysLoadQuery = new URLSearchParams({
  where: "POSTED_LOAD_TONS>0",
  outFields: "*",
  outSR: "4326",
  returnGeometry: "true",
  orderByFields: "OBJECTID",
  f: "geojson",
});

export async function fetchAgencySources(): Promise<SourceRefreshRunReport> {
  const refreshed: SourceRefreshRunReport["refreshed"] = [];
  const skipped: SkippedPipelineSource[] = [];
  let manifest = await readRawManifest();

  // NYSDOT statewide clearances
  try {
    const [nysMeta, nysRecords, countText] = await Promise.all([
      download(`${NYSDOT_URL}?f=pjson`, "NYSDOT service metadata"),
      download(`${NYSDOT_URL}/query?${nysQuery}`, "NYSDOT statewide clearances"),
      download(`${NYSDOT_URL}/query?where=1%3D1&returnCountOnly=true&f=json`, "NYSDOT record count"),
    ]);
    const nys = JSON.parse(nysRecords);
    const count = JSON.parse(countText).count;
    if (!Array.isArray(nys.features) || nys.exceededTransferLimit || nys.features.length !== count || count === 0) {
      throw new Error("NYSDOT count mismatch or truncated response; refusing to replace snapshot");
    }
    manifest = await commitRawFiles(manifest, PIPELINE_SOURCE_ID.NY_NYSDOT, {
      "nysdot-metadata.json": nysMeta,
      "nysdot-statewide.geojson": nysRecords,
    });
    manifest.nysdotCount = count;
    refreshed.push(PIPELINE_SOURCE_ID.NY_NYSDOT);
    console.log(`  NYSDOT clearances: ${count} structures`);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    console.error(`  Skipping NYSDOT clearances (keeping last snapshot): ${reason}`);
    skipped.push({ id: PIPELINE_SOURCE_ID.NY_NYSDOT, label: "NYSDOT posted clearances", reason });
  }

  // NYSDOT posted load
  try {
    const nysLoadRecords = await download(`${NYSDOT_LOAD_URL}/query?${nysLoadQuery}`, "NYSDOT posted load");
    const nysLoad = JSON.parse(nysLoadRecords);
    if (!Array.isArray(nysLoad.features) || nysLoad.features.length === 0) {
      throw new Error("NYSDOT posted-load query returned no features");
    }
    manifest = await commitRawFiles(manifest, PIPELINE_SOURCE_ID.NY_NYSDOT_LOAD, {
      "nysdot-posted-load.geojson": nysLoadRecords,
    });
    manifest.nysdotPostedLoadCount = nysLoad.features.length;
    refreshed.push(PIPELINE_SOURCE_ID.NY_NYSDOT_LOAD);
    console.log(`  NYSDOT posted load: ${nysLoad.features.length} bridges`);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    console.error(`  Skipping NYSDOT posted load (keeping last snapshot): ${reason}`);
    skipped.push({ id: PIPELINE_SOURCE_ID.NY_NYSDOT_LOAD, label: "NYSDOT posted load", reason });
  }

  // NYC legacy KML (audit only)
  try {
    const [nycMeta, nycKml] = await Promise.all([
      download("https://data.cityofnewyork.us/api/views/rn6h-i66u.json", "NYC dataset metadata"),
      download(NYC_URL, "NYC low-bridge KML"),
    ]);
    normalizeNyc(nycKml);
    manifest = await commitRawFiles(manifest, PIPELINE_SOURCE_ID.NY_NYC_KML, {
      "nyc-metadata.json": nycMeta,
      "nyc-low-bridges.kml": nycKml,
    });
    refreshed.push(PIPELINE_SOURCE_ID.NY_NYC_KML);
    console.log("  NYC legacy KML snapshot updated");
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    console.error(`  Skipping NYC legacy KML (keeping last snapshot): ${reason}`);
    skipped.push({ id: PIPELINE_SOURCE_ID.NY_NYC_KML, label: "NYC legacy low-bridge KML", reason });
  }

  // CTDOT clearances
  try {
    const [ctdotRecords, ctdotMeta] = await Promise.all([
      downloadCtdot(),
      download(`${CTDOT_URL}?f=pjson`, "CTDOT service metadata"),
    ]);
    const ctdot = JSON.parse(ctdotRecords);
    if (!Array.isArray(ctdot.features) || ctdot.features.length === 0) {
      throw new Error("CTDOT SW posted-clearance query returned no features");
    }
    manifest = await commitRawFiles(manifest, PIPELINE_SOURCE_ID.CT_CTDOT_CLEARANCES, {
      "ctdot-bridges.geojson": ctdotRecords,
      "ctdot-metadata.json": ctdotMeta,
    });
    manifest.ctdotCount = ctdot.features.length;
    refreshed.push(PIPELINE_SOURCE_ID.CT_CTDOT_CLEARANCES);
    console.log(`  CTDOT clearances: ${ctdot.features.length} bridges`);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    console.error(`  Skipping CTDOT clearances (keeping last snapshot): ${reason}`);
    skipped.push({ id: PIPELINE_SOURCE_ID.CT_CTDOT_CLEARANCES, label: "CTDOT posted clearances", reason });
  }

  if (refreshed.length > 0) {
    manifest.retrievedAt = new Date().toISOString();
  }
  await writeRawManifest(manifest);

  return { refreshed, skipped };
}

async function main() {
  const report = await fetchAgencySources();
  console.log(
    `Agency fetch finished: ${report.refreshed.length} refreshed, ${report.skipped.length} skipped (last snapshots kept).`,
  );
  if (report.refreshed.length === 0 && report.skipped.length > 0) {
    console.error("All agency raw snapshots were skipped.");
    process.exitCode = 1;
  }
}

const isDirectRun = process.argv[1]?.replace(/\\/g, "/").endsWith("scripts/fetch-sources.ts");
if (isDirectRun) {
  await main();
}