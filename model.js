export const subjects = {
  Computing: "#73e7d0",
  Mathematics: "#a99aff",
  Physics: "#71baff",
  Music: "#ffc277",
  Neuroscience: "#f58cb7",
  Other: "#bbc8dd",
};
export function samples() {
  const rows = [
    [
      "Machine learning",
      0,
      0,
      -15,
      70,
      "1 2 3 4 5 6 11 16 21",
      "A model learns from examples by adjusting parameters to reduce a loss.\n\n## Training objective\n\n$$\\min_\\theta \\frac{1}{n}\\sum_{i=1}^n L(f_\\theta(x_i),y_i)$$\n\n**Generalization** is the test that matters. How well does the model perform on examples it has never seen?",
    ],
    [
      "Neural networks",
      0,
      125,
      -113,
      15,
      "2 21 22",
      "Layers alternate linear transformations and nonlinear activations.",
    ],
    [
      "Backpropagation",
      0,
      10,
      -165,
      -85,
      "3 7",
      "Apply the chain rule from the output back toward the inputs to compute gradients.",
    ],
    [
      "Gradient descent",
      0,
      -119,
      -100,
      25,
      "7 8",
      "Step opposite the gradient.\n\n$$x_{t+1}=x_t-\\eta\\nabla f(x_t)$$",
    ],
    [
      "Algorithms",
      0,
      -45,
      94,
      5,
      "5 9",
      "A finite sequence of instructions for solving a problem.",
    ],
    [
      "Signal processing",
      0,
      107,
      87,
      -40,
      "12 16 20",
      "A filter can emphasize some frequencies and suppress others.",
    ],
    [
      "Linear algebra",
      1,
      -263,
      -75,
      55,
      "7 8 9 10 11",
      "Vectors represent points or directions. Matrices encode linear maps.\n\n$$A(x+y)=Ax+Ay$$",
    ],
    [
      "Calculus",
      1,
      -246,
      -219,
      -30,
      "8",
      "A derivative measures local change.",
    ],
    [
      "Optimization",
      1,
      -372,
      -155,
      0,
      "10",
      "Choose a feasible solution that minimizes a cost or maximizes a reward.",
    ],
    [
      "Vectors",
      1,
      -153,
      39,
      -65,
      "10 13",
      "The dot product relates angle and length.\n\n$$u \\cdot v = \\Vert u\\Vert \\Vert v\\Vert \\cos \\theta$$",
    ],
    [
      "Eigenvalues",
      1,
      -403,
      -18,
      -90,
      "13",
      "An eigenvector keeps its direction up to scaling.\n\n$$Av=\\lambda v$$",
    ],
    [
      "Fourier analysis",
      2,
      -190,
      151,
      60,
      "12 13 14 15 16",
      "Decompose a signal into oscillations to see its frequency content.",
    ],
    [
      "Waves",
      2,
      -32,
      204,
      -25,
      "14 17",
      "Frequency and wavelength determine wave speed.\n\n$$v=f\\lambda$$",
    ],
    [
      "Quantum mechanics",
      2,
      -348,
      106,
      0,
      "15",
      "The state of a quantum system can be represented by a vector in a complex Hilbert space.",
    ],
    [
      "Resonance",
      2,
      -164,
      268,
      -90,
      "15 18",
      "Driving a system near its natural frequency can amplify its motion.",
    ],
    [
      "Oscillators",
      2,
      -310,
      225,
      30,
      "",
      "A simple harmonic oscillator experiences a restoring force proportional to displacement.",
    ],
    [
      "Harmony",
      3,
      224,
      151,
      42,
      "17 18 19 20",
      "Harmony describes how simultaneous notes work together.",
    ],
    [
      "Overtones",
      3,
      85,
      262,
      0,
      "18",
      "Frequencies above the fundamental help shape timbre.",
    ],
    [
      "Intervals",
      3,
      320,
      252,
      -45,
      "19",
      "An octave corresponds to a frequency ratio of 2 to 1.",
    ],
    ["Chords", 3, 406, 111, 5, "", "A triad combines a root, third and fifth."],
    [
      "Rhythm",
      3,
      239,
      30,
      -25,
      "24",
      "Patterns of duration and accent organize sound in time.",
    ],
    [
      "Memory",
      4,
      279,
      -102,
      65,
      "22 23 24 25",
      "Encoding, storage and retrieval are distinct parts of remembering.",
    ],
    [
      "Synapses",
      4,
      200,
      -245,
      -35,
      "23 25",
      "Neurons communicate across specialized junctions.",
    ],
    [
      "Plasticity",
      4,
      352,
      -224,
      -70,
      "",
      "Experience can change the strength of connections between neurons.",
    ],
    [
      "Attention",
      4,
      420,
      -43,
      -40,
      "25",
      "Selective attention prioritizes some inputs for processing.",
    ],
    [
      "Hippocampus",
      4,
      400,
      -143,
      20,
      "",
      "The hippocampus helps form new episodic memories.",
    ],
  ];
  return rows.map(([name, g, x, y, z, links, note], i) => ({
    id: String(i),
    sample: true,
    name,
    group: Object.keys(subjects)[g],
    pos: [x, y, z],
    links: links ? links.split(" ") : [],
    note,
    strokes: [],
  }));
}
export function validate(nodes) {
  if (!Array.isArray(nodes)) throw Error("Expected a map");
  const ids = new Set(nodes.map((n) => n.id));
  if (
    ids.size !== nodes.length ||
    !nodes.every(
      (n) =>
        typeof n.id === "string" &&
        typeof n.name === "string" &&
        typeof n.note === "string" &&
        Object.hasOwn(subjects, n.group) &&
        Array.isArray(n.pos) &&
        n.pos.length === 3 &&
        n.pos.every(Number.isFinite) &&
        Array.isArray(n.links) &&
        n.links.every((id) => ids.has(id)) &&
        Array.isArray(n.strokes) &&
        n.strokes.every(
          (s) =>
            /^#[0-9a-f]{6}$/i.test(s.color) &&
            Array.isArray(s.points) &&
            s.points.length > 0 &&
            s.points.every(
              (p) =>
                Array.isArray(p) && p.length === 2 && p.every(Number.isFinite),
            ),
        ),
    )
  )
    throw Error("Invalid Mnemos backup");
  return nodes;
}
export const linked = (a, b) =>
  a.links.includes(b.id) || b.links.includes(a.id);
