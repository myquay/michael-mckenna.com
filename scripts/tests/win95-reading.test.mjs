import assert from "node:assert/strict";
import test from "node:test";
import { textSize, readingProgress, selectedText } from "../../blog/themes/win95/assets/js/win95/reading.mjs";

test("text size restores allowed percentages, resets and ignores invalid storage", () => {
  assert.equal(textSize("125"), 125);
  assert.equal(textSize(175, "reset"), 100);
  for (const value of [null, "", "auto", "150px", -1, 999]) assert.equal(textSize(value), 100);
});

test("text size steps are reversible and bounded", () => {
  let value = 80;
  for (const next of [90, 100, 110, 125, 150, 175, 200]) {
    assert.equal(textSize(value, "larger"), next);
    assert.equal(textSize(next, "smaller"), value);
    value = next;
  }
  assert.equal(textSize(80, "smaller"), 80);
  assert.equal(textSize(200, "larger"), 200);
});

test("each reading pane measures its scrollable distance independently", () => {
  assert.equal(readingProgress(0, 1200, 400), 0);
  assert.equal(readingProgress(400, 1200, 400), 50);
  assert.equal(readingProgress(400, 1200, 700), 80);
  assert.equal(readingProgress(400, 1200, 800), 100);
});

test("progress handles short articles, fractional scroll and overscroll", () => {
  assert.equal(readingProgress(0, 300, 400), 100);
  assert.equal(readingProgress(-20, 900, 400), 0);
  assert.equal(readingProgress(499, 900, 400), 99);
  assert.equal(readingProgress(499.7, 900, 400), 100);
  assert.equal(readingProgress(600, 900, 400), 100);
});

test("Copy only accepts text selected within the current article", () => {
  const content = { contains: node => ["heading", "paragraph"].includes(node) };
  const selection = { anchorNode: "paragraph", focusNode: "heading", toString: () => "Article text" };
  assert.equal(selectedText(content, selection), "Article text");
  assert.equal(selectedText(content, { ...selection, anchorNode: "other window" }), "");
  assert.equal(selectedText(content, { ...selection, focusNode: "toolbar" }), "");
  assert.equal(selectedText(content, { ...selection, isCollapsed: true }), "");
  assert.equal(selectedText(content, null), "");
});
