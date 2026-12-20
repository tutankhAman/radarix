export type Feed = "A" | "B";
export const scenarios = [
  "morning-five",
  "feed-b-down",
  "both-down",
  "empty",
] as const;
export function scenario(value: unknown) {
  return scenarios.find((id) => id === value);
}
