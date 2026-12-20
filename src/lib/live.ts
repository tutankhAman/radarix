import { z } from "zod";

const stages = [
  "Feed A",
  "Feed B",
  "Normalize",
  "Merge",
  "Deadline",
  "Eligibility",
  "Review",
  "Score",
  "Rank",
] as const;
const ids = { requestId: z.uuid(), runId: z.uuid() };
const frame = z.discriminatedUnion("kind", [
  z.object({ ...ids, kind: z.literal("started") }),
  z.object({
    ...ids,
    kind: z.literal("stage"),
    stage: z.enum(stages),
    status: z.enum(["succeeded", "exception"]),
    count: z.int().nonnegative().optional(),
  }),
  z.object({
    ...ids,
    kind: z.literal("completed"),
    result: z.looseObject(ids),
    retryToken: z.string().optional(),
  }),
  z.object({ kind: z.literal("interrupted"), requestId: z.uuid() }),
]);
type Step = Extract<z.infer<typeof frame>, { kind: "stage" }>;
export type Progress = { runId: string; steps: Step[] };
export async function readLive(
  body: ReadableStream<Uint8Array>,
  requestId: string,
  report: (progress: Progress) => void,
) {
  const reader = body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let buffer = "",
    active = "",
    size = 0;
  const steps: Step[] = [];
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) throw Error("Connection closed");
      size += chunk.value.length;
      if (size > 500000) throw Error("Response too large");
      buffer += decoder.decode(chunk.value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        if (!line.trim()) continue;
        const event = frame.parse(JSON.parse(line));
        if (event.requestId !== requestId) continue;
        if (event.kind === "interrupted") throw Error("Interrupted");
        if (event.kind === "started") {
          if (!active) {
            active = event.runId;
            report({ runId: active, steps: [] });
          }
          continue;
        }
        if (event.runId !== active) continue;
        if (event.kind === "completed") {
          if (
            event.result.runId !== active ||
            event.result.requestId !== requestId
          )
            throw Error("Unrelated result");
          return event;
        }
        if (steps.some((s) => s.stage === event.stage)) continue;
        const previous = steps.at(-1);
        if (
          previous &&
          stages.indexOf(previous.stage) > stages.indexOf(event.stage) &&
          previous.stage !== "Feed B"
        )
          continue;
        steps.push(event);
        report({ runId: active, steps: [...steps] });
      }
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }
}
