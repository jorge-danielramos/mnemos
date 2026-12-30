import { translator } from "./translator.js";
import { deviceSync } from "./device-sync.js";
import {
  language,
  languages,
  setLanguage,
  t,
  bindLabels,
  content,
  write,
  titleOf,
  foldText,
  matches,
  translateMissing,
  needsTranslation,
} from "./language.js";
import "./style.css";
import "katex/dist/katex.min.css";
import katex from "katex";
import { marked } from "marked";
import purify from "dompurify";
import {
  createIcons,
  Orbit,
  Search,
  Database,
  Plus,
  Minus,
  Scan,
  Maximize2,
  Trash2,
  X,
  Undo2,
} from "lucide";
import {
  subjects,
  samples,
  validate,
  linked,
  prune,
  normalizeParents,
  relationship,
  canParent,
  setRelationship,
  visibleNodes,
  reveal,
} from "./model.js";
import { graph } from "./graph.js";
import { setupCloud } from "./sync.js";
try {
  setLanguage(localStorage.getItem("mnemos-language"));
} catch {
  setLanguage("en");
}
const applyLabels = bindLabels(document.body);
createIcons({
  icons: {
    Orbit,
    Search,
    Database,
    Plus,
    Minus,
    Scan,
    Maximize2,
    Trash2,
    X,
    Undo2,
  },
});
const $ = (id) => document.getElementById(id),
  panel = document.querySelector("aside"),
  article = document.querySelector("article"),
  source = document.querySelector("textarea"),
  dialog = document.querySelector("dialog");
const hosted = document.documentElement.hasAttribute("data-private-map");
let device;
const key = "mnemos-v1";
function initialNodes() {
  if (hosted) return samples();
  try {
    return validate(
      JSON.parse(localStorage.getItem(key) ?? "null") ?? samples(),
    );
  } catch {
    alert(t("Cannot read this backup."));
    return samples();
  }
}

let nodes = initialNodes(),
  current,
  filter = "";
const children = (n) => nodes.filter((other) => other.parent === n.id);
function toggle(n) {
  n.folded = !n.folded;
  if (current && !visibleNodes(nodes, filter).includes(current)) close();
  save();
}
const compact = matchMedia("(max-width:760px)");
function updatePlaceholder() {
  $("search").placeholder = compact.matches
    ? t("Search")
    : t("Search concepts…");
}
compact.addEventListener("change", updatePlaceholder);
function localize() {
  document.documentElement.lang = language;
  document.title = "Mnemos · " + t("Knowledge map");
  $("language").value = language;
  applyLabels();
  updatePlaceholder();

  for (const opt of $("group").options) opt.textContent = t(opt.value);
  for (const pen of $("pens").querySelectorAll("[data-ink]"))
    pen.title = t("Pen") + " " + pen.dataset.ink;
  $("translationStatus").textContent = translating ? t("Translating…") : "";
  if (current) {
    $("name").value = content(current, "name");
    source.value = content(current, "note");
    tab(document.querySelector("nav .active").id);
  }
  refresh();
}
$("language").onchange = (e) => {
  setLanguage(e.target.value);
  try {
    localStorage.setItem("mnemos-language", language);
  } catch {}
  localize();
  if (search.value) search.oninput();
  scheduleTranslation(0);
};
let translationTimer,
  translating = false,
  queued = false;
function scheduleTranslation(delay = 1500) {
  clearTimeout(translationTimer);
  translationTimer = setTimeout(runTranslation, delay);
}
window.addEventListener("online", () => scheduleTranslation(0));
$("translate").onclick = () => scheduleTranslation(0);
function updateTranslationFields() {
  if (!current) return;
  for (const [input, field] of [
    [$("name"), "name"],
    [source, "note"],
  ]) {
    const text = content(current, field);
    if (input !== document.activeElement && input.value !== text)
      input.value = text;
  }
  if (!article.hidden) preview();
  if (!$("connections").hidden) tab("links");
}
for (const input of [$("name"), source])
  input.addEventListener("blur", updateTranslationFields);
