import { z } from "zod";
import { fixture } from "../workflows/nodes/echo";

const run = { id: z.uuid() };
const step = { index: z.int().min(0).max(100) };
const success = {
  status: z.literal("succeeded"),
  error: z.literal("").nullish(),
};
const event = z.discriminatedUnion("object", [
  z.object({ object: z.literal("run.started"), ...run }),
  z.object({ object: z.literal("step.started"), ...step }),
  z.object({ object: z.literal("step.completed"), ...step, ...success }),
  z.object({
    object: z.literal("run.completed"),
    ...run,
    ...success,
    elapsed_seconds: z.number().min(0).max(86400).optional(),
    outputs: z.object({
      caseId: z.literal(fixture.caseId),
      ids: z
        .array(z.string())
        .length(fixture.ids.length)
        .refine((ids) => ids.every((id, i) => id === fixture.ids[i])),
    }),
  }),
]);
export async function* frames(
  body: ReadableStream<Uint8Array>,
  signal?: AbortSignal,
  maxBytes = 262144,
) {
  const reader = body.getReader();
  const cancel = () => {
    void reader.cancel().catch(() => undefined);
  };
  signal?.addEventListener("abort", cancel, { once: true });
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let buffer = "",
    bytes = 0;
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) throw Error("Interrupted");
      bytes += chunk.value.length;
      if (bytes > maxBytes) throw Error("Oversize response");
      buffer += decoder.decode(chunk.value, { stream: true });
      const blocks = buffer.split(/\r?\n\r?\n/);
      buffer = blocks.pop() ?? "";
      for (const block of blocks) {
        const data = block
          .split(/\r?\n/)
          .filter((line) => line.startsWith("data:"))
          .map((line) => line.slice(5).trimStart());
        if (data.length) yield data.join("\n");
      }
    }
  } finally {
    signal?.removeEventListener("abort", cancel);
    await reader.cancel();
  }
}
export async function* events(
  body: ReadableStream<Uint8Array>,
  signal?: AbortSignal,
) {
  let id: string | undefined;
  let complete:
    | Extract<z.infer<typeof event>, { object: "run.completed" }>
    | undefined;
  const finished = new Set<number>();
  const seen = new Set<string>();
  for await (const data of frames(body, signal)) {
    if (data === "[DONE]") {
      if (!complete) throw Error("No result");
      yield {
        kind: "completed",
        outputs: complete.outputs,
        serviceMs:
          complete.elapsed_seconds === undefined
            ? undefined
            : Math.round(complete.elapsed_seconds * 1000),
      };
      return;
    }
    const frame = event.parse(JSON.parse(data));
    const key = JSON.stringify(frame);
    if (seen.has(key)) continue;
    if (frame.object === "step.started" && finished.has(frame.index)) continue;
    if (frame.object === "step.completed") finished.add(frame.index);
    seen.add(key);
    if (complete || (!id && frame.object !== "run.started"))
      throw Error("Unexpected event");
    switch (frame.object) {
      case "run.started":
        if (id) throw Error("Multiple runs");
        id = frame.id;
        yield { kind: "started", id };
        break;
      case "run.completed":
        if (frame.id !== id) throw Error("Wrong run");
        complete = frame;
        break;
      case "step.started":
      case "step.completed":
        yield {
          kind: "step",
          index: frame.index,
          status: frame.object === "step.started" ? "started" : "completed",
        };
    }
  }
}
