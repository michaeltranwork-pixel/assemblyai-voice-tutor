import "@fontsource-variable/dm-sans/index.css";
import "@fontsource/dm-serif-display/latin-400.css";
import "./style.css";
import {
  createIcons,
  Bookmark,
  ChartNoAxesColumn,
  CircleHelp,
  ChevronDown,
  Mic,
  Rocket,
  MicOff,
  PhoneOff,
  X,
  Shuffle,
  ArrowUpRight,
  Coffee,
  MapPin,
  Hand,
  ShoppingBag,
  Utensils,
  MessagesSquare,
  Volume2,
  Turtle,
  Check,
  ArrowLeft,
} from "lucide";
import {
  languages,
  topics,
  example,
  readCard,
  TurnStats,
  type Card,
} from "./lesson";
import { VoiceCall } from "./voice";

const icons = {
  Bookmark,
  ChartNoAxesColumn,
  CircleHelp,
  ChevronDown,
  Mic,
  Rocket,
  MicOff,
  PhoneOff,
  X,
  Shuffle,
  ArrowUpRight,
  Coffee,
  MapPin,
  Hand,
  ShoppingBag,
  Utensils,
  MessagesSquare,
  Volume2,
  Turtle,
  Check,
  ArrowLeft,
};
const draw = () => createIcons({ icons, attrs: { "aria-hidden": "true" } });
const $ = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id) as T;
const dialog = document.querySelector("dialog")!;
const picker = $<HTMLSelectElement>("language");
const body = $("body");
let language = languages[0];
let pitch = false;
let configured = false;
let consent = false;
let current: VoiceCall | undefined;
let stats = new TurnStats();
let latest: Card | undefined;
let saved: Card[] = [];
let offset = 0;
try {
  const data = JSON.parse(localStorage.getItem("parla-book") ?? "[]");
  saved = data.filter(
    (card: Card) =>
      card &&
      languages.some((l) => l.locale === card.locale) &&
      readCard(card, card.locale),
  );
} catch {
  /* Unavailable or invalid local storage: use memory only. */
}

function element(tag: string, text: string, cls = "") {
  const el = document.createElement(tag);
  el.className = cls;
  el.textContent = text;
  return el;
}
function button(text: string, action: () => void, icon?: string) {
  const el = document.createElement("button");
  el.textContent = text;
  if (icon) {
    const i = document.createElement("i");
    i.dataset.lucide = icon;
    el.prepend(i);
  }
  el.onclick = action;
  return el;
}
function modal(title: string, ...nodes: HTMLElement[]) {
  $("title").textContent = title;
  body.replaceChildren(...nodes);
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
  draw();
}
$("close").onclick = () => dialog.close();
dialog.onclose = () => window.speechSynthesis?.cancel();
dialog.onclick = (e) => {
  if (e.target === dialog && !dialog.matches(":hover")) dialog.close();
};

function same(a: Card, b: Card) {
  return a.locale === b.locale && a.phrase === b.phrase;
}
function phraseCard(card: Card, inBook = false) {
  const container = element("article", "", "phrase");
  const text = element("h3", "");
  card.phrase
    .trim()
    .split(/\s+/)
    .forEach((word, index) => {
      if (index) text.append(" ");
      text.append(element("span", word));
    });
  text.lang = card.locale;
  const label = languages.find((l) => l.locale === card.locale)!;
  const controls = element("div", "", "controls");
  const notice = element("small", "");
  notice.setAttribute("role", "status");
  const play = (rate: number) => {
    const speech = window.speechSynthesis;
    const unavailable = `Install a ${label.name} speech voice in your device settings to play examples.`;
    if (!speech) {
      notice.textContent = unavailable;
      return;
    }
    speech.cancel();
    const line = new SpeechSynthesisUtterance(card.phrase);
    line.lang = card.locale;
    line.rate = rate;
    line.onerror = (e) => {
      if (!["interrupted", "canceled"].includes(e.error))
        notice.textContent = unavailable;
    };
    line.onstart = () => {
      notice.textContent = "Playing with your device voice…";
    };
    line.onend = () => {
      notice.textContent = "";
    };
    speech.speak(line);
  };
  const exists = saved.some((c) => same(c, card));
  if (!current)
    controls.append(
      button("Listen", () => play(1), "volume-2"),
      button("Slow", () => play(0.65), "turtle"),
    );
  controls.append(
    button(
      exists ? "Remove" : "Save",
      () => {
        saved = exists ? saved.filter((c) => !same(c, card)) : [card, ...saved];
        try {
          localStorage.setItem("parla-book", JSON.stringify(saved));
        } catch {
          warn("Browser storage unavailable. Changes will last until reload.");
        }
        if (inBook) showBook();
        else container.replaceWith(phraseCard(card));
        if (latest) showLesson(latest);
        draw();
      },
      exists ? "check" : "bookmark",
    ),
  );
  container.append(
    element("small", `${label.flag} ${label.name}`),
    text,
    element("p", card.meaning),
    element("p", card.tip, "tip"),
    controls,
    notice,
  );
  return container;
}
function showBook() {
  modal(
    "Phrasebook",
    element(
      "p",
      saved.length
        ? "Saved in this browser only."
        : "Open an example or learn a phrase in a call, then select Save to keep it here.",
    ),
    ...saved.map((card) => phraseCard(card, true)),
  );
}
$("book").onclick = showBook;

