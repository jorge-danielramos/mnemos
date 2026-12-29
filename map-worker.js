// Only deploy behind Sites authentication, which supplies the identity header.
export async function mapRequest(request, env) {
  const user = request.headers.get("oai-authenticated-user-id");
  const reply = (data, status = 200) =>
    Response.json(data, {
      status,
      headers: { "Cache-Control": "private, no-store" },
    });
  if (!user) return reply({ error: "Sign in required" }, 401);
  const key = "maps/" + encodeURIComponent(user) + ".json";
  const bucket = env.BUCKET;
  if (request.method === "GET") {
    const obj = await bucket.get(key);
    if (!obj) return reply({ revision: "empty", nodes: null });
    if (request.headers.get("x-map-version") === obj.etag)
      return reply({ revision: obj.etag });
    const { nodes } = await obj.json();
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
