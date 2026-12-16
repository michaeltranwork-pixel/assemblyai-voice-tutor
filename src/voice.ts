import { isFiller, TurnStats, type Card, type Language } from "./lesson";

type UI = {
  status: (message: string) => void;
  caption: (who: string, text: string, partial: boolean) => void;
  card: (card: Card) => void;
  highlight: (index: number) => void;
  ended: (reason?: string) => void;
};
type Clip = {
  wav: string;
  words: { word: string; start: number; end: number }[];
};
type Message = { role: "user" | "assistant"; content: string };
type StreamEvent = {
  type: string;
  turn_order: number;
  transcript?: string;
  end_of_turn?: boolean;
  turn_is_formatted?: boolean;
};

async function api<T>(
  path: string,
  body: object,
  signal: AbortSignal,
): Promise<T> {
  const response = await fetch(`/api/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  const data = await response.json();
  if (!response.ok) throw Error(data.error || "Voice service unavailable.");
  return data;
}

export class VoiceCall {
  private ctx = new AudioContext();
  private mic?: MediaStream;
  private ws?: WebSocket;
  private ready = false;
  private closed = false;
  private timeout?: number;
  private cancel = new AbortController();
  private response?: AbortController;
  private history: Message[] = [];
  private lastFinal = -1;
  private lastClip?: Clip;
  private player = new Audio();
  readonly stats = new TurnStats();

  constructor(
    private language: Language,
    private pitch: boolean,
    private ui: UI,
  ) {}

  async start() {
    try {
      await this.ctx.resume();
      if (this.closed) return;
      const mic = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: false,
        },
      });
      if (this.closed) {
        mic.getTracks().forEach((track) => track.stop());
        return;
      }
      this.mic = mic;
      mic.getAudioTracks()[0].onended = () =>
        this.end("Microphone disconnected.");
      this.ui.status("Connecting…");
      this.timeout = window.setTimeout(
        () => this.end("Connection timed out. Please try again."),
        20000,
      );
      await this.ctx.audioWorklet.addModule("/capture.js");
      if (this.closed) return;
      const capture = new AudioWorkletNode(this.ctx, "capture");
      this.ctx
        .createMediaStreamSource(mic)
        .connect(capture)
        .connect(this.ctx.destination);
      const { token } = await api<{ token: string }>(
        "token",
        {},
        this.cancel.signal,
      );
      if (this.closed) return;
      const url = new URL("wss://streaming.assemblyai.com/v3/ws");
      url.search = new URLSearchParams({
        speech_model: "assemblyai-stt-3-7-realtime-agent",
        sample_rate: "16000",
        mode: "balanced",
        token,
        prompt: `An English speaker learning ${this.language.name}, switching between both languages. ${this.pitch ? "The learner is pitching a startup to an investor." : ""}`,
      }).toString();
      const ws = (this.ws = new WebSocket(url));
      ws.onclose = () =>
        this.end("The connection closed. Start a new session to reconnect.");
      ws.onerror = () =>
        this.end("Voice connection failed. Check your network and try again.");
      ws.onmessage = ({ data }) => {
        try {
          this.receive(JSON.parse(data));
        } catch {
          this.end("Could not process the voice response. Please reconnect.");
        }
      };
      capture.port.onmessage = ({ data }) => {
        if (!this.ready || this.closed || ws.readyState !== WebSocket.OPEN)
          return;
        if (ws.bufferedAmount > 64000)
          return this.end("Slow connection. Please reconnect.");
        ws.send(data);
      };
    } catch (e) {
      this.end(
        e instanceof DOMException
          ? "Check microphone access in your browser and try again."
          : e instanceof Error
            ? e.message
            : "Could not start audio.",
      );
    }
  }

  mute(muted: boolean) {
    this.mic?.getAudioTracks().forEach((track) => (track.enabled = !muted));
  }
  private receive(event: StreamEvent) {
    if (event.type === "Termination") {
      this.ws?.close();
      this.end();
      return;
    }
    if (this.closed) return;
    if (event.type === "Begin") {
      clearTimeout(this.timeout);
      this.ready = true;
      this.ui.status("Listening");
      return;
    }
    if (event.type === "Error")
      return this.end("Transcription stopped. Please reconnect.");
    if (event.type !== "Turn" || event.turn_order <= this.lastFinal) return;
    const text = event.transcript?.trim();
    const final = event.end_of_turn && event.turn_is_formatted !== false;
    if (final) this.lastFinal = event.turn_order;
    if (!text) return;
    // Ignore backchannels during speech, not one-word practice or "slower".
    if (this.response && isFiller(text)) return;
    if (this.response) {
      this.stats.interruptions++;
      this.response.abort();
      this.response = undefined;
      this.ui.status("Listening");
    }
    this.ui.caption("You", text, !final);
    if (final) void this.answer(text);
  }

  private async answer(text: string) {
    const begun = performance.now();
    this.stats.turns++;
    const controller = (this.response = new AbortController());
    const signal = controller.signal;
    const locale = this.language.locale;
    this.ui.status("Thinking…");
    try {
      const slow =
        /^(?:please )?(?:say (?:it|that) )?(?:more slowly|slower|slow down)(?:,? please)?[.!?]*$/i.test(
          text,
        );
      if (
        this.lastClip &&
        (slow || /^(?:again|repeat)(?:,? please)?[.!?]*$/i.test(text))
      ) {
        await this.play(this.lastClip, signal, true, slow, begun);
        return;
      }
      this.history.push({ role: "user", content: text.slice(0, 1000) });
      this.history = this.history.slice(-11);
      const result = await api<Card | { tip: string }>(
        "lesson",
        { locale, pitch: this.pitch, history: this.history },
        signal,
      );
      if (signal.aborted) return;
      const card = "phrase" in result ? result : null;
      this.history.push({
        role: "assistant",
        content: JSON.stringify(result).slice(0, 1000),
      });
      if (card) {
        this.lastClip = undefined;
        this.ui.card(card);
      }
      const synth = (text: string, locale: string) =>
        api<Clip>("speech", { text, locale }, signal);
      // Synthesize independently so a target phrase never uses an English
      // voice. Catch early rejection while waiting for the phrase to finish.
      const coaching = synth(result.tip, "en").catch(() => null);
      if (card) {
        const clip = await synth(card.phrase, locale);
        if (signal.aborted) return;
        this.lastClip = clip;
        this.ui.caption("Parla", card.phrase, false);
        await this.play(clip, signal, true, false, begun);
      }
      const cue = await coaching;
      if (signal.aborted) return;
      this.ui.caption("Parla", result.tip, false);
      if (!cue)
        throw Error("Could not synthesize coaching audio. Check TTS access.");
      await this.play(cue, signal, false, false, card ? undefined : begun);
    } catch (e) {
      if (!signal.aborted)
        this.end(e instanceof Error ? e.message : "Voice service unavailable.");
    } finally {
      if (!signal.aborted) {
        this.response = undefined;
        this.ui.status("Listening");
      }
    }
  }

  private play(
    clip: Clip,
    signal: AbortSignal,
    highlight: boolean,
    slow: boolean,
    begun?: number,
  ) {
    return new Promise<void>((resolve, reject) => {
      const audio = this.player;
      let frame = 0;
      const tick = () => {
        const ms = audio.currentTime * 1000;
        this.ui.highlight(
          clip.words.findIndex((w) => w.start <= ms && ms < w.end),
        );
        frame = requestAnimationFrame(tick);
      };
      const cleanup = () => {
        signal.removeEventListener("abort", abort);
        audio.onplaying = audio.onended = audio.onerror = null;
        audio.pause();
        cancelAnimationFrame(frame);
        this.ui.highlight(-1);
      };
      const abort = () => {
        cleanup();
        reject(signal.reason);
      };
      const failure = () => {
        cleanup();
        reject(Error("Audio playback failed. Allow sound and retry."));
      };
      signal.addEventListener("abort", abort, { once: true });
      audio.src = "data:audio/wav;base64," + clip.wav;
      audio.preservesPitch = true;
      audio.playbackRate = slow ? 0.75 : 1;
      audio.onplaying = () => {
        audio.onplaying = null;
        if (begun !== undefined)
          this.stats.samples.push(Math.round(performance.now() - begun));
        this.ui.status(slow ? "Slow replay" : "Parla is speaking");
        if (highlight && clip.words.length) tick();
      };
      audio.onended = () => {
        cleanup();
        resolve();
      };
      audio.onerror = failure;
      audio.play().catch(() => {
        if (!signal.aborted) failure();
      });
    });
  }

  end(reason?: string) {
    if (this.closed) return;
    this.closed = true;
    this.cancel.abort();
    this.response?.abort();
    clearTimeout(this.timeout);
    const ws = this.ws;
    if (ws?.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: "Terminate" }));
      window.setTimeout(() => ws.close(), 2000);
    } else ws?.close();
    this.mic?.getTracks().forEach((track) => track.stop());
    void this.ctx.close();
    this.ui.ended(reason);
  }
}
