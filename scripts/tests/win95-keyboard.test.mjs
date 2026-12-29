import assert from "node:assert/strict";
import test from "node:test";
import {
  bindIconNavigation, containDialogTab, moveMenuFocus, navigationTarget
} from "../../blog/themes/win95/assets/js/win95/core/keyboard.mjs";

class Item extends EventTarget {
  constructor(left, top) {
    super();
    this.position = { left, top };
    this.tabIndex = 0;
  }
  classList = { contains: () => false };
  getBoundingClientRect() { return this.position; }
  getClientRects() { return [this.position]; }
  focus() {
    this.focused = true;
    this.dispatchEvent(new Event("focus"));
  }
  scrollIntoView() { this.scrolled = true; }
  press(key, modifiers) {
    const event = Object.assign(new Event("keydown", { cancelable: true }), { key, ...modifiers });
    this.dispatchEvent(event);
    return event.defaultPrevented;
  }
}

test("arrows use physical icon positions, including after moving a shortcut", () => {
  const origin = new Item(10, 10);
  const right = new Item(110, 10);
  const below = new Item(10, 86);
  const items = [below, right, origin];
  assert.equal(navigationTarget(items, origin, "ArrowRight"), right);
  assert.equal(navigationTarget(items, origin, "ArrowDown"), below);
  assert.equal(navigationTarget(items, below, "ArrowUp"), origin);
  right.position.left = -90;
  assert.equal(navigationTarget(items, origin, "ArrowRight"), origin);
  assert.equal(navigationTarget(items, origin, "ArrowLeft"), right);
});

test("wrapped rows maintain one Tab stop and follow current sort order", () => {
  const items = [new Item(0, 0), new Item(0, 64), new Item(0, 110)];
  let selected;
  bindIconNavigation(items, (item) => { selected = item; });
  assert.deepEqual(items.map((item) => item.tabIndex), [0, -1, -1]);
  assert.equal(items[0].press("ArrowDown"), true);
  assert.equal(selected, items[1]);
  assert.equal(selected.scrolled, true);
  assert.deepEqual(items.map((item) => item.tabIndex), [-1, 0, -1]);
  items.reverse();
  selected.press("Home");
  assert.equal(selected, items[0]);
  selected.press("End");
  assert.equal(selected, items[2]);
});

test("native navigation, activation and modified keys remain available", () => {
  const item = new Item(0, 0);
  bindIconNavigation([item], () => assert.fail("unexpected selection"));
  for (const key of ["Enter", " ", "Tab", "Escape", "F3"]) assert.equal(item.press(key), false);
  for (const modifier of ["altKey", "ctrlKey", "metaKey", "shiftKey", "isComposing"]) {
    assert.equal(item.press("ArrowLeft", { [modifier]: true }), false);
  }
});

test("dialog focus wraps in both directions, skipping hidden and disabled controls", () => {
  const [first, hidden, disabled, last] = Array.from({ length: 4 }, () => new Item(0, 0));
  hidden.getClientRects = () => [];
  disabled.disabled = true;
  const dialog = { querySelectorAll: () => [first, hidden, disabled, last] };
  containDialogTab({ target: first, shiftKey: true, preventDefault() {} }, dialog);
  assert.equal(last.focused, true);
  containDialogTab({ target: last, preventDefault() {} }, dialog);
  assert.equal(first.focused, true);
  containDialogTab({ target: first, preventDefault: () => assert.fail("should tab normally") }, dialog);
});

test("menu navigation wraps at either end", () => {
  const items = [new Item(0, 0), new Item(0, 1)];
  moveMenuFocus({ target: items[0], key: "ArrowUp", preventDefault() {} }, items);
  assert.equal(items[1].focused, true);
  moveMenuFocus({ target: items[1], key: "ArrowDown", preventDefault() {} }, items);
  assert.equal(items[0].focused, true);
});
