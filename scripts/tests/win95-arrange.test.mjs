import assert from "node:assert/strict";
import test from "node:test";
import { arrangeWindows, placeWindow, placeShortcut } from "../../blog/themes/win95/assets/js/win95/core/geometry.mjs";

const viewport = { width: 1201, height: 751 };
const bounds = { x: 118, y: 52, width: 760, height: 520 };
const windows = [{ minWidth: 360, minHeight: 260 }, {}];

test("placement preserves a free position and offsets colliding title bars", () => {
  assert.deepEqual(placeWindow(bounds, [{ ...bounds, state: "minimized" }], viewport), bounds);
  const first = { ...bounds, state: "normal" };
  const second = placeWindow({ ...bounds, x: 124, y: 46 }, [first], viewport);
  assert.deepEqual(second, { ...bounds, x: 144, y: 78 });
  const edge = { ...bounds, x: 441, y: 231, state: "normal" };
  assert.deepEqual(placeWindow({ ...bounds, x: 441, y: 231 }, [edge], viewport), { ...bounds, x: 0, y: 0 });
});

test("cascade keeps title bars staggered and every window inside the work area", () => {
  const layout = arrangeWindows(windows, viewport, "cascade");
  assert.ok(layout[1].x > layout[0].x && layout[1].y > layout[0].y);
  for (const { x, y, width, height } of layout) {
    assert.ok(x + width <= viewport.width && y + height <= viewport.height);
    assert.ok(width >= 360 && height >= 260);
  }
});

test("tile direction determines whether two windows are stacked or side by side", () => {
  assert.deepEqual(arrangeWindows(windows, viewport, "horizontal"), [
    { x: 0, y: 0, width: 1201, height: 375 },
    { x: 0, y: 375, width: 1201, height: 376 }
  ]);
  assert.deepEqual(arrangeWindows(windows, viewport, "vertical"), [
    { x: 0, y: 0, width: 600, height: 751 },
    { x: 600, y: 0, width: 601, height: 751 }
  ]);
});

test("tiling fills uneven rows and columns without overlap and rejects impossible sizes", () => {
  for (const mode of ["horizontal", "vertical"]) {
    const tiles = arrangeWindows([...windows, {}, {}, {}], viewport, mode);
    assert.equal(tiles.length, 5);
    assert.equal(tiles.reduce((area, tile) => area + tile.width * tile.height, 0), viewport.width * viewport.height);
    tiles.forEach((a, i) => {
      for (const b of tiles.slice(i + 1)) {
        assert.ok(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y);
      }
    });
    assert.equal(arrangeWindows(windows, { width: 600, height: 400 }, mode), null);
  }
});

test("desktop positions clamp temporarily without changing saved coordinates", () => {
  const icon = { x: 800, y: 600, width: 82, height: 72 };
  assert.deepEqual(placeShortcut(icon, [], { width: 750, height: 480 }), { x: 662, y: 402 });
  assert.deepEqual(placeShortcut(icon, [], viewport), { x: 800, y: 600 });
});

test("a dropped desktop shortcut takes the nearest available spot without covering a neighbour", () => {
  const first = { x: 0, y: 0, width: 82, height: 72 };
  const second = { ...first, y: 76 };
  assert.deepEqual(placeShortcut(first, [first, second], viewport), { x: 82, y: 0 });
  assert.deepEqual(placeShortcut({ ...first, x: 90, y: 41 }, [first, second], viewport), { x: 90, y: 41 });
});
