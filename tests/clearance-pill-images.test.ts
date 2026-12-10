import { test } from "node:test";
import assert from "node:assert/strict";
import { stretchablePillLayout } from "../src/lib/clearance-pill-images";

test("stretchablePillLayout keeps stretch bands inside the bitmap", () => {
  const layout = stretchablePillLayout(2);
  assert.equal(layout.width, 108);
  assert.equal(layout.height, 60);
  const [x0, x1] = layout.stretchX[0];
  assert.ok(x0 > 0 && x1 < layout.width && x0 < x1);
  const [y0, y1] = layout.stretchY[0];
  assert.ok(y0 >= 0 && y1 <= layout.height && y0 < y1);
  const [cx0, cy0, cx1, cy1] = layout.content;
  assert.ok(cx0 >= x0 && cx1 <= x1);
  assert.ok(cy0 >= y0 && cy1 <= y1);
});