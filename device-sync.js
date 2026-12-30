import { t } from "./language.js";
import { validate } from "./model.js";

export function deviceSync({ get, apply, busy }) {
  const $ = (id) => document.getElementById(id);
  const storageKey = "mnemos-pending-v1";
  let revision = null,
    dirty = false,
    translationsOnly = false,
    conflict = false,
    running = false,
    timer,
    epoch = 0,
    state = "Connecting";
  const cloud = $("cloud");
  cloud.innerHTML =
    '<p id="syncInfo"></p><button id="retrySync"></button><button id="loadRemote" hidden></button><button id="keepLocal" hidden></button>';
  const history = document.createElement("details");
  const summary = document.createElement("summary");
  const copies = document.createElement("div");
  history.append(summary, copies);
  cloud.append(history);
  const notice = document.createElement("p");
  notice.setAttribute("role", "status");
  history.append(notice);
  const dialog = cloud.closest("dialog");
  let restoring = false;
  dialog.addEventListener("cancel", (e) => {
    if (restoring) e.preventDefault();
  });
  async function restore(item, date) {
    if (running || dirty || conflict || state !== "Synced" || !revision) {
      notice.textContent = t("Sync your map before restoring.");
      return;
    }
    running = restoring = true;
    const before = epoch;
    const controls = [...dialog.querySelectorAll("button:not(:disabled)")];
    controls.forEach((b) => (b.disabled = true));
    notice.textContent = t("Connecting");
    try {
      const copy = await fetch(
        "/api/map?backups=" +
          encodeURIComponent(item.id) +
          "&view=" +
          encodeURIComponent(item.version),
        { cache: "no-store" },
      );
      if (copy.status === 409) {
        notice.textContent = t("This copy changed. Reopen recovery copies.");
        return;
      }
      if (!copy.ok) throw Error();
      const nodes = validate(await copy.json());
      if (before !== epoch || !dialog.open) return;
      notice.textContent = "";
      if (
        !confirm(
          t(
            "Restore {}? This replaces your map on all devices. A separate copy of the current map will be kept.",
            date +
              " · " +
              nodes.length +
              " " +
              t(nodes.length === 1 ? "concept" : "concepts"),
          ),
        )
      )
        return;
      show("Saving…");
      const response = await fetch("/api/map", {
        method: "PUT",
        headers: {
          "content-type": "application/json",
          "x-map-version": revision,
          "x-map-restore": "1",
        },
        body: JSON.stringify(nodes),
      });
      if (response.status === 409) {
        show("Update ready");
        notice.textContent = t(
          "Another device saved changes. Sync before restoring.",
        );
        return;
      }
      if (!response.ok) throw Error();
      const saved = await response.json();
      if (!saved.revision) throw Error();
      if (before !== epoch) {
        conflict = true;
        show("Review changes");
        return;
      }
      revision = saved.revision;
      apply(nodes);
      show("Synced");
      dialog.close();
      history.open = false;
    } catch {
      show("Offline");
      notice.textContent = t(
        "Restore could not be confirmed. Sync and try again.",
      );
    } finally {
      controls.forEach((b) => (b.disabled = false));
      running = restoring = false;
    }
  }
  history.ontoggle = async () => {
    notice.textContent = "";
    if (!history.open) return;
    copies.textContent = t("Connecting");
    try {
      const response = await fetch("/api/map?backups=", { cache: "no-store" });
      if (!response.ok) throw Error();
      const items = await response.json();
      copies.textContent = items.length ? "" : t("No backups yet");
      for (const item of items) {
        const row = document.createElement("div");
        row.className = "recoveryRow";
        const label = document.createElement("div");
        const date = new Date(item.date).toLocaleString(
          document.documentElement.lang,
        );
        label.textContent = t(
          item.id === "previous"
            ? "Previous save"
            : item.id.startsWith("restore-")
              ? "Before restore"
              : "Release backup",
        );
        const stamp = document.createElement("small");
        stamp.textContent = date;
        label.append(stamp);
        const link = document.createElement("a");
        link.href = "/api/map?backups=" + encodeURIComponent(item.id);
        link.download = "mnemos-" + item.id + ".json";
        link.textContent = "JSON";
        const btn = document.createElement("button");
        btn.type = "button";
        btn.textContent = t("Restore");
        btn.onclick = () => restore(item, date);
        row.append(label, btn, link);
        copies.append(row);
      }
    } catch {
      copies.textContent = t("Offline");
    }
  };
  function show(next) {
    summary.textContent = t("Recovery copies");
    state = next;
    $("status").textContent = t(state);
    $("data").dataset.sync = state;
    $("data").title = t("Storage and backups") + " · " + t(state);
    $("syncInfo").textContent = t(
      conflict
        ? "Another device changed the map. Export a backup before choosing which version to keep."
        : state,
    );
    $("retrySync").textContent = t("Sync now");
    $("loadRemote").textContent = t("Use cloud copy");
    $("keepLocal").textContent = t("Keep this device’s copy");
    $("retrySync").hidden = conflict;
    $("loadRemote").hidden = $("keepLocal").hidden = !conflict;
  }
  function persist() {
    try {
      if (dirty)
        localStorage.setItem(
          storageKey,
          JSON.stringify({ revision, nodes: get() }),
        );
      else localStorage.removeItem(storageKey);
    } catch {
      show("Unsaved");
    }
  }
  function queue(delay = 450) {
    clearTimeout(timer);
    timer = setTimeout(() => sync(), delay);
  }
  function changed(automatic = false) {
    if (restoring && automatic) return;
    translationsOnly = automatic && (!dirty || translationsOnly);
    dirty = true;
    epoch++;
    persist();
    if (!conflict) {
      show("Saving…");
      queue();
    }
  }
  async function sync(choice) {
    if (running || (conflict && !choice)) return;
    running = true;
    const start = epoch;
    try {
      if (choice || !dirty || revision === null) {
        const response = await fetch("/api/map", {
          headers: { "x-map-version": choice ? "" : (revision ?? "") },
          cache: "no-store",
        });
        if (!response.ok) throw Error();
        const remote = await response.json();
        if (!remote.revision) throw Error();
        if (choice) {
          if (start !== epoch) return;
          if (choice === "remote") {
            apply(remote.nodes === null ? [] : validate(remote.nodes));
            dirty = false;
          }
          revision = remote.revision;
          conflict = false;
          persist();
        } else if (remote.revision !== revision) {
          if (dirty || start !== epoch) {
            if (remote.revision !== "empty") {
              conflict = true;
              show("Review changes");
              return;
            }
          } else if (remote.nodes !== null) {
            if (busy()) {
              show("Update ready");
              return;
            }
            apply(validate(remote.nodes));
          }
          revision = remote.revision;
        }
      }
      if (dirty) {
        const snapshot = epoch;
        const response = await fetch("/api/map", {
          method: "PUT",
          headers: {
            "content-type": "application/json",
            "x-map-version": revision,
          },
          body: JSON.stringify(get()),
        });
        if (response.status === 409) {
          // Another device may already have translated the same map. Only
          // discard reproducible work, never edits or pending user saves.
          if (translationsOnly && snapshot === epoch) {
            dirty = false;
            persist();
            show("Update ready");
            queue();
            return;
          }
          conflict = true;
          show("Review changes");
          return;
        }
        if (!response.ok) throw Error();
        const result = await response.json();
        if (!result.revision) throw Error();
        revision = result.revision;
        dirty = snapshot !== epoch;
        persist();
        if (dirty) queue();
      }
      show(dirty ? "Saving…" : "Synced");
    } catch {
      show(dirty ? "Not synced" : "Offline");
    } finally {
      running = false;
    }
  }
  $("retrySync").onclick = () => sync();
  $("loadRemote").onclick = () => {
    if (confirm(t("Replace local data with your cloud map?"))) sync("remote");
  };
  $("keepLocal").onclick = () => {
    if (confirm(t("Replace your cloud copy with this local map?")))
      sync("local");
  };
  $("language").addEventListener("change", () => show(state));
  window.addEventListener("online", () => sync());
  window.addEventListener("pageshow", () => sync());
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden || dirty) sync();
  });
  setInterval(() => {
    if (!document.hidden) sync();
  }, 10000);
  try {
    const pending = JSON.parse(localStorage.getItem(storageKey));
    if (pending) {
      apply(validate(pending.nodes));
      dirty = true;
      revision = pending.revision;
    }
  } catch {
    show("Unsaved");
  }
  show("Connecting");
  sync();
  return { changed, refresh: () => sync() };
}
