export type Feed = "A" | "B";
export const scenarios = [
  "morning-five",
  "class-2028",
  "multiple-match",
  "missing-eligibility",
  "feed-a-down",
  "feed-b-down",
  "both-down",
  "empty",
] as const;
const inputs = [...scenarios, "review-2027", "review-2028"] as const;
export function scenario(value: unknown) {
  return inputs.find((id) => id === value);
}
export type Batch = { feed: Feed; rows: unknown[] };
export type FeedError = {
  feed: Feed;
  kind: "timeout" | "http" | "payload" | "transport";
  retries: 0 | 1;
  message: string;
};
export function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
