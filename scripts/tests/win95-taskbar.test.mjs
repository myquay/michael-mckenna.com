import assert from "node:assert/strict";
import test from "node:test";
import { applyLayout, planLayout, undoLayout, taskbarPreferences } from "../../blog/themes/win95/assets/js/win95/taskbar.mjs";

const viewport = { width: 1024, height: 738 };
const makeWindow = (id, z, capabilities = {}) => ({
  id, z, capabilities, state: "normal", previousState: "minimized",
  x: 55, y: 34, width: 410, height: 320, restoreBounds: { x: 55, y: 34, width: 410, height: 320 }
});

test("Minimize All includes fixed windows and undo skips closed and unrelated tasks", () => {
  const a = makeWindow("a", 1, { move: false, fixedSize: true });
  const b = makeWindow("b", 2);
  b.state = "maximized";
  const c = makeWindow("c", 3, { minimize: false });
  const closed = makeWindow("closed", 4);
  const earlier = { ...makeWindow("earlier", 5), state: "minimized" };
  const before = structuredClone([a, b, c, earlier]);
  const saved = applyLayout(planLayout("minimize", [a, b, c, closed], viewport), "b");
  assert.equal(saved.label, "Minimize All");
  assert.deepEqual([a.state, b.state, c.state], ["minimized", "minimized", "normal"]);
  assert.equal(b.previousState, "maximized");
  const newTask = makeWindow("newTask", 6);
  const windows = { a, b, c, earlier, newTask };
  assert.equal(undoLayout(saved, windows), "b");
  assert.deepEqual([a, b, c, earlier], before);
  assert.equal(windows.closed, undefined);
  assert.deepEqual(newTask, makeWindow("newTask", 6));
});

for (const mode of ["horizontal", "vertical", "cascade"]) {
  test(mode + " restores original bounds, maximization and stacking order", () => {
    const a = makeWindow("a", 1);
    const b = { ...makeWindow("b", 2), state: "maximized" };
    const fixed = makeWindow("fixed", 3, { fixedSize: true });
    const before = structuredClone([a, b, fixed]);
    assert.equal(planLayout(mode, [a, fixed], viewport), null);
    const saved = applyLayout(planLayout(mode, [a, b, fixed], viewport), "b");
    assert.equal(saved.label, mode === "cascade" ? "Cascade" : "Tile");
    assert.equal(b.state, "normal");
    assert.equal(saved.windows.has("fixed"), false);
    a.z = 7;
    undoLayout(saved, { a, b, fixed });
    assert.deepEqual([a, b, fixed], before);
  });
}

test("invalid taskbar preferences retain usable defaults", () => {
  const defaults = { onTop: true, autoHide: false, clock: true, smallIcons: false };
  assert.deepEqual(taskbarPreferences("invalid"), defaults);
  assert.deepEqual(taskbarPreferences('{"autoHide":"false","clock":false,"extra":1}'), { ...defaults, clock: false });
});
