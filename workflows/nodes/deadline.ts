import type { Dated, Group } from "../../src/contracts/result";
import { instant } from "./instant";
export function main({
  records,
  referenceTime,
}: {
  records: Group[];
  referenceTime: string;
}) {
  const cutoff = instant(referenceTime);
  if (cutoff === null)
    throw Error("Reference time requires an explicit offset");
  const dated = records.map((group): Dated => {
    const { deadline } = group.chosen;
    const deadlineMs = deadline ? instant(deadline) : null;
    const disputed = group.conflicts.some((c) =>
      ["identity", "duplicateId", "deadline"].includes(c),
    );
    // Synthetic policy treats the stated closing instant as inclusive.
    return {
      group,
      deadlineMs,
      state:
        deadlineMs === null || disputed
          ? "held"
          : deadlineMs < cutoff
            ? "expired"
            : "open",
    };
  });
  return { dated };
}