export function prune(nodes, keep) {
  const retained = nodes.filter(keep),
    ids = new Set(retained.map((n) => n.id));
  return retained.map((n) => ({
    ...n,
    links: n.links.filter((id) => ids.has(id)),
  }));
}

// Links are undirected. Only the parent field defines a collapsible branch.
export function normalizeParents(nodes) {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  for (const n of nodes) {
    if (n.parent === undefined) {
      const root = [21, 16, 11, 6, 0].find((i) => Number(n.id) >= i);
      n.parent =
        n.sample && root !== undefined && String(root) !== n.id
          ? String(root)
          : null;
    }
    const parent = byId.get(n.parent);
    if (!parent || !linked(n, parent)) n.parent = null;
  }
  for (const n of nodes) {
    const seen = new Set([n]);
    let p = byId.get(n.parent);
    while (p) {
      if (seen.has(p)) {
        n.parent = null;
        break;
      }
      seen.add(p);
      p = byId.get(p.parent);
    }
  }
  return nodes;
}
export function visibleNodes(nodes, group) {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  return nodes.filter((n) => {
    if (group && n.group !== group) return false;
    for (let p = byId.get(n.parent); p; p = byId.get(p.parent))
      if (p.folded && (!group || p.group === group)) return false;
    return true;
  });
}
export function reveal(nodes, n) {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  for (let p = byId.get(n.parent); p; p = byId.get(p.parent)) p.folded = false;
}

// The storage direction of a link is independent of the hierarchy.
export function relationship(a, b) {
  if (a.parent === b.id) return "reverse";
  if (b.parent === a.id) return "forward";
  return linked(a, b) ? "related" : "none";
}
export function canParent(nodes, parent, child) {
  if (parent === child) return false;
  // Reversing a direct edge removes the old direction first.
  if (parent.parent === child.id) return true;
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const seen = new Set([child]);
  for (let p = parent; p; p = byId.get(p.parent)) {
    if (seen.has(p)) return false;
    seen.add(p);
  }
  return true;
}
export function setRelationship(nodes, a, b, kind) {
  if (a === b || !["forward", "reverse", "related", "none"].includes(kind))
    return false;
  const [parent, child] = kind === "reverse" ? [b, a] : [a, b];
  const directed = kind === "forward" || kind === "reverse";
  if (directed && !canParent(nodes, parent, child)) return false;
  if (a.parent === b.id) a.parent = null;
  if (b.parent === a.id) b.parent = null;
  a.links = a.links.filter((id) => id !== b.id);
  b.links = b.links.filter((id) => id !== a.id);
  if (kind !== "none") a.links.push(b.id);
  if (directed) {
    child.parent = parent.id;
    reveal(nodes, child);
  }
  return true;
}
