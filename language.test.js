import { test } from "node:test";
import assert from "node:assert/strict";
import { samples, validate } from "./model.js";
import {
  content,
  write,
  translateMissing,
  foldText,
  matches,
  setLanguage,
  t,
} from "./language.js";
import { labels } from "./locales.js";
test("every label and example has both translations, preserving math", () => {
  for (const row of labels) assert.ok(row.length === 3 && row.every(Boolean));
  for (const lang of ["es", "fr"]) {
    setLanguage(lang);
    for (const n of samples()) {
      assert.ok(content(n, "name"));
      assert.notEqual(content(n, "note"), n.note);
      assert.deepEqual(
        content(n, "note").match(/\$\$[^]*?\$\$/g),
        n.note.match(/\$\$[^]*?\$\$/g),
      );
    }
  }
  assert.equal(t("Knowledge map"), "Carte des connaissances");
  assert.ok(matches(samples()[6], foldText("algebre")));
});
test("manual translations survive export and never replace originals", () => {
  const n = samples()[0];
  write(n, "name", "Mi modelo", "es");
  const copy = validate(
    JSON.parse(JSON.stringify(samples().map((x) => (x.id === n.id ? n : x)))),
  )[0];
  assert.equal(content(copy, "name", "es"), "Mi modelo");
  assert.equal(content(copy, "name", "en"), "Machine learning");
  assert.equal(content(copy, "name", "fr"), "Apprentissage automatique");
});
test("translator skips existing versions and preserves math and code", async () => {
  const n = {
    id: "custom",
    name: "Example",
    note: "**Hello** $x+1$ and `fn()`",
  };
  write(n, "name", "Ejemplo", "es");
  const api = {
    create: async () => ({ translate: async (str) => str.toUpperCase() }),
  };
  assert.equal(await translateMissing([n], api, "es"), 1);
  assert.equal(content(n, "name", "es"), "Ejemplo");
  assert.equal(content(n, "note", "es"), "**HELLO** $x+1$ AND `fn()`");
  assert.equal(await translateMissing([n], api, "es"), 0);
  assert.equal(n.name, "Example");
});
