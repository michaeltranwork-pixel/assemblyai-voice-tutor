import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

// One case is the same learner/task/condition on both stacks. A failed
// attempt still counts toward cost and success, even with no audible reply.
export function compare(pairs) {
  const ids = new Set();
  if (!Array.isArray(pairs) || !pairs.length)
    throw Error("Expected paired trials");
  for (const { id, incumbent, parla } of pairs) {
    if (typeof id !== "string" || !id.trim() || ids.has(id))
      throw Error("Missing or duplicate trial id");
    ids.add(id);
    for (const row of [incumbent, parla]) {
      if (
        !row ||
        typeof row.success !== "boolean" ||
        !Number.isFinite(row.costUsd) ||
        row.costUsd < 0 ||
        !(
          (row.firstAudioMs === null && !row.success) ||
          (Number.isFinite(row.firstAudioMs) && row.firstAudioMs >= 0)
        )
      ) {
        throw Error(`Invalid or incomplete trial: ${id}`);
      }
    }
  }
  function report(key) {
    const rows = pairs.map((pair) => pair[key]);
    const successes = rows.filter((row) => row.success).length;
    const timings = rows
      .map((row) => row.firstAudioMs)
      .filter((t) => t !== null)
      .sort((a, b) => a - b);
    const percentile = (p) =>
      timings[Math.ceil(timings.length * p) - 1] ?? null;
    return {
      successes,
      attempts: rows.length,
      noAudio: rows.length - timings.length,
      p50Ms: percentile(0.5),
      p95Ms: percentile(0.95),
      usdPerSuccess: successes
        ? rows.reduce((total, row) => total + row.costUsd, 0) / successes
        : null,
    };
  }
  return {
    incumbent: report("incumbent"),
    parla: report("parla"),
    recovered: pairs
      .filter((p) => !p.incumbent.success && p.parla.success)
      .map((p) => p.id),
    regressed: pairs
      .filter((p) => p.incumbent.success && !p.parla.success)
      .map((p) => p.id),
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (!process.argv[2])
    throw Error("Usage: node eval/score.mjs path/to/paired.json");
  console.log(
    JSON.stringify(
      compare(JSON.parse(await readFile(process.argv[2], "utf8"))),
      null,
      2,
    ),
  );
}
