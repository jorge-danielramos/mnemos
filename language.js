import { terms } from "./terms.js";
import { labels, examples } from "./locales.js";
import { samples } from "./model.js";

export const languages = { en: "English", es: "Español", fr: "Français" };
const dictionary = new Map(labels.map(([en, es, fr]) => [en, { en, es, fr }]));
const originals = samples();
export let language = "en";
export function setLanguage(code) {
  language = Object.hasOwn(languages, code) ? code : "en";
}
export function t(key, value) {
  const label = dictionary.get(key)?.[language] ?? key;
  return value === undefined ? label : label.replace("{}", () => String(value));
}
// Bind static text once, before the app inserts any user-authored content.
export function bindLabels(root) {
  const updates = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode,
      key = node.data.trim().replace(/\s+/g, " ");
    if (dictionary.has(key))
      updates.push(() => {
        node.data = t(key);
      });
  }
  for (const element of root.querySelectorAll(
    "[placeholder],[title],[aria-label]",
  )) {
    for (const attr of ["placeholder", "title", "aria-label"]) {
      const key = element.getAttribute(attr);
      if (dictionary.has(key))
        updates.push(() => element.setAttribute(attr, t(key)));
    }
  }
  const refresh = () => updates.forEach((update) => update());
  refresh();
  return refresh;
}
export function originalLanguage(n) {
  return Object.hasOwn(languages, n.language) ? n.language : "en";
}
const normalizeTitle = (value) =>
  value
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[’]/g, "'")
    .replace(/[-\s]+/g, " ");
const glossary = new Map();
for (const [en, es, fr] of [
  ...terms,
  ...originals.map((n, i) => [n.name, examples[i][0], examples[i][2]]),
  ...labels.filter(([name]) =>
    ["Mathematics", "Music", "Physics", "Neuroscience"].includes(name),
  ),
]) {
  const row = { en, es, fr };
  for (const term of Object.values(row))
    glossary.set(normalizeTitle(term), row);
}
export function fieldLanguage(n, field) {
  const original = originalLanguage(n);
  if (field !== "name")
    return Object.hasOwn(languages, n.noteLanguage) ? n.noteLanguage : original;
  const key = normalizeTitle(n.name);
  const row = glossary.get(key);
  if (!row || normalizeTitle(row[original]) === key) return original;
  return (
    Object.keys(row).find((lang) => normalizeTitle(row[lang]) === key) ??
    original
  );
}
function version(n, field, lang) {
  const custom = n.translations?.[lang]?.[field];
  if (typeof custom === "string") return custom;
  if (lang === fieldLanguage(n, field)) return n[field];
  if (field === "name") return glossary.get(normalizeTitle(n.name))?.[lang];
  const source = originals[n.id],
    row = examples[n.id];
  if (
    !Array.isArray(row) ||
    originalLanguage(n) !== "en" ||
    source[field] !== n[field]
  )
    return;
  const text = row[(lang === "es" ? 0 : 2) + (field === "note" ? 1 : 0)];
  return text.replace(
    "{math}",
    () => source.note.match(/\$\$[\s\S]*?\$\$/)?.[0] ?? "",
  );
}
export function needsTranslation(n) {
  return ["name", "note"].some(
    (field) => n[field] && version(n, field, language) === undefined,
  );
}
export function content(n, field, lang = language) {
  return version(n, field, lang) ?? n[field];
}
export function write(n, field, value, lang = language) {
  // The first note can be written in a different language from the title.
  if (
    !n[field] &&
    value &&
    !Object.values(n.translations ?? {}).some(
      (row) => typeof row?.[field] === "string",
    )
  ) {
    if (field === "note") n.noteLanguage = lang;
    else {
      if (n.note && !n.noteLanguage) n.noteLanguage = originalLanguage(n);
      n.language = lang;
    }
  }
  if (
    fieldLanguage(n, field) === lang &&
    typeof n.translations?.[lang]?.[field] !== "string"
  ) {
    n[field] = value;
    for (const code of Object.keys(languages)) {
      if (n.generated?.[code]?.[field] && n.translations?.[code]) {
        delete n.translations[code][field];
        delete n.generated[code][field];
      }
    }
  } else {
    n.translations = {
      ...n.translations,
      [lang]: { ...n.translations?.[lang], [field]: value },
    };
  }
  if (n.generated?.[lang]) delete n.generated[lang][field];
}
export const titleOf = (n) => content(n, "name") || t("Untitled");
export const foldText = (value) =>
  value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
export function matches(n, query) {
  return Object.keys(languages).some((lang) =>
    ["name", "note"].some((field) =>
      foldText(content(n, field, lang)).includes(query),
    ),
  );
}
// Translate prose only. Keep equations, code, URLs and Markdown delimiters intact.
export async function translateText(text, translator) {
  const pieces = text.split(
    /(```[\s\S]*?```|`[^`\n]*`|\$\$[\s\S]*?\$\$|\$[^$\n]+\$|https?:\/\/[^\s)]+|\n+|^\s*(?:#+|[-+>]|\d+\.)\s+|\*+|\[|\]\([^)]*\))/gm,
  );
  for (let i = 0; i < pieces.length; i += 2) {
    const plain = pieces[i].trim();
    if (/\p{L}/u.test(plain)) {
      const result = await translator.translate(plain);
      pieces[i] = pieces[i].replace(plain, () => result);
    }
  }
  return pieces.join("");
}
export async function translateMissing(
  nodes,
  api,
  target = language,
  onChange = () => {},
) {
  const jobs = [];
  for (const n of nodes)
    for (const field of ["name", "note"]) {
      if (n[field] && version(n, field, target) === undefined)
        jobs.push({ n, field, from: fieldLanguage(n, field), text: n[field] });
    }
  if (!jobs.length) return 0;
  let count = 0;
  for (const from of new Set(jobs.map((job) => job.from))) {
    const translator = await api.create({
      sourceLanguage: from,
      targetLanguage: target,
    });
    try {
      for (const job of jobs.filter((j) => j.from === from)) {
        const { n, field, text } = job;
        const valid = () =>
          n[field] === text &&
          fieldLanguage(n, field) === from &&
          version(n, field, target) === undefined;
        if (!valid()) continue;
        const result = await translateText(text, translator);
        if (!valid()) continue;
        write(n, field, result, target);
        n.generated ??= {};
        n.generated[target] ??= {};
        n.generated[target][field] = true;
        count++;
        onChange();
      }
    } finally {
      translator.destroy?.();
    }
  }
  return count;
}
