import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import { createServer } from "node:http";
import { createApp, createHandler } from "../server.mjs";
import { compare } from "../eval/score.mjs";
import { speech, lesson } from "../provider.mjs";
import {
  example,
  languages,
  readCard,
  isFiller,
  topics,
  TurnStats,
} from "../src/lesson.ts";

test("each language has complete practice cards", () => {
  for (const l of languages) {
    for (const i of topics.keys()) {
      const value = example(l, i);
      assert.deepEqual(readCard(value, l.locale), value);
    }
  }
});
test("reject partial, empty and oversized lesson fields", () => {
  for (const value of [
    null,
    {},
    { phrase: "a", meaning: "b", tip: " " },
    { phrase: "a".repeat(241), meaning: "b", tip: "c" },
  ]) {
    assert.equal(readCard(value, "fr-FR"), null);
  }
});
test("backchannels do not interrupt but one-word practice can", () => {
  for (const word of ["uh", "Mhm.", "Yeah, okay!"]) assert.ok(isFiller(word));
  for (const word of ["slower", "café", "no", "okay wait"])
    assert.ok(!isFiller(word));
});
test("timings use nearest rank", () => {
  const stats = new TurnStats();
  stats.samples.push(212, 75);
  assert.equal(stats.percentile(0.5), 75);
  assert.equal(stats.percentile(0.95), 212);
});
test("50ms PCM framing preserves phase at common device rates", async () => {
  const worklet = await readFile(
    new URL("../public/capture.js", import.meta.url),
    "utf8",
  );
  for (const sampleRate of [44100, 48000, 96000]) {
    let capture;
    vm.runInNewContext(worklet, {
      sampleRate,
      AudioWorkletProcessor: class {},
      registerProcessor: (_, Ctor) => {
        capture = new Ctor();
      },
    });
    const frames = [];
    capture.port = {
      postMessage: (buffer) => frames.push(new Int16Array(buffer)),
    };
    for (let i = 0; i < sampleRate; i += 128)
      capture.process([
        [new Float32Array(Math.min(128, sampleRate - i)).fill(-0.5)],
      ]);
    assert.equal(frames.length, 20);
    assert.ok(
      frames.every(
        (frame) => frame.length === 800 && Math.abs(frame[0] + 16384) <= 1,
      ),
    );
  }
});

async function serve(t, key, request) {
  const server = createApp(key, request);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  const origin = `http://127.0.0.1:${server.address().port}`;
  return (headers = { origin }) =>
    fetch(`${origin}/api/token`, { method: "POST", headers });
}
test("no-key mode never contacts the provider", async (t) => {
  const token = await serve(t, "", () => assert.fail());
  assert.equal((await token()).status, 503);
});
test("hosted API accepts the signed-in frontend behind a proxy, not cross-site posts", async (t) => {
  const handler = createHandler({
    hosted: true,
    key: randomUUID(),
    request: async () => Response.json({ token: randomUUID() }),
  });
  const server = createServer(handler);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}/api/`;
  const headers = {
    origin: "https://parla.example",
    "sec-fetch-site": "same-origin",
  };
  const post = (site) =>
    fetch(base + "token?route=token", {
      method: "POST",
      headers: { ...headers, "sec-fetch-site": site },
    });
  assert.equal((await post("same-origin")).status, 200);
  assert.equal((await post("cross-site")).status, 403);
  assert.equal((await fetch(base + "lesson")).status, 403);
  assert.equal((await fetch(base + "unknown")).status, 404);
  assert.deepEqual(await (await fetch(base + "status")).json(), {
    configured: true,
  });
});
test("local token route requests scoped streaming sessions and only returns the temporary token", async (t) => {
  const key = randomUUID();
  const issued = randomUUID();
  let sent;
  const token = await serve(t, key, async (url, options) => {
    sent = { url, ...options };
    return Response.json({ token: issued, other: key });
  });
  const response = await token();
  assert.equal(sent.url, "https://token.assemblyai.com/v1/token");
  assert.equal(sent.headers.Authorization, key);
  const args = JSON.parse(sent.body);
  assert.equal(args.product, "streaming");
  assert.equal(args.access.llm_gateway.enabled, false);
  assert.equal(args.expires_in_seconds, 60);
  assert.equal(args.max_session_duration_seconds, 600);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.deepEqual(await response.json(), { token: issued });
});
test("provider error detail stays server-side", async (t) => {
  const key = randomUUID();
  const token = await serve(
    t,
    key,
    async () => new Response(key, { status: 401 }),
  );
  const res = await token();
  assert.equal(res.status, 502);
  assert.ok(!(await res.text()).includes(key));
});
test("structured coaching uses the requested language and Pitch lab context", async () => {
  const result = example(languages[0], 0);
  const data = await lesson(
    {
      locale: "es-ES",
      pitch: true,
      history: [{ role: "user", content: "We help cafes." }],
    },
    async (url, body) => {
      assert.match(body.messages[0].content, /investor/);
      assert.match(body.messages[0].content, /Spanish/);
      assert.equal(body.response_format.type, "json_schema");
      return Response.json({
        choices: [{ message: { content: JSON.stringify(result) } }],
      });
    },
  );
  assert.deepEqual(result, data);
});
test("SSE audio, word timing and truncated responses", async () => {
  const input = { locale: "fr-FR", text: "Bonjour." };
  const events =
    ': keepalive\n\ndata: {"type":"Audio","audio":"AAABAA=="}\n\ndata: {"type":"WordBoundaries","words":[{"word":"Bonjour.","start":1,"end":2}]}\n';
  const clip = await speech(input, async (url, body) => {
    assert.equal(body.language, "french");
    return new Response(events + 'data: {"type":"Termination"}\n');
  });
  const wav = Buffer.from(clip.wav, "base64");
  assert.equal(wav.readUInt32LE(24), 24000);
  assert.equal(wav.readUInt32LE(40), 4);
  assert.equal(clip.words[0].word, "Bonjour.");
  await assert.rejects(
    speech(input, async () => new Response(events)),
    /incomplete/,
  );
});
test("paired score retains no-audio failures and their cost", () => {
  const pass = { success: true, costUsd: 0.1, firstAudioMs: 800 };
  const fail = { success: false, costUsd: 0.05, firstAudioMs: null };
  const pairs = [
    { id: "a", incumbent: pass, parla: fail },
    { id: "b", incumbent: fail, parla: pass },
  ];
  const analysis = compare(pairs);
  assert.equal(analysis.parla.noAudio, 1);
  assert.equal(analysis.parla.usdPerSuccess.toFixed(2), "0.15");
  assert.deepEqual(analysis.regressed, ["a"]);
  assert.throws(() => compare([...pairs, pairs[0]]), /duplicate/);
});
