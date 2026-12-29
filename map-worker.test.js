import { test } from "node:test";
import assert from "node:assert/strict";
import { mapRequest } from "./map-worker.js";
test("private maps require identity and reject stale or cross-origin saves", async () => {
  const storage = new Map();
  const env = {
    BUCKET: {
      get: async (key) => storage.get(key),
      head: async (key) => storage.get(key),
      list: async ({ prefix }) => ({
        objects: [...storage.keys()]
          .filter((k) => k.startsWith(prefix))
          .map((key) => ({
            key,
            etag: storage.get(key).etag,
            uploaded: new Date(),
          })),
      }),
      put: async (key, value, { onlyIf } = {}) => {
        const prev = storage.get(key);
        if (
          onlyIf &&
          (prev
            ? prev.etag !== onlyIf.etagMatches
            : onlyIf.etagDoesNotMatch !== "*")
        )
          return null;
        const obj = {
          etag: crypto.randomUUID(),
          json: async () => JSON.parse(value),
        };
        storage.set(key, obj);
        return obj;
      },
    },
  };
  function request(
    user,
    rev,
    origin = "https://map.test",
    release = "development",
    path = "",
    body = "[]",
    restore = false,
  ) {
    const headers = {
      "oai-authenticated-user-id": user,
      origin,
      "content-type": "application/json",
    };
    if (restore) headers["x-map-restore"] = "1";
    if (rev) headers["x-map-version"] = rev;
    return mapRequest(
      new Request("https://map.test/api/map" + path, {
        headers,
        method: rev ? "PUT" : "GET",
        body: rev ? body : undefined,
      }),
      env,
      release,
    );
  }
  assert.equal((await request("")).status, 401);
  assert.equal(
    (await request("a", "empty", "https://outside.test")).status,
    403,
  );
  const saved = await (await request("a", "empty")).json();
  assert.ok(saved.revision);
  assert.equal((await request("a", "empty")).status, 409);
  assert.equal((await request("b").then((r) => r.json())).nodes, null);
  const example = [
    {
      id: "123",
      name: "Original",
      links: [],
      note: "Notes",
      strokes: [{ points: [[1, 2]] }],
      translations: { es: { note: "Notas" } },
    },
  ];
  const rev = (
    await (
      await request(
        "a",
        saved.revision,
        undefined,
        undefined,
        "",
        JSON.stringify(example),
      )
    ).json()
  ).revision;
  const release = "abababababababababab";
  const get = async (id, user = "a") =>
    request(user, null, undefined, release, "?backups=" + id);
  assert.deepEqual(
    (await (await request("a", null, undefined, release)).json()).nodes,
    example,
  );
  assert.deepEqual(await (await get(release)).json(), example);
  assert.equal((await get(release, "b")).status, 404);
  assert.equal((await get("../a")).status, 400);
  assert.equal((await request("a", rev, undefined, release)).status, 200);
  assert.deepEqual(await (await get("previous")).json(), example);
  assert.deepEqual(await (await get(release)).json(), example);
  assert.equal((await (await get("")).json()).length, 3);
  const listing = await (await get("")).json();
  const prior = listing.find((item) => item.id === "previous");
  assert.equal((await get("previous&view=stale")).status, 409);
  const data = await (await get("previous&view=" + prior.version)).json();
  assert.deepEqual(data, example);
  const before = await (await request("a")).json();
  assert.equal(
    (
      await request(
        "a",
        before.revision,
        undefined,
        release,
        "",
        JSON.stringify(data),
        true,
      )
    ).status,
    200,
  );
  const undo = (await (await get("")).json()).find((item) =>
    item.id.startsWith("restore-"),
  );
  assert.deepEqual(await (await get(undo.id)).json(), before.nodes);
  assert.equal((await get(undo.id, "b")).status, 404);
  assert.equal((await get("previous&view=" + prior.version)).status, 409);
  const current = await (await request("a")).json();
  assert.deepEqual(current.nodes, example);
  const originalPut = env.BUCKET.put;
  env.BUCKET.put = async (key, ...args) =>
    key.endsWith("/previous") ? null : originalPut(key, ...args);
  assert.equal((await request("a", current.revision)).status, 503);
  assert.deepEqual(await (await request("a")).json(), current);

  assert.equal((await request("a", saved.revision)).status, 409);
});
