import assert from "node:assert/strict";
import test from "node:test";
import {
  displaySettings, paintDisplay, readDisplay, schemes, shortcutColour
} from "../../blog/themes/win95/assets/js/win95/core/display.mjs";

test("invalid settings cannot inject styles or select inherited properties", () => {
  for (const value of [null, "", "{", "[]", '{"scheme":"__proto__","desktop":"url(bad)"}']) {
    assert.deepEqual(readDisplay(value), { scheme: "classic", desktop: "#008080", motion: true });
  }
  assert.equal(displaySettings({ scheme: "plum", desktop: "red" }).desktop, schemes.plum.desktop);
});

test("all colour schemes and custom desktop colours survive a storage round trip", () => {
  for (const [scheme, palette] of Object.entries(schemes)) {
    assert.deepEqual(displaySettings({ scheme }), { scheme, desktop: palette.desktop, motion: true });
    assert.deepEqual(readDisplay(JSON.stringify({ scheme, desktop: "#ABCDEF" })), { scheme, desktop: "#abcdef", motion: true });
  }
});

test("shortcut text adapts to the brightness of the solid desktop colour", () => {
  assert.equal(shortcutColour("#008080"), "#fff");
  assert.equal(shortcutColour("#000000"), "#fff");
  assert.equal(shortcutColour("#ffffff"), "#000");
  assert.equal(shortcutColour("#00ff00"), "#000");
});

test("preview changes stay scoped to the preview until applied", () => {
  const surface = () => {
    const values = new Map();
    return { dataset: {}, style: { setProperty: (key, value) => values.set(key, value) }, values };
  };
  const root = surface(), preview = surface();
  paintDisplay(root, displaySettings());
  const next = displaySettings({ scheme: "spruce", desktop: "#eeeeee" });
  paintDisplay(preview, next);
  assert.equal(root.values.get("--color-desktop"), "#008080");
  assert.equal(preview.values.get("--color-desktop"), "#eeeeee");
  assert.equal(preview.values.get("--color-highlight"), schemes.spruce.title);
  assert.equal(preview.values.get("--color-button-face"), schemes.spruce.face);
  paintDisplay(root, next);
  assert.deepEqual(root.values, preview.values);
});
