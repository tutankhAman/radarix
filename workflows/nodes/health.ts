import {
  type Batch,
  type Feed,
  type FeedError,
  object,
} from "../../src/contracts/feed";

type Inputs = Partial<Record<`${"status" | "body" | "error"}${Feed}`, unknown>>;
function read(input: Inputs, feed: Feed): Batch | FeedError {
  const status = input[`status${feed}`];
  const error = input[`error${feed}`];
  const body = input[`body${feed}`];
  if (
    error ||
    typeof status !== "number" ||
    !Number.isInteger(status) ||
    status < 200 ||
    status >= 300
  ) {
    // The two API nodes use one automatic retry before the failure branch.
    if (typeof error === "string" && /timeout/i.test(error))
      return {
        feed,
        kind: "timeout",
        retries: 1,
        message: "Source timed out after retry",
      };
    if (
      error === "HTTPResponseCodeError" ||
      (typeof status === "number" && status >= 400 && status <= 599)
    )
      return {
        feed,
        kind: "http",
        retries: 1,
        message: "Source returned an HTTP error after retry",
      };
    return {
      feed,
      kind: "transport",
      retries: 1,
      message: "Request failed after retry",
    };
  }
  const invalid: FeedError = {
    feed,
    kind: "payload",
    retries: 0,
    message: "Source returned an invalid snapshot",
  };
  if (typeof body !== "string" || body.length > 2000000) return invalid;
  try {
    const data: unknown = JSON.parse(body);
    if (!object(data)) return invalid;
    const rows = data[feed === "A" ? "jobs" : "listings"];
    return Array.isArray(rows) && rows.length <= 5000
      ? { feed, rows }
      : invalid;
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
  };
}
