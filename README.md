# Parla — learn a phrase by speaking

Ask in English, hear a natural phrase in Spanish, French, Italian, German or Portuguese, then try it yourself. Follow the words as the tutor speaks. Interrupt with “slower, please” and the same audio plays at 75% speed without changing pitch or making another synthesis call.

**Try it:** “How do I ask for a table for two, politely?” → “Slower, please.” → repeat the phrase → “How about a table for four?” Save a card to revisit it. In **Pitch lab**, describe a startup in English and practice a one-breath pitch and an investor follow-up in another language.

## Run locally

Use Node.js 22.18+ (or current LTS), npm and Chrome or Edge. Run these commands in the project root.

```sh
npm ci
npm start
```

Open [localhost:3000](http://localhost:3000). Without credentials, **Try a phrase** has 30 authored examples, browser speech synthesis (requires an installed voice) and a local phrasebook. It does **not** transcribe or call AssemblyAI. A real conversation requires the setup below.

### Live conversations

1. Use an [AssemblyAI account](https://www.assemblyai.com/dashboard) with credits and access to streaming STT, LLM Gateway and TTS. These are billable. No separate model-provider key is needed.
2. Store your API key in 1Password. Install and sign into the [1Password CLI](https://developer.1password.com/docs/cli/get-started/). Copy the example below once. Adjust the `op://` reference in `.env` to your vault, item and field (default `Private/AssemblyAI/credential`). Use a reference only, never a raw key. Don't prefix it with `VITE_`.
3. Stop the keyless process if running, then:

```sh
cp .env.example .env
op run --env-file=.env -- npm run check:live
op run --env-file=.env -- npm start
```

The optional live check synthesizes a fixed English question, streams it back through speech recognition, requests a Spanish lesson, and synthesizes the answer. It prints stage-level results only. It incurs API usage and does not test your mic, pronunciation quality or browser playback. The regular tests never require a key.

4. Open [localhost:3000](http://localhost:3000), select a language, click **Start talking**, accept the notice and allow mic access. **Speak first** when you see Listening. Headphones help with echo. Select **End session** before switching languages. The call limit is 10 minutes.

If `Set up live voice` is still shown, restart the server through `op run` and reload. `Live voice ready` means the variable is present, not that the account has been verified. For a failed live check, confirm account access/credits and that the selected model is available. If cards work but device replay does not, install an OS voice for that language. Use localhost, not a LAN address or `file://`.

## Hosted review

Publish the project root as a private Grok Build app. Vite serves the built UI, and `api/[route].js` runs the voice API behind platform sign-in. Use **Apps → App Secrets** to supply a fresh personal `ASSEMBLYAI_API_KEY` for the app; the local `.env` is not deployed. Without the secret, the practice cards still work. All authorized viewers use the same billing account. The request limits are per server instance, not a global spending cap. Keep access private and configure usage alerts.

After publishing, open `/api/status` while signed in. It should return `{"configured":true}` if the key is present, or `{"configured":false}` otherwise. This check does not call AssemblyAI. A function error here indicates a hosting issue, not an LLM Gateway denial. Keep the API's imports plain JavaScript: `npm test` loads the hosted entry point with Node's TypeScript support disabled.

## How it works

This is an explicit three-stage pipeline. The managed Voice Agent API is [deprecated](https://www.assemblyai.com/changelog), so this build uses AssemblyAI's [custom voice agent path](https://www.assemblyai.com/docs/voice-agents/assemblyai-stt-3-7-realtime-agent-api). Each stage can be measured or swapped independently in a customer evaluation.

1. **Hear the learner.** `voice-api.mjs` mints a [temporary token](https://www.assemblyai.com/docs/temporary-tokens) with a 60-second redemption window and other products disabled. `public/capture.js` converts the actual mic rate into 50 ms mono PCM16 frames at 16 kHz. `src/voice.ts` sends them directly over the v3 WebSocket to `assemblyai-stt-3-7-realtime-agent`. Balanced turn detection, automatic code-switching and a contextual prompt leave room for mixed English/target speech. I don't boost the expected answer as a keyterm: it could hide the learner's mistake.
2. **Decide what to teach.** Partial transcripts replace one line; only a final turn triggers generation. `provider.mjs` sends bounded history to [LLM Gateway structured outputs](https://www.assemblyai.com/docs/llm-gateway/structured-outputs) using `gemini-2.5-flash-lite`. The schema couples a phrase, meaning and coaching cue. Ambiguous requests can return a spoken clarification instead. There is no acoustic pronunciation score: the model sees text.
3. **Model the phrase.** The server requests [TTS with word timings](https://www.assemblyai.com/docs/tts/word-boundaries) for the phrase and English cue concurrently, using each language's default voice on `assemblyai-tts-1-1`. It collects one short clip at a time into PCM WAV before playback. This trades some latency for highlighting from the first word. Timings are optional; no alignment means plain text, not guessed timestamps. The browser uses the playback clock, so the highlight stays with slow replay. After a session, Listen/Slow use the browser voice instead.
4. **Yield the floor.** On a substantive new transcript the browser cancels pending work, pauses audio and clears highlights. “Mhm” alone during a reply is ignored, but a single word like “café” can be practice. “Again” and “slower” reuse the last phrase clip in memory. End stops tracks and sends `Terminate`. A dropped socket requires a fresh session.

**Boundaries:** The local server binds to loopback, validates the request origin, limits requests and serves only `dist/`. The hosted API relies on platform sign-in and rejects cross-site writes. Neither server logs audio, keys or transcripts. Live audio goes to AssemblyAI; lesson text goes to its Gateway/model provider and synthesis service. Check provider retention and residency terms before using customer data. Only explicitly saved cards persist in this browser; remove them from Phrasebook. Device voices can use remote synthesis. Don't expose this server publicly: add authentication, per-user quotas, consent and retention controls first.

## Verify and evaluate

```sh
npm run build
npm test
npx playwright install chromium
npm run test:browser
```

Unit tests cover audio conversion, provider contracts, card validation and scoring. Chromium runs the real worklet and media player with a synthetic microphone and scripted network responses. Neither suite proves live service quality. Run the live check and an actual conversation before recording.

**Session stats** shows final transcript → playback start, not total end-of-speech latency. Export the CSV for diagnostics. See [the evaluation plan and paired scorer](eval/README.md) for how to compare against a production baseline, and [the demo outline](DEMO.md) for a short walkthrough.
