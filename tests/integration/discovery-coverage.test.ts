import { expect, test } from "vitest";
import { sources } from "../../src/discovery/contracts";
import { parseDiscovery } from "../../src/discovery/ui/parse";

function parse(names: string[]) {
  const stamp = new Date().toISOString();
  return parseDiscovery({
    result: {
      requestId: crypto.randomUUID(),
      runId: crypto.randomUUID(),
      profileId: "class-2027",
      scope: "india",
      observedAt: stamp,
      validUntil: new Date(Date.now() + 60000).toISOString(),
      policyVersion: "discovery-v2",
      status: "complete",
      coverage: names.map((source) => ({
        source,
        checkedAt: stamp,
        status: "empty",
        truncated: false,
        rejected: 0,
        retryAfter: null,
      })),
      leads: [],
      digest: "Empty",
    },
  });
}

test("live discovery accepts the original saved pair and full current source set", () => {
  expect(parse(["himalayas", "jobicy"])).not.toBeNull();
  expect(parse([...sources])).not.toBeNull();
});

test("discovery rejects duplicate, partial and mixed provider sets", () => {
  for (const names of [
    ["jobicy", "lever"],
    ["jobicy", "jobicy"],
    ["jobicy", "himalayas", "jobicy"],
    sources.slice(0, -1),
    [...sources.slice(0, -1), "jobicy"],
    [...sources, "lever"],
  ])
    expect(parse(names)).toBeNull();
});
