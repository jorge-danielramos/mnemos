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
function version(n, field, lang) {
  if (lang === originalLanguage(n)) return n[field];
  const custom = n.translations?.[lang]?.[field];
  if (typeof custom === "string") return custom;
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
  if (originalLanguage(n) === lang) n[field] = value;
  else {
    n.translations = {
      ...n.translations,
      [lang]: { ...n.translations?.[lang], [field]: value },
    };
  }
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
export async function translateMissing(nodes, api, target = language) {
  const jobs = [];
  for (const n of nodes)
    for (const field of ["name", "note"]) {
      if (n[field] && version(n, field, target) === undefined)
        jobs.push({ n, field, from: originalLanguage(n), text: n[field] });
    }
  if (!jobs.length) return 0;
  const translators = new Map();
  try {
    for (const from of new Set(jobs.map((j) => j.from))) {
      translators.set(
        from,
        api.create({ sourceLanguage: from, targetLanguage: target }),
      );
    }
    await Promise.all(translators.values());
    for (const job of jobs)
      job.result = await translateText(
        job.text,
        await translators.get(job.from),
      );
    let count = 0;
    for (const { n, field, text, result } of jobs) {
      if (n[field] === text && version(n, field, target) === undefined) {
        write(n, field, result, target);
        count++;
      }
    }
    return count;
  } finally {
    for (const pending of translators.values())
      pending.then(
        (x) => x.destroy?.(),
        () => {},
      );
  }
}
