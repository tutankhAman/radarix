import { expect, test } from "vitest";
import { readLive } from "../../src/lib/live";

const runId = crypto.randomUUID(),
  requestId = crypto.randomUUID();
const started = { kind: "started", requestId, runId };
const stage = {
  ...started,
  kind: "stage",
  stage: "Merge",
  status: "succeeded",
  count: 4,
};
const end = { ...started, kind: "completed", result: { runId, requestId } };
function stream(...frames: object[]) {
  const { body } = new Response(
    frames.map((f) => `${JSON.stringify(f)}\n`).join(""),
  );
  if (!body) throw Error("No stream");
  return body;
}
test("late, duplicate and stale stages cannot rewind live decisions", async () => {
  const states: string[] = [];
  const data = await readLive(
    stream(
      started,
      stage,
      stage,
      { ...stage, stage: "Normalize" },
      { ...stage, stage: "Review", runId: crypto.randomUUID() },
      { ...stage, stage: "Rank", requestId: crypto.randomUUID() },
      end,
    ),
    requestId,
    (state) => states.push(state.steps.at(-1)?.stage ?? "accepted"),
  );
  expect(states).toEqual(["accepted", "Merge"]);
  expect(data.result).toEqual(end.result);
});
test("a fresh stream starts empty and cannot accept another run's output", async () => {
  const states: number[] = [];
  await expect(
    readLive(
      stream(started, {
        ...end,
        result: { ...end.result, runId: crypto.randomUUID() },
      }),
      requestId,
      (s) => states.push(s.steps.length),
    ),
  ).rejects.toThrow();
  expect(states).toEqual([0]);
  await expect(
    readLive(stream(started, stage), requestId, () => {}),
  ).rejects.toThrow();
});
