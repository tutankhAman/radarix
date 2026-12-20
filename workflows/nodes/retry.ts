// Evaluate only the initial request. The retry branch rejoins health directly.
export function main({ status, error }: { status?: unknown; error?: unknown }) {
  const transient =
    typeof status === "number" &&
    (status === 408 || status === 429 || (status >= 500 && status <= 599));
  const timeout = typeof error === "string" && /timeout/i.test(error);
  return { retry: transient || timeout ? 1 : 0 };
}