async function runTranslation() {
  if (translating) {
    queued = true;
    return;
  }
  translating = true;
  const start = nodes,
    status = $("translationStatus");
  $("translate").disabled = true;
  status.textContent = t("Translating…");
  let changed = false,
    failed = false;
  try {
    // Prioritize the visible language, then prepare both other views.
    for (const target of new Set([language, ...Object.keys(languages)])) {
      if (nodes !== start) break;
      let updated = false;
      try {
        await translateMissing(start, translator, target, () => {
          updated = true;
        });
      } catch {
        failed = true;
      }
      if (updated && nodes === start) {
        changed = true;
        save(true);
        if (target === language) updateTranslationFields();
        if (search.value && document.activeElement === search) search.oninput();
      }
    }
    status.textContent = t(
      failed
        ? "Translation incomplete. Check your connection and try again."
        : changed
          ? "Done"
          : "No missing translations.",
    );
  } finally {
    translating = false;
    $("translate").disabled = false;
    if (queued) {
      queued = false;
      scheduleTranslation(0);
    }
  }
}
const edgeDialog = $("edgeDialog");
$("cancelEdge").onclick = () => edgeDialog.close();
function chooseEdge(a, b) {
  const choices = $("edgeChoices");
  choices.replaceChildren();
  const existing = relationship(a, b);
  function apply(kind) {
    if (!setRelationship(nodes, a, b, kind)) return;
    edgeDialog.close();
    save();
    if (current && $("links").classList.contains("active")) tab("links");
  }
  for (const kind of ["forward", "reverse", "related"]) {
    const [from, to] = kind === "reverse" ? [b, a] : [a, b];
    const directed = kind !== "related";
    const option = button(choices, "", () => apply(kind));
    option.dataset.kind = kind;
    option.setAttribute("aria-pressed", String(kind === existing));
    const label = document.createElement("small");
    label.textContent =
      (directed ? t("Parent → Child") : t("Related")) +
      (kind === existing ? " · " + t("Current") : "");
    const pair = document.createElement("span");
    const symbol = document.createElement("em");
    symbol.textContent = directed ? "→" : "—";
    pair.append(titleOf(from), symbol, titleOf(to));
    option.append(label, pair);
    if (!directed) continue;
    const previous = nodes.find((n) => n.id === to.parent);
    const hint = document.createElement("small");
    if (!canParent(nodes, from, to)) {
      option.disabled = true;
      hint.textContent = t("This would create a cycle.");
    } else if (previous && previous !== from) {
      hint.textContent = t(
        "Previous parent becomes related: {}",
        titleOf(previous),
      );
    }
    if (hint.textContent) option.append(hint);
  }
  $("unlinkEdge").hidden = existing === "none";
  $("unlinkEdge").onclick = () => apply("none");
  edgeDialog.showModal();
}
const map = graph(
  $("map"),
  open,
  save,
  $("branch"),
  toggle,
  $("connector"),
  chooseEdge,
);
$("foldAll").onclick = () => {
  const parents = nodes.filter(
    (n) => (!filter || n.group === filter) && children(n).length,
  );
  const fold = parents.some((n) => !n.folded);
  for (const n of parents) n.folded = fold;
  if (fold) close();
  save();
};
$("fold").onclick = () => toggle(current);
$("child").onclick = () => $("add").click();

