import type { Review } from "../types";
export function ticks(max: number) {
  const step = Math.max(1, Math.ceil(max / 4));
  return [0, step, step * 2, step * 3, step * 4] as const;
}
export function timeline(
  items: { at: number; result: Pick<Review, "decision"> }[],
  range: number,
  now = new Date(),
) {
  const midnight = new Date(now);
  midnight.setHours(0, 0, 0, 0);
  midnight.setDate(midnight.getDate() - range + 1);
  return Array.from({ length: range }, () => {
    const at = midnight.getTime();
    const end = midnight.setDate(midnight.getDate() + 1);
    const rows = items.filter((r) => r.at >= at && r.at < end);
    return {
      at,
      end,
      reviewed: rows.length,
      eligible: rows.filter((r) => r.result.decision === "eligible").length,
      pending: rows.filter((r) => r.result.decision === "insufficient_info")
        .length,
    };
  });
}
