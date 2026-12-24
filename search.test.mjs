import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { readCompanies, search, refine, distance } from "./search.mjs";
const rows = readCompanies(
  readFileSync(new URL("./companies.csv", import.meta.url), "utf8"),
);
const find = (q, filters, saved) =>
  refine(search(rows, q), filters ?? {}, saved);
test("600 distinct company numbers, retaining duplicate names", () => {
  assert.equal(rows.length, 600);
  assert.equal(new Set(rows.map((c) => c.cin)).size, 600);
  assert.equal(new Set(rows.map((c) => c.name)).size, 424);
  assert.equal(rows.filter((c) => c.old).length, 90);
});
test("current prefix beats an equally good old prefix", () => {
  const hits = find("Manthan");
  assert.equal(hits[0].via, "name");
  assert.ok(hits.some((r) => r.company.old === "Manthan Agro Pvt Ltd"));
});
test("former name and typo both resolve to the current company", () => {
  for (const q of [
    "Everline Foods",
    "EVRLINE foods",
    "Everline Foods Pvt. Ltd.",
  ]) {
    const hit = find(q)[0];
    assert.equal(hit.company.cin, "U91543WB1991PTC100411");
    assert.equal(hit.via, "old");
  }
});
test("exact CIN, case, spaces, transposition and a wrong digit", () => {
  for (const q of [
    "U63241UP2023PTC100000",
    "u63241 up 2023 ptc 100000",
    "U63214UP2023PTC100000",
    "U63241UP2023PTC100009",
    "100000",
  ]) {
    assert.equal(find(q)[0].company.cin, rows[0].cin);
  }
  assert.equal(distance("th", "ht"), 1);
});
test("identically named companies in the same state stay separate", () => {
  const hits = find("Manthan Logsitics", {
    state: "Telangana",
    status: "Active",
  });
  assert.deepEqual(
    hits.map((r) => r.company.cin),
    ["U16488TG1997PTC100685", "U98736TG2000PTC157129"],
  );
  assert.equal(
    find("Manthan Logsitics", { state: "Telangana", status: "Strike Off" })
      .length,
    0,
  );
});
test("suffix variants and punctuation rank both twins first", () => {
  for (const q of [
    "Aarohan Agro Pvt. Ltd.",
    "aarohan agro private limited",
    "aarohan agro pvt ldt",
  ]) {
    assert.deepEqual(
      find(q)
        .slice(0, 2)
        .map((r) => r.company.state),
      ["Maharashtra", "Telangana"],
    );
  }
});
test("blank, nonsense, punctuation, and oversized input", () => {
  assert.equal(find("   ").length, 600);
  for (const q of ["gibberish", "...", "x".repeat(100000), "Manthan unrelated"])
    assert.equal(find(q).length, 0);
});
test("saved subset intersects the search and sorting works", () => {
  assert.equal(
    find("Chandika", { savedOnly: true }, new Set([rows[0].cin])).length,
    1,
  );
  const hits = find("", { sort: "new" });
  assert.ok(
    hits.every((r, i) => !i || hits[i - 1].company.date >= r.company.date),
  );
});
test("all exact CINs rank their own row first", () => {
  for (const row of rows) assert.equal(find(row.cin)[0].company.cin, row.cin);
});
