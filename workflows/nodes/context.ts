import { scenario } from "../../src/contracts/feed";
import { policy } from "./policy";
export function main(input: { caseId: unknown }) {
  const caseId = scenario(input.caseId);
  if (!caseId) throw Error("Unknown synthetic scenario");
  const root = `https://sprout-radar-probe.tutankhaman.workers.dev/api/feeds/${caseId}`;
  return {
    caseId,
    mode: "demo",
    policyVersion: policy.version,
    profileId: caseId === "class-2028" ? "class-2028" : "class-2027",
    referenceTime: policy.referenceTime,
    urlA: `${root}/A`,
    urlB: `${root}/B`,
  };
}
