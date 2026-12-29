// Only deploy behind Sites authentication, which supplies the identity header.
export async function mapRequest(request, env, release = "development") {
  const user = request.headers.get("oai-authenticated-user-id");
  const reply = (data, status = 200) =>
    Response.json(data, {
      status,
      headers: { "Cache-Control": "private, no-store" },
    });
  if (!user) return reply({ error: "Sign in required" }, 401);
  const key = "maps/" + encodeURIComponent(user) + ".json";
  const bucket = env.BUCKET;
  const prefix = "recovery/" + encodeURIComponent(user) + "/";
  const checkpoint = prefix + release;
  const url = new URL(request.url);
  if (request.method === "GET" && url.searchParams.has("backups")) {
    const id = url.searchParams.get("backups");
    if (id) {
      if (
        !/^(previous|[a-f0-9]{20}|development|restore-[a-f0-9-]{36})$/.test(id)
      )
        return reply({}, 400);
      const copy = await bucket.get(prefix + id);
      if (!copy) return reply({}, 404);
      if (url.searchParams.has("view")) {
        if (copy.etag !== url.searchParams.get("view")) return reply({}, 409);
        return reply((await copy.json()).nodes);
      }
      return new Response(JSON.stringify((await copy.json()).nodes), {
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": "private, no-store",
          "Content-Disposition":
            'attachment; filename="mnemos-' + id + '.json"',
        },
      });
    }
    const items = [];
    let cursor;
    do {
      const page = await bucket.list({ prefix, cursor });
      for (const o of page.objects)
        items.push({
          id: o.key.slice(prefix.length),
          date: o.uploaded,
          version: o.etag,
        });
      cursor = page.truncated ? page.cursor : undefined;
    } while (cursor);
    return reply(items.sort((a, b) => b.date - a.date));
  }
  async function protect(nodes) {
    if (!Array.isArray(nodes)) throw Error("Invalid stored map");
    if (!(await bucket.head(checkpoint))) {
      await bucket.put(checkpoint, JSON.stringify({ nodes }), {
        onlyIf: { etagDoesNotMatch: "*" },
      });
      if (!(await bucket.head(checkpoint)))
        throw Error("Checkpoint unavailable");
    }
  }
  if (request.method === "GET") {
    const obj = await bucket.get(key);
    if (!obj) return reply({ revision: "empty", nodes: null });
    if (request.headers.get("x-map-version") === obj.etag)
      return reply({ revision: obj.etag });
    const { nodes } = await obj.json();
    if (!request.headers.get("x-map-version")) await protect(nodes);
    return reply({ revision: obj.etag, nodes });
  }
  if (request.method !== "PUT") return reply({}, 405);
  const revision = request.headers.get("x-map-version");
  if (
    !revision ||
    request.headers.get("content-type") !== "application/json" ||
    request.headers.get("origin") !== new URL(request.url).origin
  )
    return reply({}, 403);
  const body = await request.text();
  if (body.length > 10000000) return reply({}, 413);
  let nodes;
  try {
    nodes = JSON.parse(body);
  } catch {
    return reply({}, 400);
  }
  if (
    !Array.isArray(nodes) ||
    !nodes.every(
      (n) =>
        typeof n?.id === "string" &&
        typeof n.note === "string" &&
        Array.isArray(n.links),
    )
  )
    return reply({}, 400);
  // Read the exact revision being replaced. Never overwrite on backup failure.
  const previous = await bucket.get(key);
  if ((previous?.etag ?? "empty") !== revision) return reply({}, 409);
  if (previous) {
    const { nodes: prior } = await previous.json();
    await protect(prior);
    if (request.headers.get("x-map-restore") === "1") {
      const undo = await bucket.put(
        prefix + "restore-" + crypto.randomUUID(),
        JSON.stringify({ nodes: prior }),
        { onlyIf: { etagDoesNotMatch: "*" } },
      );
      if (!undo) return reply({}, 503);
    }
    const copy = await bucket.put(
      prefix + "previous",
      JSON.stringify({ nodes: prior }),
    );
    if (!copy) return reply({}, 503);
  }
  const onlyIf =
    revision === "empty"
      ? { etagDoesNotMatch: "*" }
      : { etagMatches: revision };
  const saved = await bucket.put(
    key,
    JSON.stringify({ nodes, change: crypto.randomUUID() }),
    { onlyIf },
  );
  if (!saved) return reply({}, 409);
  return reply({ revision: saved.etag });
}
