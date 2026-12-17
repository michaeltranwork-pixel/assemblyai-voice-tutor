import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { speech } from "../provider.mjs";

test("keyless mobile learner saves and removes an example across reloads", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 810 });
  await page.goto("/");
  await expect(page.getByText("Set up live voice")).toBeVisible();
  await page.selectOption("select", "fr-FR");
  await expect(page.locator("h1:visible")).toHaveText("Bonjour!");
  await page.click("#start");
  await page.getByText("Try an example").click();
  await expect(page.locator("h3")).toContainText("Un café au lait");
  await page.getByText("Save", { exact: true }).click();
  await page.reload();
  await page.click("#book");
  await expect(page.locator("h3")).toContainText("Un café au lait");
  await page.getByText("Remove").click();
  await expect(page.locator("article")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await page.click("#shuffle");
  await expect(page.locator("#tiles")).toContainText("Shopping");
  expect(await page.evaluate(() => document.body.scrollWidth)).toBe(375);
});

async function enableVoice(page) {
  await page.route("**/api/status", (route) =>
    route.fulfill({ json: { configured: true } }),
  );
  await page.route("**/api/token", (route) =>
    route.fulfill({ json: { token: randomUUID() } }),
  );
  await page.goto("/");
  await expect(page.locator("#setup")).toHaveText("Live voice ready");
}

test("real browser capture with scripted AssemblyAI events, interruption, card, metrics and hangup", async ({
  page,
}) => {
  const messages = [];
  let socket;
  await page.routeWebSocket(
    /wss:\/\/streaming\.assemblyai\.com\/v3\/ws/,
    (ws) => {
      socket = ws;
      ws.onMessage((data) => {
        messages.push(data);
        if (typeof data === "string" && JSON.parse(data).type === "Terminate")
          ws.send(JSON.stringify({ type: "Termination" }));
      });
      ws.send(JSON.stringify({ type: "Begin" }));
    },
  );
  await enableVoice(page);
  const card = {
    phrase: "Meno sprechi.",
    meaning: "Less waste.",
    tip: "Stress the first syllable of sprechi.",
    locale: "it-IT",
  };
  const lessons = [],
    clips = [];
  await page.route("**/api/lesson", (route) => {
    lessons.push(route.request().postDataJSON());
    return route.fulfill({ json: card });
  });
  await page.route("**/api/speech", async (route) => {
    const input = route.request().postDataJSON();
    clips.push(input);
    const events = [
      { type: "Audio", audio: Buffer.alloc(96000).toString("base64") },
      {
        type: "WordBoundaries",
        words: [
          { word: "Meno", start: 0, end: 1500 },
          { word: "sprechi.", start: 1500, end: 2000 },
        ],
      },
      { type: "Termination" },
    ];
    const json = await speech(
      input,
      async () =>
        new Response(
          events.map((e) => "data: " + JSON.stringify(e)).join("\n"),
        ),
    );
    return route.fulfill({ json });
  });
  await page.click("#mode");
  await page.selectOption("select", "it-IT");
  await page.click("#start");
  await page.getByText("Allow and start").click();
  await expect(page.locator("#state")).toHaveText("Listening");
  await expect.poll(() => messages.length).toBeGreaterThan(1);
  expect(new URL(socket.url()).searchParams.get("speech_model")).toBe(
    "assemblyai-stt-3-7-realtime-agent",
  );
  expect(messages[0]).toHaveLength(1600);
  const emit = (type, fields = {}) =>
    socket.send(JSON.stringify({ type, ...fields }));
  emit("Turn", { turn_order: 0, transcript: "Help", end_of_turn: false });
  emit("Turn", {
    turn_order: 0,
    transcript: "Help cafés reduce waste.",
    end_of_turn: true,
    turn_is_formatted: true,
  });
  await expect(page.locator("h3")).toHaveText("Meno sprechi.");
  expect(lessons[0].pitch).toBe(true);
  expect(lessons[0].locale).toBe("it-IT");
  await expect(page.locator("#state")).toHaveText("Parla is speaking");
  await expect(page.locator(".spoken")).toHaveText("Meno");
  emit("Turn", { turn_order: 1, transcript: "Mhm.", end_of_turn: true });
  emit("Turn", {
    turn_order: 2,
    transcript: "Slower, please.",
    end_of_turn: true,
  });
  await expect(page.locator("#state")).toHaveText("Slow replay");
  expect(lessons).toHaveLength(1);
  expect(clips).toHaveLength(2);
  await expect(page.locator("#messages p")).toHaveCount(3);
  await page.click("#mute");
  await expect(page.locator("#mute")).toHaveText("Unmute");
  await page.click("#end");
  await expect
    .poll(() => messages.at(-1))
    .toBe(JSON.stringify({ type: "Terminate" }));
  await page.click("#stats");
  await expect(page.locator("dd")).toHaveText([
    "2",
    "1",
    "2",
    /\d+ ms/,
    /\d+ ms/,
  ]);
  const download = page.waitForEvent("download");
  await page.getByText("Download timings").click();
  expect((await download).suggestedFilename()).toBe("parla-timings.csv");
});

test("token failure releases media and returns to a retryable state", async ({
  page,
}) => {
  await enableVoice(page);
  await page.route("**/api/token", (route) =>
    route.fulfill({ status: 502, json: { error: "Token unavailable" } }),
  );
  await page.evaluate(() => {
    const get = navigator.mediaDevices.getUserMedia.bind(
      navigator.mediaDevices,
    );
    navigator.mediaDevices.getUserMedia = async (options) =>
      (window.testStream = await get(options));
  });
  await page.click("#start");
  await page.getByText("Allow and start").click();
  await expect(page.getByRole("alert")).toHaveText("Token unavailable");
  await expect(page.locator("#start")).toBeVisible();
  expect(await page.evaluate(() => window.testStream.active)).toBe(false);
});
