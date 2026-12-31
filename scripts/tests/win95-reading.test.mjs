import assert from "node:assert/strict";
import test from "node:test";
import { readingPositions, capturePosition, restorePosition } from "../../blog/themes/win95/assets/js/win95/core/reading-positions.mjs";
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

test("article positions survive reopening, clear independently and retain the 50 most recent paths", () => {
  let data = "malformed";
  const storage = () => ({ getItem: () => data, setItem: (_, value) => { data = value; } });
  const history = readingPositions(storage);
  assert.equal(history.get("/first/"), null);
  for (let i = 0; i < 50; i++) history.save("/" + i, { ratio: .3 });
  history.save("/0", { ratio: .7 });
  history.save("/last", { ratio: 1 });
  const reopened = readingPositions(storage);
  assert.equal(reopened.get("/1"), null);
  assert.deepEqual(reopened.get("/0"), { ratio: .7 });
  reopened.save("/0", null);
  assert.equal(history.get("/0"), null);
  assert.deepEqual(history.get("/last"), { ratio: 1 });
});

test("positions stay usable if the browser denies access or runs out of quota", () => {
  const denied = () => { throw new Error("unavailable"); };
  for (const storage of [denied, () => ({ getItem: () => "[]", setItem: denied })]) {
    const history = readingPositions(storage);
    history.save("/article/", { ratio: .6 });
    assert.deepEqual(history.get("/article/"), { ratio: .6 });
  }
});

test("reading anchors follow the visible paragraph across line wrapping and fall back to progress", () => {
  let blocks = [{ top: -100, bottom: -10, height: 90 }, { top: -10, bottom: 90, height: 100 }];
  const pane = {
    clientHeight: 400, scrollHeight: 1400, scrollTop: 450,
    getBoundingClientRect: () => ({ top: 10 }),
    querySelectorAll: () => blocks.map(box => ({ getBoundingClientRect: () => box }))
  };
  const point = capturePosition(pane);
  assert.deepEqual(point, { index: 1, offset: .2, ratio: .45 });
  pane.scrollTop = 0;
  blocks[1] = { top: 590, height: 200 };
  restorePosition(pane, point);
  assert.equal(pane.scrollTop, 620);
  blocks = [];
  restorePosition(pane, point);
  assert.equal(pane.scrollTop, 450);
  pane.scrollTop = 1000;
  assert.deepEqual(capturePosition(pane), { ratio: 1 });
  pane.scrollTop = 0;
  assert.equal(capturePosition(pane), null);
});
