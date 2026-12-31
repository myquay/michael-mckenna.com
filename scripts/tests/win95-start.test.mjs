import assert from "node:assert/strict";
import test from "node:test";
import { articleLists, categoriesFor } from "../../blog/themes/win95/assets/js/win95/start.mjs";

const articles = Array.from({ length: 8 }, (_, index) => ({ url: "/post-" + index + "/" }));
const storage = () => {
  const values = new Map();
  return { getItem: key => values.get(key), setItem: (key, value) => values.set(key, value) };
};

test("recent articles are unique, most recent first, and limited to six published routes", () => {
  const cache = storage();
  const lists = articleLists(articles, cache);
  articles.forEach(article => lists.visit(article.url));
  lists.visit(articles[4].url);
  lists.visit("/books/");
  assert.deepEqual(articleLists(articles, cache).recent(), [4, 7, 6, 5, 3, 2].map(i => articles[i]));
});

test("favourites persist, toggle off, and exclude unpublished paths", () => {
  const cache = storage();
  const lists = articleLists(articles, cache);
  lists.toggle(articles[0].url);
  lists.toggle(articles[1].url);
  const reopened = articleLists(articles.slice(1), cache);
  assert.deepEqual(reopened.favourites(), [articles[1]]);
  reopened.toggle(articles[1].url);
  assert.deepEqual(articleLists(articles, cache).favourites(), []);
});

test("storage failures leave both menus usable", () => {
  const lists = articleLists(articles, { getItem: () => "invalid JSON" });
  lists.visit(articles[0].url);
  lists.toggle(articles[0].url);
  assert.equal(lists.has(articles[0].url), true);
  assert.deepEqual(lists.recent(), [articles[0]]);
});

test("categories merge equivalent tags without duplicating posts or changing publication order", () => {
  const newest = { tags: ["JSON Patch", "json-patch", "GitHub"] };
  const older = { tags: ["github", "Hugo"] };
  assert.deepEqual(categoriesFor([newest, older]), [
    ["GitHub", [newest, older]], ["Hugo", [older]], ["JSON Patch", [newest]]
  ]);
});

test("clearing reading history keeps saved favourites and allows new visits", () => {
  const cache = storage();
  const lists = articleLists(articles, cache);
  lists.visit(articles[0].url);
  lists.toggle(articles[0].url);
  lists.clearHistory();
  assert.deepEqual(lists.recent(), []);
  const reopened = articleLists(articles, cache);
  assert.deepEqual(reopened.recent(), []);
  assert.deepEqual(reopened.favourites(), [articles[0]]);
  reopened.visit(articles[0].url);
  assert.deepEqual(reopened.recent(), [articles[0]]);
});