function button(parent, text, action, color) {
  const b = document.createElement("button");
  b.textContent = text;
  b.onclick = action;
  if (color) {
    const dot = document.createElement("b");
    dot.style.setProperty("--color", color);
    b.prepend(dot);
  }
  parent.append(b);
  return b;
}
function refresh() {
  $("missing").hidden = !current || !needsTranslation(current);

  normalizeParents(nodes);
  const parents = new Set(
    nodes.map((n) => n.parent).filter((id) => id != null),
  );
  const active = nodes.filter(
    (n) => parents.has(n.id) && (!filter || n.group === filter),
  );
  $("foldAll").hidden = !active.length;
  $("foldAll").textContent = active.some((n) => !n.folded)
    ? t("Collapse all")
    : t("Expand all");
  $("fold").hidden = !current || !parents.has(current.id);
  if (current)
    $("fold").textContent =
      (current.folded ? t("Show") : t("Hide")) +
      " (" +
      children(current).length +
      ")";
  const visible = visibleNodes(nodes, filter),
    ids = new Set(visible.map((n) => n.id));
  const count = visible.reduce(
    (sum, n) => sum + n.links.filter((id) => ids.has(id)).length,
    0,
  );
  $("stats").textContent =
    visible.length +
    " " +
    t(visible.length === 1 ? "concept" : "concepts") +
    "　·　" +
    count +
    " " +
    t(count === 1 ? "connection" : "connections");
  $("legend").replaceChildren();
  for (const label of ["", ...new Set(nodes.map((n) => n.group))]) {
    button(
      $("legend"),
      t(label || "All"),
      () => {
        filter = label;
        map.reset();
        refresh();
      },
      subjects[label],
    ).classList.toggle("active", label === filter);
  }
  map.update(visible, current, parents);
}
function save(automatic = false) {
  normalizeParents(nodes);
  if (device) {
    device.changed(automatic);
    refresh();
    return;
  }
  try {
    localStorage.setItem(key, JSON.stringify(nodes));
    $("status").textContent = t("Local");
  } catch {
    $("status").textContent = t("Unsaved");
    alert(t("Browser storage is full. Export your map before leaving."));
  }
  refresh();
}
function replace(data) {
  validate(data);
  close();
  nodes = data;
  scheduleTranslation();
  filter = "";
  map.reset();
  save();
  dialog.close();
}
function close() {
  panel.hidden = true;
  current = null;
  panel.classList.remove("wide");
  refresh();
  if (hosted && !dialog.open) device?.refresh();
}
function open(n, editing = false) {
  reveal(nodes, n);
  current = n;
  panel.hidden = false;
  panel.scrollTop = 0;
  $("group").value = n.group;
  $("name").value = content(n, "name");
  source.value = content(n, "note");
  if (filter && filter !== n.group) filter = "";
  tab(editing ? "edit" : "read");
  refresh();
}
function change() {
  current.sample = false;
  save();
}
for (const group in subjects) $("group").add(new Option(t(group), group));
$("name").oninput = (e) => {
  write(current, "name", e.target.value);
  scheduleTranslation();
  change();
};
$("group").onchange = (e) => {
  current.group = e.target.value;
  filter = "";
  change();
};
source.oninput = () => {
  write(current, "note", source.value);
  scheduleTranslation();
  change();
  if (panel.classList.contains("wide")) preview();
};
$("expand").onclick = () => {
  panel.classList.toggle("wide");
  if ($("edit").classList.contains("active")) tab("edit");
};
$("close").onclick = close;
$("remove").onclick = () => {
  if (
    confirm(
      t(
        "Delete “{}”, its notes, sketch and links? Subcategories will stay on the map.",
        titleOf(current),
      ),
    )
  )
    replace(prune(nodes, (n) => n !== current));
};
$("add").onclick = () => {
  if (current) current.folded = false;
  const a = current || nodes.find((n) => n.group === filter);
  let pos = [0, 0, 0];
  if (nodes.length) {
    for (let i = 0; i < 120; i++) {
      const angle = i * 2.4,
        r = 125 + i * 2;
      pos = [
        (a?.pos[0] || 0) * 0.65 + Math.cos(angle) * r,
        (a?.pos[1] || 0) * 0.65 + Math.sin(angle) * r * 0.72,
        Math.random() * 240 - 120,
      ];
      if (
        nodes.every(
          (n) => Math.hypot(pos[0] - n.pos[0], pos[1] - n.pos[1]) > 95,
        )
      )
        break;
    }
  }
  const n = {
    id: crypto.randomUUID(),
    language,
    name: "",
    note: "",
    group: filter || a?.group || "Other",
    pos,
    parent: current?.id ?? null,
    links: current ? [current.id] : [],
    strokes: [],
  };
  nodes.push(n);
  map.reset();
  open(n, true);
  save();
  $("name").focus();
};
$("plus").onclick = () => map.magnify(1.25);
$("minus").onclick = () => map.magnify(0.8);
$("reset").onclick = () => map.reset();
function preview() {
  const math = [];
  const text = content(current, "note").replace(
    /(\$\$)([\s\S]*?)\1|\$([^$\n]+)\$/g,
    (_, block, eq, inline) => {
      math.push(
        katex.renderToString(eq ?? inline, {
          displayMode: !!block,
          throwOnError: false,
          trust: false,
          maxSize: 20,
        }),
      );
      return "MNEMOSMATH" + (math.length - 1) + "END";
    },
  );
  article.innerHTML = purify.sanitize(marked.parse(text), {
    ALLOWED_TAGS:
      "h1 h2 h3 h4 p br hr blockquote strong em code pre ol ul li a del table thead tbody tr td th".split(
        " ",
      ),
    ALLOWED_ATTR: ["href"],
  });
  const walker = document.createTreeWalker(article, NodeFilter.SHOW_TEXT);
  const texts = [];
  while (walker.nextNode()) texts.push(walker.currentNode);
  for (const t of texts) {
    const parts = t.data.split(/MNEMOSMATH(\d+)END/g);
    if (parts.length === 1) continue;
    t.replaceWith(
      ...parts.map((str, i) => {
        if (i % 2 === 0) return str;
        const mathSpan = document.createElement("span");
        mathSpan.innerHTML = math[str] || "";
        return mathSpan;
      }),
    );
  }
  article.querySelectorAll("a").forEach((a) => {
    a.target = "_blank";
    a.rel = "noopener noreferrer";
  });
  if (!content(current, "note"))
    article.textContent = t("Select Edit to add notes or equations.");
}
function tab(mode) {
  const split = mode === "edit" && panel.classList.contains("wide");
  panel.classList.toggle("split", split);
  for (const [name, el] of Object.entries({
    read: article,
    edit: $("editor"),
    draw: $("drawing"),
    links: $("connections"),
  })) {
    $(name).classList.toggle("active", name === mode);
    el.hidden = mode !== name && !(split && name === "read");
  }
  if (mode === "read" || split) preview();
  if (mode === "draw") paint();
  if (mode === "links") {
    const list = $("connections");
    list.replaceChildren();
    const parentSelect = document.createElement("select");
    parentSelect.setAttribute("aria-label", t("Parent concept"));
    parentSelect.add(new Option(t("No parent concept"), ""));
    const byId = new Map(nodes.map((n) => [n.id, n]));
    for (const candidate of nodes) {
      let ancestor = candidate;
      while (ancestor && ancestor !== current)
        ancestor = byId.get(ancestor.parent);
      if (!ancestor)
        parentSelect.add(new Option(titleOf(candidate), candidate.id));
    }
    parentSelect.value = current.parent ?? "";
    parentSelect.onchange = () => {
      const parent = byId.get(parentSelect.value);
      if (parent) setRelationship(nodes, parent, current, "forward");
      else current.parent = null;
      reveal(nodes, current);
      change();
      tab("links");
    };
    const label = document.createElement("label");
    label.textContent = t("Parent concept");
    label.append(parentSelect);
    list.append(label);

    for (const other of nodes
      .filter((n) => n !== current)
      .sort(
        (a, b) => Number(linked(b, current)) - Number(linked(a, current)),
      )) {
      const row = document.createElement("div");
      row.className = "row";
      list.append(row);
      button(row, titleOf(other), () => open(other), subjects[other.group]);
      const type = relationship(current, other);
      const icons = {
        none: t("Link"),
        forward: "→",
        reverse: "←",
        related: "—",
      };
      const edgeButton = button(row, icons[type], () =>
        chooseEdge(current, other),
      );
      edgeButton.title = t("Connection type");
      edgeButton.setAttribute(
        "aria-label",
        t("Connection type") + " · " + titleOf(other),
      );
    }
    if (nodes.length === 1)
      list.append(t("Add another concept to connect it here."));
  }
}
for (const name of ["read", "edit", "draw", "links"])
  $(name).onclick = () => tab(name);