function renderHome() {
  $("target").textContent = language.name;
  $("flag").textContent = language.flag;
  $("greeting").textContent = pitch ? "Pitch lab" : language.hello;
  $("prompt").textContent = pitch
    ? `Pitch your startup in English. Practice the ${language.name} version with an investor.`
    : `What would you like to say in ${language.name}?`;
  $("mode").replaceChildren(
    ...button(
      pitch ? "Back to tutor" : "Pitch lab",
      () => {},
      pitch ? "arrow-left" : "rocket",
    ).childNodes,
  );
  $("tiles").replaceChildren();
  const symbols = [
    "coffee",
    "map-pin",
    "hand",
    "utensils",
    "shopping-bag",
    "messages-square",
  ];
  for (let n = 0; n < 3; n++) {
    const i = (offset + n) % topics.length;
    const [category, meaning] = topics[i];
    const tile = button("", () =>
      modal("Practice phrase", phraseCard(example(language, i))),
    );
    const row = element("div", "", "topic");
    const icon = document.createElement("i");
    icon.dataset.lucide = symbols[i];
    const arrow = document.createElement("i");
    arrow.dataset.lucide = "arrow-up-right";
    row.append(icon, element("span", category), arrow);
    tile.append(row, element("strong", `“${meaning}”`));
    $("tiles").append(tile);
  }
  draw();
}
for (const l of languages) picker.add(new Option(l.name, l.locale));
picker.onchange = () => {
  language = languages[picker.selectedIndex];
  renderHome();
};
$("mode").onclick = () => {
  pitch = !pitch;
  renderHome();
};
$("shuffle").onclick = () => {
  offset = (offset + 3) % topics.length;
  renderHome();
};

