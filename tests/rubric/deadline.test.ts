import { expect, test } from "vitest";
import { A } from "../../fixtures/morning-five";
import { main } from "../../workflows/nodes/deadline";
import { main as merge } from "../../workflows/nodes/merge";
import { main as normalize } from "../../workflows/nodes/normalize";

const referenceTime = "2026-12-18T09:00:00+05:30";
test.each([
  ["2026-12-17T18:00:00+05:30", "expired"],
  ["2026-12-18T03:29:59Z", "expired"],
  ["2026-12-18T09:00:00+05:30", "open"],
  ["2026-12-17T22:30:01-05:00", "open"],
  ["2026-12-18", "held"],
  ["2026-12-18T09:00:00", "held"],
  ["2026-02-30T00:00:00Z", "held"],
  [null, "held"],
] as const)("[deadlines] deadline · %s → %s", (closes, state) => {
  const { records } = merge(
    normalize({ batches: [{ feed: "A", rows: [{ ...A.jobs[0], closes }] }] }),
  );
  expect(main({ records, referenceTime }).dated[0]?.state).toBe(state);
});
test("[deadlines] invalid reference time fails closed", () =>
  expect(() => main({ records: [], referenceTime: "now" })).toThrow());

test("[deadlines] deadline · moving the clock only changes records that cross the cutoff", () => {
  const { records } = merge(
    normalize({ batches: [{ feed: "A", rows: A.jobs }] }),
  );
  const early = main({ records, referenceTime }).dated;
  const late = main({
    records,
    referenceTime: "2026-12-22T18:00:01+05:30",
  }).dated;
  expect(early.map((r) => r.state)).toEqual(["open", "expired", "open"]);
  expect(late).toEqual([{ ...early[0], state: "expired" }, ...early.slice(1)]);
});
