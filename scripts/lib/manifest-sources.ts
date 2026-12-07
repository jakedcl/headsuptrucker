import { readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import type { PipelineSourceId } from "./pipeline-sources";

export type RawManifest = {
  retrievedAt?: string;
  hashes?: Record<string, string>;
  sourceLastUpdated?: Partial<Record<PipelineSourceId, string>>;
  [key: string]: unknown;
};

const MANIFEST_PATH = "data/raw/manifest.json";

export async function readRawManifest(): Promise<RawManifest> {
  try {
    return JSON.parse(await readFile(MANIFEST_PATH, "utf8")) as RawManifest;
  } catch {
    return { hashes: {}, sourceLastUpdated: {} };
  }
}

export async function writeRawManifest(manifest: RawManifest): Promise<void> {
  await writeFile(MANIFEST_PATH, `${JSON.stringify(manifest, null, 2)}\n`);
}

export function sha256(contents: string): string {
  return createHash("sha256").update(contents).digest("hex");
}

export async function markPipelineSourceUpdated(sourceId: PipelineSourceId): Promise<void> {
  const manifest = await readRawManifest();
  manifest.sourceLastUpdated = { ...(manifest.sourceLastUpdated || {}) };
  manifest.sourceLastUpdated[sourceId] = new Date().toISOString();
  await writeRawManifest(manifest);
}

export async function commitRawFiles(
  manifest: RawManifest,
  sourceId: PipelineSourceId,
  files: Record<string, string>,
): Promise<RawManifest> {
  const now = new Date().toISOString();
  manifest.hashes = { ...(manifest.hashes || {}) };
  manifest.sourceLastUpdated = { ...(manifest.sourceLastUpdated || {}) };

  for (const [name, contents] of Object.entries(files)) {
    await writeFile(`data/raw/${name}`, contents);
    manifest.hashes[name] = sha256(contents);
  }

  manifest.sourceLastUpdated[sourceId] = now;
  if (!manifest.retrievedAt) manifest.retrievedAt = now;
  return manifest;
}