function howTo() {
  modal(
    "How it works",
    element(
      "p",
      "Choose a language, then select Start talking. Ask in English: “How do I ask for the check politely?” Repeat the phrase or interrupt with “Slower, please.”",
    ),
    element(
      "p",
      "Pitch lab turns the tutor into an investor. Describe your startup, learn a short pitch in your chosen language, then handle a follow-up question.",
    ),
    element(
      "p",
      "Try a phrase uses curated examples and device speech synthesis, not AssemblyAI. Live calls require a server key. Saved phrases stay in this browser.",
    ),
    element(
      "p",
      "Session stats are timing measurements, not pronunciation scores.",
    ),
  );
}
function setup() {
  if (configured) return howTo();
  const local = ["localhost", "127.0.0.1"].includes(location.hostname);
  modal(
    "Set up live voice",
    element(
      "p",
      "Live conversations need an AssemblyAI API key on the server. Keep the key out of the browser.",
    ),
    element(
      "p",
      local
        ? "Follow the README to set ASSEMBLYAI_API_KEY through 1Password, restart the server, then refresh this page."
        : "The app owner can add ASSEMBLYAI_API_KEY in Apps → App Secrets. Then refresh this page.",
    ),
    element(
      "p",
      "No key yet? Try a sample phrase with your device’s speech voice.",
    ),
    button(
      "Try an example",
      () => modal("Practice phrase", phraseCard(example(language, offset))),
      "volume-2",
    ),
  );
}
$("help").onclick = howTo;
$("setup").onclick = setup;
$("stats").onclick = () => {
  const ms = (n?: number) => (n === undefined ? "—" : `${n} ms`);
  const list = element("dl", "");
  for (const [k, v] of Object.entries({
    "Learner turns": stats.turns,
    "Interrupted replies": stats.interruptions,
    "Timed turns": stats.samples.length,
    Median: ms(stats.percentile(0.5)),
    "95th percentile": ms(stats.percentile(0.95)),
  }))
    list.append(element("dt", k), element("dd", String(v)));
  const notes = element(
    "p",
    "Current or last call. From final transcript to browser playback start, including cached replays. Excludes endpoint detection and speaker hardware delay. Small samples are descriptive only.",
  );
  const download = button("Download timings", () => {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(
      new Blob(
        [
          [
            "sample,final_transcript_to_playback_ms",
            ...stats.samples.map((x, i) => `${i + 1},${x}`),
          ].join("\n"),
        ],
        { type: "text/csv" },
      ),
    );
    link.download = "parla-timings.csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  });
  download.disabled = !stats.samples.length;
  modal("Session stats", list, notes, download);
};

function warn(message = "") {
  $("warning").hidden = !message;
  $("warning").textContent = message;
}
function showLesson(card: Card) {
  latest = card;
  $("lesson").hidden = false;
  $("lesson").replaceChildren(phraseCard(card));
  draw();
}
function clear() {
  latest = undefined;
  $("lesson").replaceChildren();
  $("lesson").hidden = true;
  $("messages").replaceChildren();
  $("conversation").hidden = true;
  window.speechSynthesis?.cancel();
}
$("clear").onclick = clear;
function caption(who: string, text: string, partial: boolean) {
  const log = $("messages");
  const line = log.querySelector(".partial") ?? element("p", "");
  line.className = partial ? "partial" : "";
  line.replaceChildren(element("b", who), element("span", text));
  if (!line.isConnected) log.append(line);
  log.scrollTop = log.scrollHeight;
}
function active(on: boolean) {
  $("hero").classList.toggle("calling", on);
  $("hint").textContent = pitch
    ? "Pitch your startup in one breath. Who do you help, and how?"
    : `Ask how to say a phrase in ${language.name}. Say “slower” to replay.`;
  picker.disabled = on;
  $("welcome").hidden = $("examples").hidden = $("clear").hidden = on;
  $("live").hidden = !on;
  $("conversation").hidden = !on && !latest && !$("messages").childElementCount;
  $("mute").setAttribute("aria-pressed", "false");
  $("mute").querySelector("span")!.textContent = "Mute";
}
function start() {
  if (current) return;
  if (!configured) return setup();
  if (!consent) {
    const accept = button(
      "Allow and start",
      () => {
        consent = true;
        dialog.close();
        start();
      },
      "mic",
    );
    accept.className = "primary";
    return modal(
      "Before you start",
      element(
        "p",
        "Live calls send audio to AssemblyAI and text to its LLM Gateway and model provider. Avoid sensitive details. Usage is billed to the configured account.",
      ),
      element(
        "p",
        "Sessions last up to 10 minutes. Select End session to disconnect. This notice applies until you refresh.",
      ),
      accept,
    );
  }
  if (!window.AudioContext || !navigator.mediaDevices?.getUserMedia)
    return warn("Use a browser with microphone support on localhost.");
  clear();
  warn();
  active(true);
  $("state").textContent = "Starting…";
  $<HTMLButtonElement>("mute").disabled = true;
  current = new VoiceCall(language, pitch, {
    status: (message) => {
      $("state").textContent = message;
      if (message === "Listening")
        $<HTMLButtonElement>("mute").disabled = false;
    },
    caption,
    card: showLesson,
    highlight: (index) => {
      const words = $("lesson").querySelectorAll("h3 span");
      words.forEach((word, i) => word.classList.toggle("spoken", i === index));
    },
    ended: (reason) => {
      current = undefined;
      active(false);
      if (latest) showLesson(latest);
      if (reason) warn(reason);
    },
  });
  stats = current.stats;
  void current.start();
}
$("start").onclick = start;
$("end").onclick = () => current?.end();
$("mute").onclick = () => {
  const muted = $("mute").getAttribute("aria-pressed") !== "true";
  current?.mute(muted);
  $("mute").setAttribute("aria-pressed", String(muted));
  $("mute").querySelector("span")!.textContent = muted ? "Unmute" : "Mute";
};
window.addEventListener("pagehide", () => current?.end());
renderHome();
fetch("/api/status")
  .then((res) => res.json())
  .then((data) => {
    configured = data.configured;
    $("setup").textContent = configured
      ? "Live voice ready"
      : "Set up live voice";
  })
  .catch(() =>
    warn("Voice server unavailable. Practice phrases are still available."),
  );
