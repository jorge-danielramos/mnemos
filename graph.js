import { titleOf, t } from "./language.js";
import { subjects, linked } from "./model.js";
export function graph(
  canvas,
  open,
  save,
  arrow,
  toggle,
  connector,
  chooseEdge,
) {
  const ctx = canvas.getContext("2d"),
    tau = 2 * Math.PI;
  let nodes = [],
    current,
    parents = new Set(),
    drag,
    arrowNode,
    dirty = false,
    hits = [],
    hover,
    yaw = 0,
    pitch = 0,
    zoom = 1,
    panX = 0,
    panY = 0;
  const stars = Array.from({ length: 1450 }, () => [
    Math.random(),
    Math.random(),
    Math.random(),
  ]);
  let handleNode, wire, hold;
  function arrowhead(from, to) {
    const dx = to.x - from.x,
      dy = to.y - from.y,
      length = Math.hypot(dx, dy);
    let gap = to.r + (to.count >= 5 ? 9 : 4);
    // Leave room for the child's label on edges approaching from below.
    if (dy < 0 && to.box) {
      const [left, top, right, bottom] = to.box;
      const atTop = to.x + ((top - to.y) * dx) / dy;
      if (atTop >= left - 4 && atTop <= right + 4) {
        const horizontal = dx > 0 ? to.x - left : right - to.x;
        const exit = Math.min(
          ((bottom - to.y + 3) * length) / -dy,
          ((horizontal + 4) * length) / Math.abs(dx),
        );
        if (exit + from.r + 12 < length) gap = Math.max(gap, exit);
      }
    }
    const size = Math.min(
      canvas.clientWidth < 700 ? 7 : 10,
      (length - gap - from.r - 3) * 0.8,
    );
    if (size < 3) return;
    ctx.save();
    ctx.translate(to.x - (dx * gap) / length, to.y - (dy * gap) / length);
    ctx.rotate(Math.atan2(dy, dx));
    ctx.fillStyle = to.color;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-size, -size * 0.48);
    ctx.lineTo(-size, size * 0.48);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  function render() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight,
      dpr = Math.min(devicePixelRatio, 2);
    if (
      canvas.width !== Math.round(w * dpr) ||
      canvas.height !== Math.round(h * dpr)
    ) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    for (const [x, y, v] of stars) {
      ctx.fillStyle = "rgba(192,218,255," + (v ** 4 * 0.48 + 0.08) + ")";
      ctx.fillRect(x * w, y * h, v * 1.5, v * 1.5);
    }
    hits = [];
    arrow.hidden = true;
    connector.hidden = true;
    const visible = nodes;
    if (!visible.length) {
      ctx.fillStyle = "#bfcee4";
      ctx.font = "16px system-ui";
      ctx.textAlign = "center";
      ctx.fillText(t("Add a concept to begin"), w / 2, h / 2);
      return;
    }
    const mobile = w < 700,
      scale = Math.min(w / (mobile ? 700 : 1060), h / 730) * zoom;
    const points = new Map(
      visible.map((n) => {
        const [x, y, z] = n.pos,
          rx = x * Math.cos(yaw) + z * Math.sin(yaw),
          rz = z * Math.cos(yaw) - x * Math.sin(yaw);
        const f =
          850 / Math.max(220, 850 - rz * Math.cos(pitch) - y * Math.sin(pitch));
        return [
          n.id,
          {
            n,
            x: w / 2 + panX + rx * f * scale * (mobile ? 0.8 : 1),
            y:
              h * 0.49 +
              panY +
              (y * Math.cos(pitch) - rz * Math.sin(pitch)) *
                scale *
                (mobile ? 1.65 : 1) *
                f,
            sx: f * scale * (mobile ? 0.8 : 1),
            sy: f * scale * (mobile ? 1.65 : 1),
            color: subjects[n.group],
            f,
            count: 0,
          },
        ];
      }),
    );
    const focus = wire?.source || hover || current;
    const edges = [];
    for (const a of points.values())
      for (const id of a.n.links) {
        const b = points.get(id);
        if (!b) continue;
        a.count++;
        b.count++;
        edges.push([a, b]);
      }
    for (const p of points.values()) {
      p.r =
        (p.count >= 5 ? 13 : 4.5 + p.count * 0.65) *
          p.f *
          (mobile ? 0.8 : 1) *
          Math.min(1.5, Math.sqrt(zoom)) +
        (p.n === focus ? 3 : 0);
    }
    for (const [a, b] of edges) {
      const g = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
      g.addColorStop(0, a.color);
      g.addColorStop(1, b.color);
      ctx.strokeStyle = g;
      ctx.globalAlpha = focus
        ? a.n === focus || b.n === focus
          ? 0.96
          : 0.13
        : 0.43;
      ctx.lineWidth = focus ? 1.45 : 1;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    const ordered = [...points.values()].sort((a, b) => a.f - b.f);
    const circle = (x, y, r) => {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, tau);
    };
    for (const p of ordered) {
      const { x, y, n, color, f, count } = p,
        hot = n === focus;
      const hub = count >= 5;
      const r = p.r;
      ctx.globalAlpha = !focus || hot || linked(n, focus) ? 1 : 0.42;
      const haze = ctx.createRadialGradient(x, y, 0, x, y, r * 4.5);
      haze.addColorStop(0, color + "68");
      haze.addColorStop(1, color + "00");
      ctx.fillStyle = haze;
      circle(x, y, r * 4.5);
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.lineWidth = 1;
      if (hub || hot) {
        circle(x, y, r + 5);
        ctx.stroke();
        ctx.strokeStyle = color + "44";
        circle(x, y, r + 10);
        ctx.stroke();
      }
      const orb = ctx.createRadialGradient(
        x - r * 0.26,
        y - r * 0.32,
        0,
        x,
        y,
        r,
      );
      orb.addColorStop(0, "#faffff");
      orb.addColorStop(0.47, color);
      orb.addColorStop(1, color + "a0");
      circle(x, y, r);
      ctx.fillStyle = orb;
      ctx.fill();
    }
    const boxes = [];
    hits = [];
    for (const p of ordered.sort(
      (a, b) => (b.n === focus) - (a.n === focus) || b.count - a.count,
    )) {
      const { n, x, y, r } = p,
        hub = p.count >= 5 || n === focus;
      const size = mobile ? (hub ? 12 : 10) : hub ? 16 : 13;
      ctx.font = (hub ? "600 " : "400 ") + size + "px system-ui";
      ctx.textAlign = "center";
      const label = titleOf(n).slice(0, 28),
        width = ctx.measureText(label).width + 8;
      const cy = y + r + (hub ? 23 : 16),
        cx = Math.max(width / 2, Math.min(w - width / 2, x));
      const box = [cx - width / 2, cy - size, cx + width / 2, cy + 5];
      hits.push(p);
      if (
        x < 0 ||
        x > w ||
        y < 0 ||
        y > h ||
        boxes.some(
          ([l, t, right, b]) =>
            box[0] < right && box[2] > l && box[1] < b && box[3] > t,
        )
      )
        continue;
      boxes.push(box);
      p.box = box;
      ctx.globalAlpha = !focus || n === focus || linked(n, focus) ? 1 : 0.48;
      ctx.lineWidth = 5;
      ctx.strokeStyle = "#0a1121";
      ctx.lineJoin = "round";
      ctx.strokeText(label, cx, cy);
      ctx.fillStyle = hub ? "#f3f7ff" : "#c4d0e3";
      ctx.fillText(label, cx, cy);
    }
    for (const [a, b] of edges) {
      if (b.n.parent === a.n.id || a.n.parent === b.n.id) {
        ctx.globalAlpha = focus && a.n !== focus && b.n !== focus ? 0.22 : 0.94;
        if (b.n.parent === a.n.id) arrowhead(a, b);
        else arrowhead(b, a);
      }
    }
    ctx.globalAlpha = 1;
    const target = points.get(focus?.id);
    if (wire && target) {
      const dest = points.get(wire.to?.id) ?? wire;
      ctx.save();
      ctx.strokeStyle = target.color;
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.moveTo(target.x, target.y);
      ctx.lineTo(dest.x, dest.y);
      ctx.stroke();
      ctx.setLineDash([]);
      circle(dest.x, dest.y, dest.r ? dest.r + 9 : 5);
      ctx.stroke();
      ctx.restore();
      return;
    }
    if (
      target &&
      !drag &&
      target.x >= 0 &&
      target.x <= w &&
      target.y >= 0 &&
      target.y <= h
    ) {
      handleNode = focus;
      connector.hidden = false;
      connector.style.setProperty("--color", target.color);
      connector.style.left = Math.max(19, Math.min(w - 19, target.x)) + "px";
      connector.style.top =
        target.y + (target.y < target.r + 46 ? 1 : -1) * (target.r + 25) + "px";
    }
    if (target && parents.has(focus.id) && !drag) {
      const side = target.x + target.r + 46 > w ? -1 : 1;
      arrowNode = focus;
      arrow.hidden = false;
      arrow.style.left = target.x + side * (target.r + 23) + "px";
      arrow.style.top = target.y + "px";
      arrow.style.setProperty("--color", target.color);
      arrow.setAttribute("aria-expanded", String(!focus.folded));
      arrow.title =
        (focus.folded ? t("Show") : t("Hide")) +
        " " +
        t("subcategories of") +
        " " +
        titleOf(focus);
      arrow.setAttribute("aria-label", arrow.title);
    }
  }
  arrow.onclick = () => {
    const n = arrowNode;
    toggle(n);
    hover = n;
    render();
  };
  function hit(e) {
    const x = e.offsetX,
      y = e.offsetY;
    if (!connector.hidden && !wire) {
      const p = hits.find((p) => p.n === handleNode);
      const cy = parseFloat(connector.style.top);
      if (
        p &&
        Math.abs(x - p.x) < 17 &&
        y >= Math.min(cy, p.y) &&
        y <= Math.max(cy, p.y)
      )
        return p.n;
    }
    if (!arrow.hidden && !wire) {
      const p = hits.find((p) => p.n === arrowNode);
      const ax = parseFloat(arrow.style.left);
      if (
        p &&
        Math.abs(y - p.y) < 15 &&
        x >= Math.min(p.x, ax) &&
        x <= Math.max(p.x, ax)
      )
        return p.n;
    }
    return (
      hits.find((p) => Math.hypot(x - p.x, y - p.y) < Math.max(14, p.r + 4)) ||
      hits.find(
        ({ box: b }) => b && x > b[0] && x < b[2] && y > b[1] && y < b[3],
      )
    )?.n;
  }
  function magnify(
    f,
    x = canvas.clientWidth / 2,
    y = canvas.clientHeight * 0.49,
  ) {
    const prev = zoom;
    zoom = Math.max(0.35, Math.min(6, zoom * f));
    panX += (x - canvas.clientWidth / 2 - panX) * (1 - zoom / prev);
    panY += (y - canvas.clientHeight * 0.49 - panY) * (1 - zoom / prev);
    render();
  }
  const fingers = new Map();
  let moved = false;
  const distance = () => {
    const [a, b] = fingers.values();
    return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
  };
  function track(e) {
    const rect = canvas.getBoundingClientRect();
    wire.x = e.clientX - rect.left;
    wire.y = e.clientY - rect.top;
    const dest = hit({ offsetX: wire.x, offsetY: wire.y });
    wire.to = dest === wire.source ? null : dest;
    render();
  }
  function beginWire(source, e) {
    canvas.setPointerCapture(e.pointerId);
    drag = null;
    fingers.delete(e.pointerId);
    wire = { source, id: e.pointerId };
    canvas.style.cursor = "crosshair";
    track(e);
  }
  function cancelWire() {
    clearTimeout(hold);
    if (!wire) return false;
    wire = null;
    hover = null;
    canvas.style.cursor = "grab";
    render();
    return true;
  }
  connector.onpointerdown = (e) => {
    if (e.button !== 0 || wire || fingers.size) return;
    e.preventDefault();
    beginWire(handleNode, e);
  };
  canvas.onpointerdown = (e) => {
    clearTimeout(hold);
    if (wire) return;
    canvas.setPointerCapture(e.pointerId);
    fingers.set(e.pointerId, e);
    moved = fingers.size > 1;
    const n = hit(e);
    drag =
      !moved && !e.shiftKey && e.button === 0
        ? hits.find((p) => p.n === n)
        : null;
    hover = drag?.n;
    if (drag && e.pointerType === "touch") {
      hold = setTimeout(() => {
        if (!moved && drag) beginWire(drag.n, e);
      }, 450);
    }
  };
  canvas.onpointermove = (e) => {
    if (wire) {
      if (e.pointerId === wire.id) track(e);
      return;
    }
    const old = fingers.get(e.pointerId);
    if (!old) {
      const next = hit(e);
      if (next !== hover) {
        hover = next;
        canvas.style.cursor = hover ? "pointer" : "grab";
        render();
      }
      return;
    }
    const dx = e.clientX - old.clientX,
      dy = e.clientY - old.clientY;
    if (!moved && Math.hypot(dx, dy) < 4) return;
    clearTimeout(hold);
    moved = true;
    const pinch = fingers.size === 2,
      prev = pinch && distance();
    fingers.set(e.pointerId, e);
    if (pinch) {
      panX += dx / 2;
      panY += dy / 2;
      magnify(distance() / Math.max(prev, 1));
    } else if (drag) {
      // Invert the camera rotation on the screen plane, preserving depth.
      const u = dx / drag.sx,
        v = dy / drag.sy;
      const [x, y, z] = drag.n.pos;
      drag.n.pos = [
        x + u * Math.cos(yaw) + v * Math.sin(pitch) * Math.sin(yaw),
        y + v * Math.cos(pitch),
        z + u * Math.sin(yaw) - v * Math.sin(pitch) * Math.cos(yaw),
      ];
      dirty = true;
      canvas.style.cursor = "grabbing";
    } else if (e.shiftKey || e.buttons === 2) {
      panX += dx;
      panY += dy;
    } else {
      yaw += dx * 0.007;
      pitch -= dy * 0.007;
    }
    render();
  };
  canvas.oncontextmenu = (e) => e.preventDefault();
  canvas.onpointerleave = (e) => {
    if (
      e.relatedTarget === arrow ||
      e.relatedTarget === connector ||
      wire ||
      drag
    )
      return;
    hover = null;
    render();
  };
  function finish(e) {
    clearTimeout(hold);
    if (wire && wire.id === e.pointerId) {
      if (e.type === "pointerup") track(e);
      const { source, to } = wire;
      cancelWire();
      if (e.type === "pointerup" && to) chooseEdge(source, to);
      return;
    }
    if (!fingers.delete(e.pointerId)) return;
    const n = drag?.n;
    drag = null;
    if (dirty) {
      dirty = false;
      save();
    }
    if (!moved && n && e.type === "pointerup") open(n);
    hover = e.pointerType === "mouse" ? n : null;
    canvas.style.cursor = hover ? "pointer" : "grab";
    render();
  }
  canvas.onpointercancel =
    canvas.onpointerup =
    canvas.onlostpointercapture =
      finish;
  canvas.onwheel = (e) => {
    e.preventDefault();
    if (wire) return;
    magnify(Math.exp(-e.deltaY * 0.0015), e.offsetX, e.offsetY);
  };
  new ResizeObserver(render).observe(canvas);
  return {
    magnify,
    cancelWire,
    interacting: () => Boolean(wire || fingers.size),
    reset() {
      yaw = pitch = panX = panY = 0;
      zoom = 1;
      render();
    },
    update(list, selected, parentIds) {
      nodes = list;
      current = selected;
      parents = parentIds;
      hover = null;
      render();
    },
  };
}