const pad = $("pad"),
  ctx = pad.getContext("2d");
let ink = "#ffffff",
  stroke;
for (const color of [ink, ...Object.values(subjects).slice(0, 4)]) {
  const pen = button(
    $("pens"),
    "",
    () => {
      ink = color;
      $("pens").querySelector(".active")?.classList.remove("active");
      pen.classList.add("active");
    },
    color,
  );
  pen.dataset.ink = color;
  pen.title = t("Pen") + " " + color;
  if (color === ink) pen.classList.add("active");
}
function paint() {
  ctx.clearRect(0, 0, 900, 900);
  ctx.lineCap = ctx.lineJoin = "round";
  ctx.lineWidth = 5;
  for (const s of current.strokes) {
    ctx.strokeStyle = s.color;
    ctx.beginPath();
    ctx.moveTo(...s.points[0]);
    for (const p of s.points) ctx.lineTo(...p);
    ctx.stroke();
  }
}
pad.onpointerdown = (e) => {
  if (!e.isPrimary) return;
  pad.setPointerCapture(e.pointerId);
  stroke = { color: ink, points: [] };
  current.strokes.push(stroke);
  pad.onpointermove(e);
};
pad.onpointermove = (e) => {
  if (stroke && e.isPrimary) {
    stroke.points.push([
      Math.round((e.offsetX * 900) / pad.clientWidth),
      Math.round((e.offsetY * 900) / pad.clientHeight),
    ]);
    paint();
  }
};
pad.onlostpointercapture = () => {
  if (stroke) {
    stroke = null;
    change();
  }
};
$("undo").onclick = () => {
  current.strokes.pop();
  change();
  paint();
};
const search = $("search"),
  results = $("results");
