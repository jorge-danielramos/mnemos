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
test("personal subject names translate offline in all directions, even with a mismatched UI language", () => {
  const n = {
    id: "custom",
    language: "fr",
    name: "Numerical Analysis",
    note: "Mes notes",
  };
  assert.equal(content(n, "name", "fr"), "Analyse numérique");
  assert.equal(content(n, "name", "es"), "Análisis numérico");
  assert.equal(content(n, "name", "en"), "Numerical Analysis");
  assert.ok(matches(n, "analyse numerique"));
  write(n, "name", "Analyse numérique avancée", "fr");
  assert.equal(content(n, "name", "fr"), "Analyse numérique avancée");
  assert.equal(n.name, "Numerical Analysis");
  assert.equal(
    content(
      { ...n, translations: {}, name: "Ecuaciones diferenciales" },
      "name",
      "fr",
    ),
    "Équations différentielles",
  );
});
test("machine translations expire on source edits but manual translations survive", async () => {
  const n = {
    id: "custom",
    name: "Personal term",
    note: "Text",
    language: "en",
  };
  const api = {
    create: async () => ({ translate: async (s) => s.toUpperCase() }),
  };
  await translateMissing([n], api, "es");
  write(n, "note", "Mi versión", "es");
  write(n, "note", "New source", "en");
  write(n, "name", "Other term", "en");
  assert.equal(content(n, "name", "es"), "Other term");
  assert.equal(content(n, "note", "es"), "Mi versión");
});

test("a note started in a different language translates independently from its title", async () => {
  const node = { id: "new", name: "Morning birds", language: "en", note: "" };
  write(node, "note", "Los pájaros cantan.", "es");
  const calls = [];
  const api = {
    create: async ({ sourceLanguage, targetLanguage }) => {
      calls.push(sourceLanguage + targetLanguage);
      return {
        translate: async (text) => targetLanguage + ":" + text,
        destroy: () => calls.push("closed"),
      };
    },
  };
  for (const target of ["en", "fr", "es"])
    await translateMissing([node], api, target);
  assert.deepEqual(calls, [
    "esen",
    "closed",
    "enfr",
    "closed",
    "esfr",
    "closed",
    "enes",
    "closed",
  ]);
  assert.equal(content(node, "note", "es"), "Los pájaros cantan.");
  assert.equal(content(node, "note", "fr"), "fr:Los pájaros cantan.");
  assert.equal(content(node, "name", "es"), "es:Morning birds");
});
test("in-flight translations cannot replace an edit to either the original or the target", async () => {
  const n = {
    id: "personal",
    name: "Quiet forests",
    note: "A walk in the woods.",
  };
  const api = {
    create: async () => ({
      translate: async (text) => {
        if (text === n.name) write(n, "name", "New title", "en");
        else write(n, "note", "Ma promenade", "fr");
        return "Old result";
      },
    }),
  };
  assert.equal(await translateMissing([n], api, "fr"), 0);
  assert.equal(content(n, "name", "fr"), "New title");
  assert.equal(content(n, "note", "fr"), "Ma promenade");
});
