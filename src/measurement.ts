import { progress } from "./progress";

export type Attempt =
  | { kind: "failed" }
  | { kind: "completed"; runId: string; serviceMs: number; totalMs: number };
export function measure(text: string, totalMs: number): Attempt {
  const failed: Attempt = { kind: "failed" };
  const lines = text.split("\n");
  if (lines.pop() !== "" || !Number.isFinite(totalMs) || totalMs < 0)
    return failed;
  let runId: string | undefined;
  for (const [index, line] of lines.entries()) {
    let value: unknown;
    try {
      value = JSON.parse(line);
    } catch {
      return failed;
    }
    const result = progress.safeParse(value);
    if (!result.success) return failed;
    const item = result.data;
    if (item.kind === "started") {
      if (index !== 0) return failed;
      runId = item.id;
      continue;
    }
    if (!runId) return failed;
    if (item.kind === "completed") {
      if (index !== lines.length - 1 || item.serviceMs === undefined)
        return failed;
      return { kind: "completed", runId, serviceMs: item.serviceMs, totalMs };
    }
  }
  return failed;
}
export function passes(attempts: Attempt[]) {
  if (attempts.length !== 3) return false;
  const ids = new Set<string>();
  for (const attempt of attempts)
    if (attempt.kind === "completed" && attempt.totalMs <= 20000)
      ids.add(attempt.runId);
  return ids.size >= 2;
}
