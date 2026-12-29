import assert from "node:assert/strict";
import test from "node:test";
import { findFiles } from "../../blog/themes/win95/assets/js/win95/find.mjs";

const entries = [
  { title: "Postscript", folder: "Notes", type: "Note", date: "2025-01-01", text: "Posts on .NET 8 [C#]" },
  { title: "Writing posts", folder: "Posts", type: "Post", date: "2022-01-01", text: "A tutorial" },
  { title: "Posts", folder: "Desktop", type: "Folder", date: "", text: "" },
  { title: "Technical article", folder: "Posts", type: "Post", date: "2026-01-01", text: "Writing better posts" },
  { title: "Reading list", folder: "Books", type: "Book review", date: "2023-04-01", text: "Terry Pratchett" }
];

const search = (query, filters) => findFiles(entries, { query, ...filters }).map((entry) => entry.title);

test("exact title precedes partial titles, then text, with newer matches first", () => {
  assert.deepEqual(search("POSTS"), ["Posts", "Postscript", "Writing posts", "Technical article"]);
  assert.deepEqual(search("posts", { contents: false }), ["Posts", "Postscript", "Writing posts"]);
});

test("matches literal programming terms, book authors and words across fields", () => {
  assert.deepEqual(search(" [C#]  .NET "), ["Postscript"]);
  assert.deepEqual(search("Pratchett reading"), ["Reading list"]);
  assert.deepEqual(search(".*"), []);
  assert.deepEqual(search("missing"), []);
});

test("advanced settings respect phrases and case", () => {
  assert.deepEqual(search("writing posts", { exact: true }), ["Writing posts"]);
  assert.deepEqual(search("writing posts", { matchCase: true }), []);
  assert.deepEqual(search("Writing posts"), ["Writing posts", "Technical article"]);
});

test("empty queries support browsing and combining folder and type filters", () => {
  assert.equal(search("").length, entries.length);
  assert.deepEqual(search("", { type: "Folder" }), ["Posts"]);
  assert.deepEqual(search("posts", { folder: "Posts", type: "Post" }), ["Writing posts", "Technical article"]);
  assert.deepEqual(search("", { folder: "Posts", type: "Note" }), []);
});

test("date bounds are inclusive and undated entries only match unrestricted dates", () => {
  assert.deepEqual(search("", { from: "2023-04-01", to: "2025-01-01" }), ["Postscript", "Reading list"]);
  assert.deepEqual(search("", { from: "2026-01-01" }), ["Technical article"]);
  assert.deepEqual(search("", { to: "2022-01-01" }), ["Writing posts"]);
});
