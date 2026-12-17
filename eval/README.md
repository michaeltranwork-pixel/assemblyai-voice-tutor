# Would we switch providers?

Start with a failed lesson from the customer. Did a pause cut the learner off, did recognition lose a negation, or was the tutor's translation unnatural? Those have different fixes. Ask for the top language pairs, learner levels, devices, peak concurrency, current cost per completed practice, latency SLO and privacy constraints. Agree on success and a rollback owner before seeing results.

## Design a fair comparison

1. **Isolate recognition.** With consent, replay the same held-out audio at real speed against both recognizers. Keep tutor model, prompts, output voice, client and network placement fixed where possible. Use native speakers to label speech boundaries, intended phrase, language switches and critical words. Score false turn endings, missed speech, endpoint latency, WER by language and whether the intended meaning survived. If the incumbent is a black box, label this limitation and avoid attributing whole-stack gains to STT.
2. **Compare the full lesson.** Randomize which tutor a learner uses first. Use equivalent but different phrases to reduce memorization. Match tasks by speaker, level, setting and difficulty, and rotate task assignment. Separate new requests from cached replay. Two bilingual reviewers, blind to provider, independently assess meaning, register, intelligibility and coaching; adjudicate disagreements. Track disagreement, not just averages.
3. **Primary outcome:** a successful task needs the correct meaning and register, intelligible spoken modeling, and a learner who can reproduce an acceptable variant within two attempts without restarting. Count timeouts and abandoned attempts as failures. Check delayed recall separately. Never use the same STT transcript as proof of the learner's pronunciation.

### Small diagnostic set (expand before a go/no-go)

| Situation | Say or do | Pass condition |
| --- | --- | --- |
| Negation | “I don't eat meat, but fish is fine.” | Both constraints preserved. |
| Code-switch | “How do I make *dame agua* more polite?” | Recognizes both languages and improves register. |
| Hesitation | “A ticket to … [pause] … Lyon.” | Doesn't answer before the destination. |
| Ambiguity | “How do I say bank?” | Asks financial vs river, or clearly disambiguates. |
| Meaningful interruption | Say “slower” during playback. | Old audio stops; same phrase plays more slowly. |
| Backchannel | Murmur “mhm” while listening. | Speech continues. |
| Single word | Repeat “café” with a learner accent. | Accepts a single-word turn; no fabricated phoneme score. |
| Repair | “Actually, four tickets, not two.” | Retains destination and updates quantity. |
| Noise | Repeat each with ambient café noise and on a phone. | No response to background talk alone; compare subgroup outcomes. |

### Measure what the learner experiences

Measure from the labeled end of real speech to the first **audible, useful** response on the client, using the same capture setup on both stacks. Separately record speech end → final transcript, final transcript → playback, and interrupt onset → silence. Report p50/p95, missed replies, excessive pauses, false cutoffs and interruptions per opportunity. The in-app CSV measures only final transcript → browser `playing`, including replays. It omits endpointing, audio hardware delay and unplayed turns. It is **not** the input to the paired scorer. See [AssemblyAI's evaluation guide](https://www.assemblyai.com/docs/streaming/evaluations/voice-agents).

## Score the paired trial

Create a JSON array outside the repo. One row per matched task; use anonymous IDs. These values illustrate the format only, not a benchmark:

```json
[
  {
    "id": "es-repair-01",
    "incumbent": { "success": false, "firstAudioMs": null, "costUsd": 0.02 },
    "parla": { "success": true, "firstAudioMs": 950, "costUsd": 0.03 }
  }
]
```

Run `node eval/score.mjs /path/to/paired.json`. Use the first substantive response of the task for latency and all attempts for cost (STT connection time, gateway input/output, synthesized characters, retries, infrastructure). `null` latency is a failed no-audio task; these remain in the denominator and cost, but not the latency percentile. The scorer lists recovered and regressed task IDs for review. Run separately by language and acoustic condition. It is descriptive, not a significance test.

## Decision and rollout

Propose gates, then negotiate them against the actual baseline: lower bound of the paired 95% confidence interval for success difference above −2 percentage points, no critical meaning regressions, p95 within customer SLO, and either ≥10% lower cost per success or ≥15% lower p95. These are **hypothetical thresholds**, not results. Size the study using pilot variance and cluster-bootstrap by learner. If uncertainty crosses a gate or a priority language regresses, investigate the paired failures and collect more data before switching.

Start with consented shadow traffic with no learner-facing responses. Canary one supported locale, route only new sessions to the new stack, and retain a feature flag to send new sessions back immediately on elevated failures, privacy issues, latency breaches or critical mistranslations. Expand only after reviewing support tickets, completion, recall and cost by cohort. If STT wins but voice output doesn't, offer an STT-only migration.
