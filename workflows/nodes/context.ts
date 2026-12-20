import { scenario } from "../../src/contracts/feed";
export function main(input: { caseId: unknown }) {
  const caseId = scenario(input.caseId);
  if (!caseId) throw Error("Unknown synthetic scenario");
  const root = `https://sprout-radar-probe.tutankhaman.workers.dev/api/feeds/${caseId}`;
  return {
    caseId,
    mode: "demo",
    policyVersion: "synthetic-v1",
    profileId: "class-2027",
    referenceTime: "2026-12-18T09:00:00+05:30",
    urlA: `${root}/A`,
    urlB: `${root}/B`,
  };
}
