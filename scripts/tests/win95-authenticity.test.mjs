import assert from "node:assert/strict";
import test from "node:test";
import { systemCommands, adjustBounds } from "../../blog/themes/win95/assets/js/win95/window-commands.mjs";
import { soundSettings } from "../../blog/themes/win95/assets/js/win95/effects.mjs";
import { readDisplay } from "../../blog/themes/win95/assets/js/win95/core/display.mjs";
import { beginBusy, finishBusy } from "../../blog/themes/win95/assets/js/win95/busy.mjs";

const enabled = (state, compact = false, capabilities = {}) =>
  systemCommands({ state, capabilities }, compact, () => {})
    .filter(item => item && !item.disabled).map(item => item.label);

test("system menu follows window state, capabilities and compact layout", () => {
  assert.deepEqual(enabled("normal"), ["Move", "Size", "Minimize", "Maximize", "Close"]);
  assert.deepEqual(enabled("maximized"), ["Restore", "Minimize", "Close"]);
  assert.deepEqual(enabled("minimized"), ["Restore", "Maximize", "Close"]);
  assert.deepEqual(enabled("normal", true), ["Minimize", "Close"]);
  assert.deepEqual(enabled("normal", false, { fixedSize: true, maximize: false, minimize: false }), ["Move", "Close"]);
});

test("enabled window commands have unique working access keys", () => {
  const calls = [];
  const commands = systemCommands({ state: "normal" }, false, action => calls.push(action)).filter(Boolean);
  assert.equal(new Set(commands.map(action => action.key)).size, commands.length);
  for (const command of commands) {
    assert.ok(command.label.toLowerCase().includes(command.key));
    if (!command.disabled) command.run();
  }
  assert.deepEqual(calls, enabled("normal"));
});

test("keyboard window adjustments stay within the work area and preserve the original bounds", () => {
  const start = Object.freeze({ x: 3, y: 10, width: 360, height: 260 });
  const change = (action, key, step = 8) => adjustBounds(start, action, key, step,
    { width: 360, height: 260 }, { width: 640, height: 400 });
  assert.equal(change("Move", "ArrowLeft").x, 0);
  assert.equal(change("Move", "ArrowRight", 1).x, 4);
  assert.equal(change("Move", "ArrowDown", 500).y, 140);
  assert.deepEqual(change("Size", "ArrowUp"), start);
  assert.equal(change("Size", "ArrowRight", 500).width, 637);
});

test("audio requires explicit unmuting and preserves zero volume", () => {
  for (const raw of [null, "invalid", "{}", '{"muted":"false"}']) {
    assert.deepEqual(soundSettings(raw), { muted: true, volume: 30 });
  }
  assert.deepEqual(soundSettings('{"muted":false,"volume":0}'), { muted: false, volume: 0 });
  assert.deepEqual(soundSettings('{"muted":true,"volume":71}'), { muted: true, volume: 71 });
  assert.equal(soundSettings('{"volume":140}').volume, 30);
});

test("existing display preferences support disabling window animation", () => {
  assert.equal(readDisplay('{"scheme":"spruce"}').motion, true);
  assert.equal(readDisplay('{"scheme":"spruce","motion":false}').motion, false);
});

test("superseded and cancelled requests only clear their own busy state", t => {
  const surface = () => ({
    classList: { remove() {} },
    setAttribute(key, value) { this[key] = value; },
    removeAttribute(key) { delete this[key]; }
  });
  const a = surface(), b = surface();
  globalThis.document = { createElement: () => ({ setAttribute() {}, remove() {} }) };
  t.after(() => {
    finishBusy(a);
    finishBusy(b);
    delete globalThis.document;
  });
  const first = beginBusy(a, "First");
  const second = beginBusy(b, "Second");
  const newer = beginBusy(a, "Newer");
  first();
  assert.equal(a["aria-busy"], "true");
  finishBusy(a);
  newer();
  assert.equal(a["aria-busy"], undefined);
  assert.equal(b["aria-busy"], "true");
  second();
  assert.equal(b["aria-busy"], undefined);
});
