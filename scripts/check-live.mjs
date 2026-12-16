// An opt-in billable smoke test. Never print headers, URLs, response bodies,
// errors, transcripts or socket close reasons (they may contain private data).
import { createApp } from "../server.mjs";
import { once } from "node:events";

if (!process.env.ASSEMBLYAI_API_KEY) {
  console.error(
    "Missing ASSEMBLYAI_API_KEY. See the 1Password instructions in README.md.",
  );
  process.exit(1);
}
const server = createApp().listen(0, "127.0.0.1");
await once(server, "listening");
const origin = `http://127.0.0.1:${server.address().port}`;
async function api(route, input) {
  const response = await fetch(`${origin}/api/${route}`, {
    method: "POST",
    headers: { origin, "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!response.ok) throw Error();
  return response.json();
}

function transcribe(wav, token) {
  // The synthesis route returns mono PCM16 WAV at 24 kHz. Send 50 ms
  // frames at that rate plus trailing silence for automatic endpointing.
  const pcm = Buffer.concat([
    Buffer.from(wav, "base64").subarray(44),
    Buffer.alloc(96000),
  ]);
  const url = new URL("wss://streaming.assemblyai.com/v3/ws");
  url.search = new URLSearchParams({
    sample_rate: "24000",
    speech_model: "assemblyai-stt-3-7-realtime-agent",
    mode: "balanced",
    token,
  });
  const ws = new WebSocket(url);
  let timer;
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(reject, 20000);
    ws.onerror = ws.onclose = () => reject();
    ws.onmessage = ({ data }) => {
      let e;
      try {
        e = JSON.parse(data);
      } catch {
        reject();
        return;
      }
      if (e.type === "Error") reject();
      if (e.type === "Begin") {
        let offset = 0;
        timer = setInterval(() => {
          if (ws.readyState !== WebSocket.OPEN || offset + 2400 > pcm.length)
            return clearInterval(timer);
          ws.send(pcm.subarray(offset, offset + 2400));
          offset += 2400;
        }, 50);
      }
      if (e.type === "Turn" && e.end_of_turn && e.transcript) {
        clearTimeout(timeout);
        resolve(e.transcript);
      }
    };
    timeout.unref();
  }).finally(() => {
    clearInterval(timer);
    if (ws.readyState === WebSocket.OPEN)
      ws.send(JSON.stringify({ type: "Terminate" }));
    ws.close();
  });
}

let step = "English TTS";
try {
  const { wav } = await api("speech", {
    locale: "en",
    text: "How do I say good morning in Spanish?",
  });
  console.log("PASS: English TTS");
  step = "streaming token";
  const { token } = await api("token", {});
  step = "streaming STT";
  const content = await transcribe(wav, token);
  console.log("PASS: streaming STT returned a final turn");
  step = "LLM Gateway";
  const card = await api("lesson", {
    locale: "es-ES",
    pitch: false,
    history: [{ role: "user", content }],
  });
  if (!card.phrase) throw Error();
  console.log("PASS: LLM Gateway returned a phrase card");
  step = "Spanish TTS";
  const result = await api("speech", { locale: "es-ES", text: card.phrase });
  console.log("PASS: Spanish TTS");
  console.log(
    result.words.length
      ? "PASS: word timings"
      : "NOTE: optional timings absent",
  );
} catch {
  console.error(`FAIL: ${step}. Check access, credits and network.`);
  process.exitCode = 1;
} finally {
  server.close();
}
