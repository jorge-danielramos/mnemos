import { test } from "node:test";
import assert from "node:assert/strict";
import { mapRequest } from "./map-worker.js";
test("private maps require identity and reject stale or cross-origin saves", async () => {
  const storage = new Map();
  const env = {
    BUCKET: {
      get: async (key) => storage.get(key),
      put: async (key, value, { onlyIf }) => {
        const prev = storage.get(key);
        if (
          prev
            ? prev.etag !== onlyIf.etagMatches
            : onlyIf.etagDoesNotMatch !== "*"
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
  function request(user, rev, origin = "https://map.test") {
    const headers = {
      "oai-authenticated-user-id": user,
      origin,
      "content-type": "application/json",
    };
    if (rev) headers["x-map-version"] = rev;
    return mapRequest(
      new Request("https://map.test/api/map", {
        headers,
        method: rev ? "PUT" : "GET",
        body: rev ? "[]" : undefined,
      }),
      env,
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
  assert.equal((await request("a", saved.revision)).status, 200);
  assert.equal((await request("a", saved.revision)).status, 409);
});
