import test from "node:test";
import assert from "node:assert/strict";
import { samples, validate, linked, prune } from "./model.js";
test("backup round trip preserves notes, strokes and edges", () => {
  const data = samples();
  data[0].strokes = [
    {
      color: "#ffffff",
      points: [
        [0, 4],
        [5, 2],
      ],
    },
  ];
  assert.deepEqual(validate(JSON.parse(JSON.stringify(data))), data);
  assert.ok(linked(data[1], data[0]));
});
test("deleting a node removes incoming links", () => {
  const next = prune(samples(), (n) => n.id !== "1");
  assert.equal(validate(next).length, 25);
  assert.ok(!next[0].links.includes("1"));
});
test("invalid backups cannot replace the current map", () => {
  const data = samples();
  assert.throws(() => validate([...data, data[0]]));
  data[1].links.push("missing");
  assert.throws(() => validate(data));
});
import { normalizeParents, visibleNodes, reveal } from "./model.js";
test("folding leaves other branches visible and search reveals ancestors", () => {
  const nodes = normalizeParents(samples());
  nodes[0].folded = true;
  assert.equal(visibleNodes(nodes, "Computing").length, 1);
  assert.equal(visibleNodes(nodes, "Music").length, 5);
  reveal(nodes, nodes[2]);
  assert.equal(visibleNodes(nodes, "").length, 26);
});
test("deleting a collapsed parent keeps its children as independent concepts", () => {
  const nodes = normalizeParents(samples());
  nodes[0].folded = true;
  const rest = normalizeParents(prune(nodes, (n) => n !== nodes[0]));
  assert.equal(rest[0].parent, null);
  assert.equal(visibleNodes(rest, "").length, 25);
});
test("a malformed parent cycle cannot hang the map", () => {
  const nodes = normalizeParents(samples());
  nodes[0].parent = "1";
  normalizeParents(nodes);
  assert.equal(visibleNodes(nodes, "").length, 26);
});
