import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import sirv from "sirv";
import { lesson, speech, InvalidInput } from "./provider.mjs";

export function createApp(
  key = process.env.ASSEMBLYAI_API_KEY,
  request = fetch,
) {
  return createServer(createHandler({ key, request }));
}

// Hosted API routes run behind Grok Build sign-in. Only the local server
// serves static assets and only it should see a localhost Host header.
export function createHandler({
  hosted = false,
  key = process.env.ASSEMBLYAI_API_KEY,
  request = fetch,
} = {}) {
  // API-only tests and the live check do not require a front-end build.
  let assets;
  const limits = new Map([
    ["/api/token", 6],
    ["/api/lesson", 30],
    ["/api/speech", 60],
  ]);
  const issued = new Map();
  return async (req, res) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; connect-src 'self' wss://streaming.assemblyai.com; media-src 'self' data:; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'",
    );
    function json(status, data) {
      res.writeHead(status, {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      });
      res.end(JSON.stringify(data));
    }
    const host = req.headers.host;
    if (!hosted && !/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host))
      return json(403, { error: "Local access only." });
    const path = req.url.split("?")[0];
    if (path === "/api/status") return json(200, { configured: Boolean(key) });
    if (!limits.has(path)) {
      if (hosted) return json(404, { error: "Unknown route." });
      assets ??= sirv(fileURLToPath(new URL("./dist", import.meta.url)));
      return assets(req, res);
    }
    // Hosting rewrites Host to its upstream address, not the browser origin.
    const site = req.headers["sec-fetch-site"];
    const origin = req.headers.origin;
    const allowed = hosted
      ? site === undefined
        ? !!origin && origin !== "null"
        : site === "same-origin" || site === "none"
      : origin === `http://${host}`;
    if (req.method !== "POST" || !allowed) {
      return json(403, { error: "Start a session from Parla." });
    }
    if (!key)
      return json(503, {
        error: "Live voice needs an AssemblyAI key. Try a sample phrase.",
      });
    const now = Date.now();
    const recent = (issued.get(path) ?? []).filter((t) => now - t < 60000);
    if (recent.length >= limits.get(path))
      return json(429, { error: "Too many requests. Try again in a minute." });
    issued.set(path, [...recent, now]);
    const controller = new AbortController();
    res.on("close", () => {
      if (!res.writableEnded) controller.abort();
    });
    async function post(url, body) {
      const response = await request(url, {
        method: "POST",
        headers: { Authorization: key, "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.any([
          controller.signal,
          AbortSignal.timeout(15000),
        ]),
      });
      if (!response.ok) throw Error("Provider declined request");
      return response;
    }
    try {
      if (path !== "/api/token") {
        let data = "";
        if (hosted && req.body !== undefined) {
          data =
            typeof req.body === "string" ? req.body : JSON.stringify(req.body);
        } else {
          req.setEncoding("utf8");
          for await (const chunk of req) {
            data += chunk;
            if (data.length > 16000) break;
          }
        }
        if (data.length > 16000)
          return json(413, { error: "Lesson too long." });
        let input;
        try {
          input = JSON.parse(data);
        } catch {
          throw new InvalidInput();
        }
        if (!input || typeof input !== "object") throw new InvalidInput();
        const run = path === "/api/lesson" ? lesson : speech;
        return json(200, await run(input, post));
      }
      const response = await post("https://token.assemblyai.com/v1/token", {
        product: "streaming",
        expires_in_seconds: 60,
        max_session_duration_seconds: 600,
        access: Object.fromEntries(
          ["sync", "dictation", "tts", "llm_gateway", "speech_to_speech"].map(
            (k) => [k, { enabled: false }],
          ),
        ),
      });
      const { token } = await response.json();
      if (typeof token !== "string" || !token) throw Error("Missing token");
      return json(200, { token });
    } catch (e) {
      if (e instanceof InvalidInput)
        return json(400, { error: "Invalid lesson request." });
      return json(502, {
        error: `AssemblyAI ${path.slice(5)} request failed. Check your key, account access and network.`,
      });
    }
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 3000);
  createApp().listen(port, "127.0.0.1", () =>
    console.log(`Parla → http://localhost:${port}`),
  );
}
