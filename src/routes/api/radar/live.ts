import { z } from "zod";
import { object } from "../../../contracts/feed";
import type { Snapshot } from "../../../db/store";
import { frames } from "../../../stream";
import { validateRun } from "./validate";

const stageName = z.enum([
  "Feed A",
  "Feed B",
  "Normalize",
  "Merge",
  "Deadline",
  "Eligibility",
  "Review",
  "Score",
  "Rank",
]);
const event = z.discriminatedUnion("object", [
  z.object({ object: z.literal("run.started"), id: z.uuid() }),
  z.object({ object: z.literal("step.started") }),
  z.object({
    object: z.literal("step.completed"),
    title: z.string(),
    status: z.enum(["succeeded", "exception"]),
    outputs: z.unknown(),
  }),
  z.object({ object: z.literal("run.completed"), id: z.uuid() }),
]);

function count(stage: z.infer<typeof stageName>, outputs: unknown) {
  if (!object(outputs)) return;
  let rows: unknown;
  if (stage === "Feed A" || stage === "Feed B") {
    if (
      typeof outputs.body !== "string" ||
      !Number.isInteger(outputs.status_code) ||
      Number(outputs.status_code) < 200 ||
      Number(outputs.status_code) >= 300
    )
      return;
    try {
      const parsed: unknown = JSON.parse(outputs.body);
      if (object(parsed))
        rows = parsed[stage === "Feed A" ? "jobs" : "listings"];
    } catch {
      return;
    }
  } else {
    rows =
      outputs[
        {
          Normalize: "rows",
          Merge: "records",
          Deadline: "dated",
          Eligibility: "decisions",
          Review: "questions",
          Score: "scored",
          Rank: "shortlist",
        }[stage]
      ];
  }
  return Array.isArray(rows) && rows.length <= 10000 ? rows.length : undefined;
}

type Archive = (snapshot: Snapshot) => Promise<Response>;
async function* steps(
  body: ReadableStream<Uint8Array>,
  signal: AbortSignal,
  requestId: string,
  caseId: string,
  archive: Archive,
) {
  let runId: string | undefined;
  let result: ReturnType<typeof validateRun> | undefined;
  let completedLine: string | undefined;
  const stages = new Set<string>();
  // Xpectrum repeats the full listing data across intermediate stages.
  const maxBytes = caseId === "multiple-match" ? 2 * 1024 * 1024 : undefined;
  for await (const line of frames(body, signal, maxBytes)) {
    if (line === "[DONE]") {
      if (!result || !runId || signal.aborted) throw Error("Incomplete run");
      const saved = await archive({ ...result, requestId });
      if (!saved.ok) throw Error("Archive conflict");
      const envelope: unknown = await saved.json();
      if (!object(envelope)) throw Error("Invalid archive response");
      yield {
        kind: "completed",
        runId,
        requestId,
        result: envelope.result,
        retryToken: envelope.retryToken,
      };
      return;
    }
    if (line === completedLine) continue;
    const raw: unknown = JSON.parse(line);
    const frame = event.parse(raw);
    if (result) throw Error("Unexpected event after completion");
    if (frame.object === "run.started") {
      if (runId === frame.id) continue;
      if (runId) throw Error("Mismatched run");
      runId = frame.id;
      yield { kind: "started", runId, requestId };
      continue;
    }
    if (!runId) throw Error("Missing run start");
    if (frame.object === "step.started") continue;
    if (frame.object === "run.completed") {
      if (runId !== frame.id) throw Error("Mismatched result");
      result = validateRun(raw, caseId);
      completedLine = line;
      continue;
    }
    const name = stageName.safeParse(frame.title);
    if (!name.success || stages.has(name.data)) continue;
    stages.add(name.data);
    yield {
      kind: "stage",
      runId,
      requestId,
      stage: name.data,
      status: frame.status,
      count:
        frame.status === "succeeded"
          ? count(name.data, frame.outputs)
          : undefined,
    };
  }
}

export function liveResponse(
  body: ReadableStream<Uint8Array>,
  requestId: string,
  caseId: string,
  archive: Archive,
) {
  const channel = new TransformStream<Uint8Array, Uint8Array>();
  const writer = channel.writable.getWriter();
  const disconnect = new AbortController();
  void writer.closed.catch(() => disconnect.abort());
  const encoder = new TextEncoder();
  const send = (item: unknown) =>
    writer.write(encoder.encode(`${JSON.stringify(item)}\n`));
  async function forward() {
    try {
      for await (const item of steps(
        body,
        disconnect.signal,
        requestId,
        caseId,
        archive,
      ))
        await send(item);
    } catch {
      // The upstream may have started paid work. Leave the existing reservation in place.
      if (!disconnect.signal.aborted)
        await send({ kind: "interrupted", requestId });
    } finally {
      if (!disconnect.signal.aborted) await writer.close();
    }
  }
  void forward().catch(() => disconnect.abort());
  return new Response(channel.readable, {
    headers: {
      "content-type": "application/x-ndjson",
      "cache-control": "no-store",
      "x-request-id": requestId,
    },
  });
}
