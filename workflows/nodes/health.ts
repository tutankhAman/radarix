import {
  type Batch,
  type Feed,
  type FeedError,
  object,
} from "../../src/contracts/feed";

type Inputs = Partial<
  Record<`${"status" | "body" | "error" | "retries"}${Feed}`, unknown>
>;
// Limit traversal before raw evidence crosses a JSON or workflow boundary.
function withinDepth(value: unknown, remaining = 32): boolean {
  if (value === null || typeof value !== "object") return true;
  if (remaining === 0) return false;
  return Object.values(value).every((child) =>
    withinDepth(child, remaining - 1),
  );
}
function read(input: Inputs, feed: Feed): Batch | FeedError {
  const retries = input[`retries${feed}`] === 1 ? 1 : 0;
  const status = input[`status${feed}`];
  const error = input[`error${feed}`];
  const body = input[`body${feed}`];
  if (status === 0 && body === "sprout-request-exhausted")
    return {
      feed,
      kind: "transport",
      retries: 1,
      message: "Source unavailable after one retry",
    };
  if (
    error ||
    typeof status !== "number" ||
    !Number.isInteger(status) ||
    status < 200 ||
    status >= 300
  ) {
    if (typeof error === "string" && /timeout/i.test(error))
      return {
        feed,
        kind: "timeout",
        retries,
        message: "Source timed out",
      };
    if (
      error === "HTTPResponseCodeError" ||
      (typeof status === "number" && status >= 400 && status <= 599)
    )
      return {
        feed,
        kind: "http",
        retries,
        message: "Source returned an HTTP error",
      };
    return {
      feed,
      kind: "transport",
      retries,
      message: "Request failed",
    };
  }
  const invalid: FeedError = {
    feed,
    kind: "payload",
    retries,
    message: "Source returned an invalid snapshot",
  };
  if (typeof body !== "string" || body.length > 2000000) return invalid;
  try {
    const data: unknown = JSON.parse(body);
    if (!object(data)) return invalid;
    const rows = data[feed === "A" ? "jobs" : "listings"];
    if (!Array.isArray(rows) || rows.length > 5000) return invalid;
    let rejected = 0;
    const id = feed === "A" ? "id" : "key";
    const safe = rows.map((row: unknown) => {
      if (withinDepth(row, 31)) return row;
      rejected++;
      return {
        [id]: object(row) && typeof row[id] === "string" ? row[id] : null,
        invalidEvidence: true,
      };
    });
    if (rejected > 0 && rejected === rows.length) return invalid;
    return { feed, rows: safe };
  } catch {
    return invalid;
  }
}
export function main(input: Inputs) {
  const batches: Batch[] = [],
    feedErrors: FeedError[] = [];
  for (const feed of ["A", "B"] as const) {
    const result = read(input, feed);
    if ("rows" in result) batches.push(result);
    else feedErrors.push(result);
  }
  return {
    status:
      batches.length === 0
        ? "unavailable"
        : feedErrors.length
          ? "partial"
          : "complete",
    batches,
    feedErrors,
    sources: batches.map(({ feed, rows }) => ({ feed, count: rows.length })),
  } as const;
}
