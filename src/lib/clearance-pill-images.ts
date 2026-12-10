import type { Map as MapInstance } from "maplibre-gl";
import type { Severity } from "@/lib/clearance";
import { CLEARANCE_COLORS } from "@/lib/clearance-map-layers";

export const CLEARANCE_PILL_IMAGE_IDS: Record<Severity, string> = {
  danger: "clearance-pill-danger",
  caution: "clearance-pill-caution",
  clear: "clearance-pill-clear",
};

/** Stretch zones for a CSS 54×30 pill at a given device pixel ratio. */
export function stretchablePillLayout(pixelRatio: number) {
  const dpr = Math.max(1, Math.min(pixelRatio, 3));
  const width = Math.round(54 * dpr);
  const height = Math.round(30 * dpr);
  const radius = Math.round(6 * dpr);
  const border = Math.round(3 * dpr);
  const cap = radius + border;
  return {
    width,
    height,
    radius,
    border,
    stretchX: [[cap, width - cap]] as [number, number][],
    stretchY: [[border, height - border]] as [number, number][],
    content: [cap, border, width - cap, height - border] as [number, number, number, number],
    pixelRatio: dpr,
  };
}

function pillFill(severity: Severity): string {
  if (severity === "danger") return CLEARANCE_COLORS.danger;
  if (severity === "caution") return CLEARANCE_COLORS.sign;
  return CLEARANCE_COLORS.white;
}

function drawRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

function renderPillImageData(severity: Severity, pixelRatio: number): {
  width: number;
  height: number;
  data: Uint8ClampedArray;
  stretchX: [number, number][];
  stretchY: [number, number][];
  content: [number, number, number, number];
  pixelRatio: number;
} {
  const layout = stretchablePillLayout(pixelRatio);
  const canvas = document.createElement("canvas");
  canvas.width = layout.width;
  canvas.height = layout.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2D canvas unavailable for clearance pill images");

  ctx.clearRect(0, 0, layout.width, layout.height);
  const inset = layout.border / 2;
  drawRoundRect(
    ctx,
    inset,
    inset,
    layout.width - layout.border,
    layout.height - layout.border,
    layout.radius,
  );
  ctx.fillStyle = pillFill(severity);
  ctx.fill();
  ctx.strokeStyle = CLEARANCE_COLORS.ink;
  ctx.lineWidth = layout.border;
  ctx.stroke();

  const image = ctx.getImageData(0, 0, layout.width, layout.height);
  return {
    width: layout.width,
    height: layout.height,
    data: image.data,
    stretchX: layout.stretchX,
    stretchY: layout.stretchY,
    content: layout.content,
    pixelRatio: layout.pixelRatio,
  };
}

/** Register stretchable rounded-rect pill sprites for each verdict color. */
export function registerClearancePillImages(map: MapInstance): void {
  const dpr = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;
  for (const severity of ["danger", "caution", "clear"] as const) {
    const id = CLEARANCE_PILL_IMAGE_IDS[severity];
    if (map.hasImage(id)) continue;
    const rendered = renderPillImageData(severity, dpr);
    map.addImage(
      id,
      { width: rendered.width, height: rendered.height, data: rendered.data },
      {
        pixelRatio: rendered.pixelRatio,
        stretchX: rendered.stretchX,
        stretchY: rendered.stretchY,
        content: rendered.content,
      },
    );
  }
}