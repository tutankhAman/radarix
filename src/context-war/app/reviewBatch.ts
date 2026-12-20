import { checkResponse, step, type Workflow } from "../import/workflow";
import type { Packet } from "../types";
import { type Entry, evaluate } from "../ui/workspace";

const concurrency = 4;

export async function reviewBatch(
  packets: Packet[],
  signal: AbortSignal,
  reportProgress: (message: string) => void,
  flow?: Workflow,
): Promise<Entry[]> {
  const entries: Omit<Entry, "at">[] = [];
  let done = 0;
  await step(flow, 1, async () => {
    for (let start = 0; start < packets.length; start += concurrency) {
      reportProgress(`Reviewing ${done} of ${packets.length} cases…`);
      entries.push(
        ...(await Promise.all(
          packets
            .slice(start, start + concurrency)
            .map(async (packet, offset) => {
              const result = await evaluate(packet, signal);
              done++;
              flow?.update(1, done);
              reportProgress(`Reviewed ${done} of ${packets.length} cases`);
              return {
                packet,
                result,
                assistance: flow?.assistance?.[start + offset],
                key: crypto.randomUUID(),
                sample: false,
              };
            }),
        )),
      );
    }
  });
  signal.throwIfAborted();
  await step(flow, 2, async () => {
    for (const { packet, result } of entries) checkResponse(packet, result);
  });
  signal.throwIfAborted();
  const stamp = Date.now();
  // Keep the original packet order when history sorts by newest first.
  return entries.map((entry, i) => ({ ...entry, at: stamp - i }));
}
