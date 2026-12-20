import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { evaluateCase } from "../../scripts/decision-run";
import { validateRun } from "../../src/routes/api/radar/validate";
import manifest from "../../workflows/manifest.json";
import { cases } from "../oracle";

test.each(cases)(
  "published $caseId output is reproducible and safe",
  async (fixture) => {
    const caseId = fixture.caseId;
    const raw = readFileSync(`docs/evidence/${caseId}.json`, "utf8");
    const snapshot = JSON.parse(raw);
    expect(manifest.release.verifiedCases).toHaveProperty(
      caseId,
      snapshot.runId,
    );
    const parsed = validateRun(
      {
        id: snapshot.runId,
        status: fixture.errors.length ? "partial-succeeded" : "succeeded",
        outputs: { result: { ...snapshot, runId: null } },
      },
      caseId,
    );
    expect(snapshot).toEqual(parsed);
    const { result } = await evaluateCase(caseId);
    expect(parsed).toEqual({
      ...result,
      runId: snapshot.runId,
      feedErrors: fixture.errors.map((feed) => ({
        feed,
        kind: "transport",
        retries: 1,
        message: "Source unavailable after one retry",
      })),
    });
    expect(parsed.shortlist.map((r) => [r.sourceId, r.fitScore])).toEqual(
      fixture.scores,
    );
    expect(parsed.reviewQueue.map((r) => r.sourceId)).toEqual(fixture.held);
    expect(raw).not.toMatch(
      /xpectrum_|Bearer |retryToken|authorization|[a-f0-9]{64}/i,
    );
  },
);
