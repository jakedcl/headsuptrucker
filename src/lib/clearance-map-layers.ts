import type { Feature } from "geojson";
import type { ExpressionSpecification, Map as MapInstance } from "maplibre-gl";
import type { ClearanceCollection } from "@/lib/types";
import { formatHeight, getClearanceSeverity, recordLabels, type Severity } from "@/lib/clearance";

/** Map paint tokens — keep in sync with globals.css. */
export const CLEARANCE_COLORS = {
  ink: "#0a0a0a",
  sign: "#f7d117",
  danger: "#c8102e",
  white: "#ffffff",
} as const;

export const CLEARANCE_LAYER_IDS = [
  "clearance-clusters",
  "clearance-cluster-count",
  "clearance-labels",
] as const;

export type ClearanceLayerId = (typeof CLEARANCE_LAYER_IDS)[number];

/** Cluster badge color from aggregated severity counts (matches HTML marker logic). */
export function clusterSeverity(dangerCount: number, cautionCount: number): Severity {
  if (dangerCount > 0) return "danger";
  if (cautionCount > 0) return "caution";
  return "clear";
}

/** Features for the clustered clearances GeoJSON source (height filter + labels). */
export function buildClearanceMapFeatures(
  data: ClearanceCollection,
  height: number,
  showAll: boolean,
): Feature[] {
  return data.features
    .filter(f => showAll || f.properties.postedClearanceInches <= height + 12)
    .map(f => ({
      ...f,
      properties: {
        ...f.properties,
        severity: getClearanceSeverity(f.properties.postedClearanceInches, height),
        displayTitle: recordLabels(f.properties).title,
        heightLabel: formatHeight(f.properties.postedClearanceInches),
      },
    }));
}

/** Data-driven cluster fill — danger wins, then caution. */
export const CLUSTER_CIRCLE_COLOR = [
  "case",
  [">", ["get", "dangerCount"], 0],
  CLEARANCE_COLORS.danger,
  [">", ["get", "cautionCount"], 0],
  CLEARANCE_COLORS.sign,
  CLEARANCE_COLORS.white,
] as ExpressionSpecification;

export const CLUSTER_COUNT_COLOR = [
  "case",
  [">", ["get", "dangerCount"], 0],
  CLEARANCE_COLORS.white,
  CLEARANCE_COLORS.ink,
] as ExpressionSpecification;

export const LABEL_TEXT_COLOR = [
  "match",
  ["get", "severity"],
  "danger",
  CLEARANCE_COLORS.white,
  CLEARANCE_COLORS.ink,
] as ExpressionSpecification;

export const LABEL_HALO_COLOR = [
  "match",
  ["get", "severity"],
  "danger",
  CLEARANCE_COLORS.danger,
  "caution",
  CLEARANCE_COLORS.sign,
  CLEARANCE_COLORS.white,
] as ExpressionSpecification;

const CLUSTER_FILTER = ["has", "point_count"] as ExpressionSpecification;
const POINT_FILTER = ["!", ["has", "point_count"]] as ExpressionSpecification;

/** GeoJSON source + symbol/circle layers for clustered clearance labels. */
export function ensureClearanceLayers(map: MapInstance): void {
  if (map.getSource("clearances")) return;
  map.addSource("clearances", {
    type: "geojson",
    data: { type: "FeatureCollection", features: [] },
    cluster: true,
    clusterMaxZoom: 12,
    clusterRadius: 38,
    clusterProperties: {
      dangerCount: ["+", ["case", ["==", ["get", "severity"], "danger"], 1, 0]],
      cautionCount: ["+", ["case", ["==", ["get", "severity"], "caution"], 1, 0]],
    },
  });

  map.addLayer({
    id: "clearance-clusters",
    type: "circle",
    source: "clearances",
    filter: CLUSTER_FILTER,
    paint: {
      "circle-color": CLUSTER_CIRCLE_COLOR,
      "circle-stroke-color": CLEARANCE_COLORS.ink,
      "circle-stroke-width": 3,
      "circle-stroke-opacity": 1,
      "circle-radius": [
        "step",
        ["get", "point_count"],
        18,
        10,
        22,
        25,
        26,
        50,
        30,
      ],
      "circle-opacity": 1,
    },
  });

  map.addLayer({
    id: "clearance-cluster-count",
    type: "symbol",
    source: "clearances",
    filter: CLUSTER_FILTER,
    layout: {
      "text-field": ["to-string", ["get", "point_count"]],
      "text-font": ["Open Sans Bold", "Arial Unicode MS Bold"],
      "text-size": 13,
      "text-allow-overlap": true,
      "text-ignore-placement": true,
    },
    paint: {
      "text-color": CLUSTER_COUNT_COLOR,
      "text-halo-color": CLEARANCE_COLORS.ink,
      "text-halo-width": 1,
    },
  });

  map.addLayer({
    id: "clearance-labels",
    type: "symbol",
    source: "clearances",
    filter: POINT_FILTER,
    layout: {
      "text-field": ["get", "heightLabel"],
      "text-font": ["Open Sans Bold", "Arial Unicode MS Bold"],
      "text-size": 13,
      "text-anchor": "center",
      "text-allow-overlap": false,
      "text-ignore-placement": false,
      "text-optional": true,
      "text-padding": 4,
      "symbol-sort-key": [
        "match",
        ["get", "severity"],
        "danger",
        0,
        "caution",
        1,
        2,
      ],
    },
    paint: {
      "text-color": LABEL_TEXT_COLOR,
      "text-halo-color": LABEL_HALO_COLOR,
      "text-halo-width": 3,
    },
  });
}