search.onfocus = search.oninput = () => {
  results.hidden = false;
  results.replaceChildren();
  for (const n of nodes
    .filter((n) => matches(n, foldText(search.value)))
    .sort(
      (a, b) =>
        Number(foldText(titleOf(b)).startsWith(foldText(search.value))) -
        Number(foldText(titleOf(a)).startsWith(foldText(search.value))),
    )) {
    button(
      results,
      titleOf(n),
      () => {
        search.value = "";
        results.hidden = true;
        open(n);
      },
      subjects[n.group],
    );
  }
  if (!results.children.length) results.textContent = t("No matching concepts");
};
document.onpointerdown = (e) => {
  if (!e.target.closest("#finder")) results.hidden = true;
};
document.onkeydown = (e) => {
  if (dialog.open || edgeDialog.open) return;
  if (e.key === "Escape") {
    if (map.cancelWire()) return;
    results.hidden = true;
    search.blur();
    close();
  }
  if (e.key === "Enter" && e.target === search)
    results.querySelector("button")?.click();
  if (e.key === "/" && !e.target.matches("input,textarea,select")) {
    e.preventDefault();
    search.focus();
  }
};
$("data").onclick = () => {
  dialog.showModal();
  $("empty").hidden = !nodes.some((n) => n.sample);
};
$("translateShortcut").onclick = () => {
  $("data").click();
  $("translate").focus();
};
$("backup").onclick = () => {
  const a = document.createElement("a");
  a.download = "mnemos-" + Date.now() + ".json";
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(nodes)], { type: "application/json" }),
  );
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
};
$("restore").onclick = () => $("file").click();
$("file").onchange = async (e) => {
  try {
    const data = validate(JSON.parse(await e.target.files[0].text()));
    if (confirm(t("Replace this map with {} concepts?", data.length)))
      replace(data);
  } catch {
    alert(t("Cannot read this backup."));
  }
  e.target.value = "";
};
$("empty").onclick = () => {
  if (confirm(t("Remove unedited examples and their links?")))
    replace(prune(nodes, (n) => !n.sample));
};
localize();
if (hosted) {
  document.body.classList.add("hosted");
  const explain = () => {
    dialog.querySelector("p").textContent = t(
      "Changes save to your private map. Wait for Synced before switching devices.",
    );
  };
  explain();
  $("language").addEventListener("change", explain);
  device = deviceSync({
    get: () => nodes,
    apply: (data) => {
      current = null;
      panel.hidden = true;
      panel.classList.remove("wide");
      results.hidden = true;
      nodes = data;
      scheduleTranslation();
      filter = "";
      refresh();
    },
    busy: () =>
      !!current || edgeDialog.open || !results.hidden || map.interacting(),
  });
} else {
  setupCloud($("cloud"), () => nodes, replace);
  scheduleTranslation();
}
$("startup").remove();
