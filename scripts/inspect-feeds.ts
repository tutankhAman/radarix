// Local rehearsal of the API Request nodes. Never imported into the Worker.
import { main as bind } from "../workflows/nodes/context";
import { main as health } from "../workflows/nodes/health";
import { main as merge } from "../workflows/nodes/merge";
import { main as normalize } from "../workflows/nodes/normalize";

type RequestFeed = (url: string, options: RequestInit) => Promise<Response>;

async function read(
  url: string,
  request: RequestFeed,
  retry = true,
): Promise<{ status?: number; body?: string; error?: string }> {
  try {
    const res = await request(url, {
      signal: AbortSignal.timeout(5000),
      redirect: "error",
    });
    if (!res.ok) {
      await res.body?.cancel();
      if (retry) return read(url, request, false);
      return { status: res.status };
    }
    return { status: res.status, body: await res.text() };
  } catch (error) {
    if (retry) return read(url, request, false);
    return { error: error instanceof Error ? error.name : "TransportError" };
  }
}

export async function inspectFeeds(caseId: string, request: RequestFeed) {
  const { urlA, urlB } = bind({ caseId });
  const [a, b] = await Promise.all([read(urlA, request), read(urlB, request)]);
  const { status, sources, feedErrors, batches } = health({
    statusA: a.status,
    bodyA: a.body,
    errorA: a.error,
    statusB: b.status,
    bodyB: b.body,
    errorB: b.error,
  });
  const output =
    status === "unavailable"
      ? { inputCount: 0, distinctCount: 0, records: [], merged: [] }
      : merge(normalize({ batches }));
  return { caseId, status, sources, feedErrors, ...output };
}
