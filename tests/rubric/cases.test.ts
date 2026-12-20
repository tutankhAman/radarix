import { expect, test } from "vitest";
import { evaluateCase } from "../../scripts/decision-run";
import { cases } from "../oracle";

test.each(cases)("synthetic reconciliation · $caseId", async (expected) => {
  const { result, calls } = await evaluateCase(expected.caseId);
  expect(result.shortlist.map((row) => [row.sourceId, row.fitScore])).toEqual(
    expected.scores,
  );
  expect(
    Object.fromEntries(
      result.omissions.map((row) => [row.sourceId, row.reasonCode]),
    ),
  ).toEqual(expected.reasons);
  expect(result.reviewQueue.map((row) => row.sourceId)).toEqual(expected.held);
  expect(result.feedErrors.map((e) => e.feed)).toEqual(expected.errors);
  expect(result.inputCount).toBe(expected.count);
  expect(result.records.map((row) => row.key).sort()).toEqual(expected.keys);
  expect(calls).toBe(expected.scores.length ? 1 : 0);
});
