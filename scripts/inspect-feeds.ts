// Local rehearsal of the API Request nodes. Never imported into the Worker.
import { main as bind } from "../workflows/nodes/context";
import { main as health } from "../workflows/nodes/health";
import { main as merge } from "../workflows/nodes/merge";
import { main as normalize } from "../workflows/nodes/normalize";
import { main as decide } from "../workflows/nodes/retry";

type RequestFeed = (url: string, options: RequestInit) => Promise<Response>;

async function read(
  url: string,
  request: RequestFeed,
  retries: 0 | 1 = 0,
): Promise<{ retries: 0 | 1; status?: number; body?: string; error?: string }> {
  try {
    const res = await request(url, {
      signal: AbortSignal.timeout(5000),
      redirect: "error",
    });
    if (!res.ok) {
      await res.body?.cancel();
      if (!retries && decide({ status: res.status }).retry)
        return read(url, request, 1);
      return { status: res.status, retries };
    }
    return { retries, status: res.status, body: await res.text() };
  } catch (error) {
    const name = error instanceof Error ? error.name : "TransportError";
    if (!retries && decide({ error: name }).retry) return read(url, request, 1);
    return { error: name, retries };
  }
}

export async function inspectFeeds(caseId: string, request: RequestFeed) {
  const { urlA, urlB } = bind({ caseId });
  const [a, b] = await Promise.all([read(urlA, request), read(urlB, request)]);
  const { status, sources, feedErrors, batches } = health({
    retriesA: a.retries,
    retriesB: b.retries,
    statusA: a.status,
    bodyA: a.body,
    errorA: a.error,
    statusB: b.status,
    bodyB: b.body,
    errorB: b.error,
  });
  const { rows } = normalize({ batches });
  const output =
    status === "unavailable"
      ? { inputCount: 0, distinctCount: 0, records: [], merged: [] }
      : merge({ rows });
  return { caseId, status, sources, feedErrors, rows, ...output };
}
