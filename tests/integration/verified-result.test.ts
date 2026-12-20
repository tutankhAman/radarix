import { expect, test } from "vitest";
import { evaluateCase } from "../../scripts/decision-run";
import { scenarios } from "../../src/contracts/feed";
import { validateRun } from "../../src/routes/api/radar/validate";

test.each([...scenarios, "review-2027", "review-2028"])(
  "allow verified %s results and reject substitutions",
  async (caseId) => {
    const { result } = await evaluateCase(caseId);
    const payload = {
      id: crypto.randomUUID(),
      status: result.feedErrors.length ? "partial-succeeded" : "succeeded",
      error: null,
      outputs: { result },
    };
    expect(validateRun(payload, caseId)).toMatchObject({
      runId: payload.id,
      caseId,
    });
    for (const patch of [
      { caseId: "unknown" },
      { inputCount: 99 },
      { records: [{}] },
      { status: "bad" },
      { secret: "unexpected" },
    ])
      expect(() =>
        validateRun(
          { ...payload, outputs: { result: { ...result, ...patch } } },
          caseId,
        ),
      ).toThrow();
    expect(() =>
      validateRun({ ...payload, status: "failed" }, caseId),
    ).toThrow();
  },
);
test("reject mismatched lists, altered source protocols and missing feed warnings", async () => {
  const { result } = await evaluateCase("morning-five");
  for (const patch of [
    { shortlist: [] },
    { reviewQueue: [] },
    { omissions: [] },
    {
      shortlist: result.shortlist.map((i) => ({
        ...i,
        sourceUrl: "javascript:alert(1)",
      })),
    },
    { status: "partial" },
  ])
    expect(() =>
      validateRun(
        {
          id: crypto.randomUUID(),
          status: "succeeded",
          outputs: { result: { ...result, ...patch } },
        },
        result.caseId,
      ),
    ).toThrow();
});

test("a campus rollout cannot silently mix the new official feed with an older empty community feed", async () => {
  const { result } = await evaluateCase("multiple-match");
  const coherent = {
    ...result,
    records: result.records.filter((r) => r.key.startsWith("A:")),
    shortlist: result.shortlist.filter((r) => r.key.startsWith("A:")),
    reviewQueue: result.reviewQueue.filter((r) => r.key.startsWith("A:")),
    omissions: result.omissions.filter((r) => r.key.startsWith("A:")),
    inputCount: 28,
    distinctCount: 28,
  };
  const envelope = {
    id: crypto.randomUUID(),
    status: "succeeded",
    outputs: { result: coherent },
  };
  expect(() => validateRun(envelope, result.caseId)).toThrow();
  expect(() =>
    validateRun(
      {
        ...envelope,
        status: "partial-succeeded",
        outputs: {
          result: {
            ...coherent,
            status: "partial",
            feedErrors: [
              {
                feed: "B",
                kind: "transport",
                retries: 1,
                message: "Source unavailable after one retry",
              },
            ],
          },
        },
      },
      result.caseId,
    ),
  ).not.toThrow();
});
