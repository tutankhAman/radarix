import type { Ranked } from "../../src/contracts/result";

function compare(a: string, b: string) {
  return a < b ? -1 : a > b ? 1 : 0;
}
export function main({ scored }: { scored: Ranked[] }) {
  return {
    shortlist: [...scored].sort(
      (a, b) =>
        b.fitScore - a.fitScore ||
        compare(a.sourceId, b.sourceId) ||
        compare(a.key, b.key),
    ),
  };
}
