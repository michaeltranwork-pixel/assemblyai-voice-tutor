# Demo outline — aim for 6½ minutes

Record your own commentary and the browser audio. Use headphones, enable tab/system audio in the recorder, and test a short recording. Start with a clean phrasebook and the live server running. Keep credentials, dashboard, terminal and notifications off screen. Do not present the keyless examples or test fixtures as a live call.

**0:00–0:30 · Frame the customer problem.** A translation can be correct yet useless if it interrupts a hesitant beginner or speaks too fast. Can a learner ask, hear, interrupt and successfully repeat?

**0:30–2:15 · Live Spanish lesson.** Choose Spanish, start the call, then say “How do I politely ask for a table for two?” Show the phrase, word highlights and meaning. While it speaks, say “Slower, please.” Repeat the phrase yourself. Ask “What if there are four of us?” Save a card, end the call and open Phrasebook. Explain any recognition errors you encounter rather than treating the transcription as an accent score.

**2:15–3:30 · Trace one turn.** Show `src/voice.ts` and `provider.mjs`. Point out the STT WebSocket, replaceable partials, final-only generation, structured lesson response and separate target/English voices. Explain why short clips are buffered for timing, and why replay can reuse the same audio without another generation request. Contrast “mhm” with a meaningful one-word interruption.

**3:30–5:20 · Win the evaluation.** Open Session stats. Identify exactly what is and isn't timed; a cached replay isn't a new translation. Show `eval/README.md`. Pick a costly failure, such as losing “not” in a dietary restriction. Describe matched replay, blind bilingual review, learner success within two attempts, audible p95 and cost per success. Walk through one migration gate and one rollback trigger. No invented incumbent numbers.

**5:20–6:15 · Founder demo.** Switch to French and Pitch lab. “We help independent cafés predict tomorrow's demand so they throw out less food.” Try the short pitch and answer the follow-up. Show how the same conversation engine changes role without a separate stack.

**6:15–6:30 · Close.** State what you would test next with real customer audio. Check the recording is under eight minutes, verify reviewer access to both links, then send the repository and recording through the original thread.
