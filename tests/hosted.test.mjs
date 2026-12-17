import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import handler from "../api/[route].js";
import { createHandler } from "../voice-api.mjs";

async function serve(t, listener) {
  const server = createServer(listener);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  return `http://127.0.0.1:${server.address().port}/api/`;
}

test("hosted entry point starts on plain Node and returns status JSON", async (t) => {
  const base = await serve(t, handler);
  const response = await fetch(base + "status?route=status");
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("content-type"), "application/json");
  assert.deepEqual(await response.json(), {
    configured: Boolean(process.env.ASSEMBLYAI_API_KEY),
  });
});

test("hosted API accepts the signed-in frontend behind a proxy, not cross-site posts", async (t) => {
  const base = await serve(
    t,
    createHandler({
      hosted: true,
      key: randomUUID(),
      request: async () => Response.json({ token: randomUUID() }),
    }),
  );
  const post = (site) =>
    fetch(base + "token?route=token", {
      method: "POST",
      headers: { origin: "https://parla.example", "sec-fetch-site": site },
    });
  assert.equal((await post("same-origin")).status, 200);
  assert.equal((await post("cross-site")).status, 403);
  assert.equal((await fetch(base + "lesson")).status, 403);
  assert.equal((await fetch(base + "unknown")).status, 404);
  assert.deepEqual(await (await fetch(base + "status")).json(), {
    configured: true,
  });
});
