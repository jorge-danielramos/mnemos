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
  visibleNodes,
  reveal,
} from "./model.js";
import { graph } from "./graph.js";
import { setupCloud } from "./sync.js";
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
const key = "mnemos-v1";
let nodes = validate(
    JSON.parse(localStorage.getItem(key) ?? "null") ?? samples(),
  ),
  current,
  filter = "";
const children = (n) => nodes.filter((other) => other.parent === n.id);
function toggle(n) {
  n.folded = !n.folded;
  if (current && !visibleNodes(nodes, filter).includes(current)) close();
  save();
}
const map = graph($("map"), open, save, $("branch"), toggle);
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
  normalizeParents(nodes);
  const parents = new Set(
    nodes.map((n) => n.parent).filter((id) => id != null),
  );
  const active = nodes.filter(
    (n) => parents.has(n.id) && (!filter || n.group === filter),
  );
  $("foldAll").hidden = !active.length;
  $("foldAll").textContent = active.some((n) => !n.folded)
    ? "Collapse all"
    : "Expand all";
  $("fold").hidden = !current || !parents.has(current.id);
  if (current)
    $("fold").textContent =
      (current.folded ? "Show" : "Hide") +
      " (" +
      children(current).length +
      ")";
  const visible = visibleNodes(nodes, filter),
    ids = new Set(visible.map((n) => n.id));
  $("stats").textContent =
    visible.length +
    " concepts　·　" +
    visible.reduce(
      (sum, n) => sum + n.links.filter((id) => ids.has(id)).length,
      0,
    ) +
    " connections";
  $("legend").replaceChildren();
  for (const label of ["", ...new Set(nodes.map((n) => n.group))]) {
    button(
      $("legend"),
      label || "All",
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
function save() {
  normalizeParents(nodes);
  try {
    localStorage.setItem(key, JSON.stringify(nodes));
    $("status").textContent = "Local";
  } catch {
    $("status").textContent = "Unsaved";
    alert("Browser storage is full. Export your map before leaving.");
  }
  refresh();
}
function replace(data) {
  validate(data);
  close();
  nodes = data;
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
}
function open(n, editing = false) {
  reveal(nodes, n);
  current = n;
  panel.hidden = false;
  panel.scrollTop = 0;
  $("group").value = n.group;
  $("name").value = n.name;
  source.value = n.note;
  if (filter && filter !== n.group) filter = "";
  tab(editing ? "edit" : "read");
  refresh();
}
function change() {
  current.sample = false;
  save();
}
for (const group in subjects) $("group").add(new Option(group, group));
$("name").oninput = (e) => {
  current.name = e.target.value;
  change();
};
$("group").onchange = (e) => {
  current.group = e.target.value;
  filter = "";
  change();
};
source.oninput = () => {
  current.note = source.value;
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
      "Delete “" +
        (current.name || "Untitled") +
        "”, its notes, sketch and links? Subcategories will stay on the map.",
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
  const text = current.note.replace(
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
  if (!current.note)
    article.textContent = "Select Edit to add notes or equations.";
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
    parentSelect.setAttribute("aria-label", "Parent concept");
    parentSelect.add(new Option("No parent concept", ""));
    const byId = new Map(nodes.map((n) => [n.id, n]));
    for (const candidate of nodes) {
      if (candidate.group !== current.group) continue;
      let ancestor = candidate;
      while (ancestor && ancestor !== current)
        ancestor = byId.get(ancestor.parent);
      if (!ancestor)
        parentSelect.add(
          new Option(candidate.name || "Untitled", candidate.id),
        );
    }
    parentSelect.value = current.parent ?? "";
    parentSelect.onchange = () => {
      const parent = byId.get(parentSelect.value);
      current.parent = parent?.id ?? null;
      if (parent && !linked(current, parent)) current.links.push(parent.id);
      reveal(nodes, current);
      change();
      tab("links");
    };
    const label = document.createElement("label");
    label.textContent = "Parent concept";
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
      button(
        row,
        other.name || "Untitled",
        () => open(other),
        subjects[other.group],
      );
      const on = linked(other, current);
      button(row, on ? "Unlink" : "Link", () => {
        if (on) {
          other.links = other.links.filter((id) => id !== current.id);
          current.links = current.links.filter((id) => id !== other.id);
        } else current.links.push(other.id);
        change();
        tab("links");
      });
    }
    if (nodes.length === 1)
      list.append("Add another concept to connect it here.");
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
  pen.title = "Pen " + color;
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
    .filter((n) =>
      (n.name + " " + n.note)
        .toLowerCase()
        .includes(search.value.toLowerCase()),
    )
    .sort(
      (a, b) =>
        Number(b.name.toLowerCase().startsWith(search.value.toLowerCase())) -
        Number(a.name.toLowerCase().startsWith(search.value.toLowerCase())),
    )) {
    button(
      results,
      n.name || "Untitled",
      () => {
        search.value = "";
        results.hidden = true;
        open(n);
      },
      subjects[n.group],
    );
  }
  if (!results.children.length) results.textContent = "No matching concepts";
};
document.onpointerdown = (e) => {
  if (!e.target.closest("#finder")) results.hidden = true;
};
document.onkeydown = (e) => {
  if (dialog.open) return;
  if (e.key === "Escape") {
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
    if (confirm("Replace this map with " + data.length + " concepts?"))
      replace(data);
  } catch {
    alert("Cannot read this backup.");
  }
  e.target.value = "";
};
$("empty").onclick = () => {
  if (confirm("Remove unedited examples and their links?"))
    replace(prune(nodes, (n) => !n.sample));
};
setupCloud($("cloud"), () => nodes, replace);
refresh();
