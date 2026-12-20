import { expect, test } from "vitest";
import { examples } from "../../src/context-war/examples";
import worker from "../../src/context-war/worker";

const endpoint = "https://radarix.test/api/context-war";
function post(body: unknown, query = "") {
  return worker.fetch(
    new Request(endpoint + query, {
      method: "POST",
      body: JSON.stringify(body),
    }),
  );
}
const sample = examples[0];
if (!sample) throw Error("Sample required");
test("published contract accepts 5 or 30 records without authentication", async () => {
  for (const documents of [
    sample.documents,
    [
      ...sample.documents,
      ...Array.from({ length: 25 }, (_, i) => ({
        id: String(i),
        text: "Canteen notice",
      })),
    ].reverse(),
  ]) {
    const res = await post({ ...sample, documents });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      case_id: "CW-001",
      decision: "eligible",
      evidence: ["D1", "D3", "D5"],
    });
  }
});
test("one change removes the need to cite the backlog record", async () => {
  const packet = JSON.parse(JSON.stringify(sample).replace("7.2", "6.9"));
  const compact = await (await post(packet)).json();
  expect(compact).toEqual({
    case_id: "CW-001",
    decision: "ineligible",
    evidence: ["D1", "D3"],
  });
  expect(await (await post(packet, "?explain=1")).json()).toMatchObject({
    ...compact,
    checks: expect.any(Array),
    records: expect.any(Array),
  });
});
test("invalid input gets actionable errors", async () => {
  const res = await post({
    ...sample,
    documents: sample.documents.concat(sample.documents),
  });
  expect(res.status).toBe(400);
  expect(await res.text()).toContain("documents.5.id");
  expect(
    (await worker.fetch(new Request(endpoint, { method: "POST", body: "{" })))
      .status,
  ).toBe(400);
  expect((await worker.fetch(new Request(endpoint))).status).toBe(405);
});
test("frontend can retrieve all demo packets", async () => {
  const res = await worker.fetch(
    new Request("https://radarix.test/api/examples"),
  );
  expect(await res.json()).toEqual(examples);
});
test("audit each citation against the rest of the packet without changing the judge answer", async () => {
  const res = await post(
    {
      ...sample,
      documents: [
        ...sample.documents,
        { id: "Z", text: "Official transcript, Asha: CGPA 7.4." },
      ],
    },
    "?explain=1",
  );
  expect(await res.json()).toMatchObject({
    audit: [
      { id: "D1", decision: "insufficient_info", evidence: ["D2"] },
      { id: "D3", decision: "eligible", evidence: ["D1", "Z", "D5"] },
      { id: "D5", decision: "insufficient_info", evidence: ["D1"] },
    ],
  });
});
test("a drive reminder sorting before the policy cannot become the policy", async () => {
  const res = await post({
    ...sample,
    documents: [
      { id: "A", text: "Nexa drive: please bring a printed CV." },
      ...sample.documents,
    ],
  });
  expect(await res.json()).toMatchObject({
    decision: "eligible",
    evidence: ["D1", "D3", "D5"],
  });
});
test("show exact decisive wording and readable requirements", async () => {
  const res = await post(sample, "?explain=1");
  expect(await res.json()).toMatchObject({
    records: expect.arrayContaining([
      {
        id: "D3",
        quote: "CGPA 7.2",
        reason: expect.any(String),
        kind: "official",
        replacedBy: [],
        supersedes: [],
      },
    ]),
    checks: [
      { detail: expect.stringContaining("at least 7") },
      { detail: expect.stringContaining("No active backlogs") },
    ],
  });
});
test("equal-authority contradictions inside a record cannot create duplicate citations", async () => {
  const res = await post({
    ...sample,
    documents: sample.documents.map((d) =>
      d.id === "D3"
        ? { ...d, text: "Official transcript, Asha: CGPA 6.5; CGPA 7.5." }
        : d,
    ),
  });
  expect(await res.json()).toMatchObject({
    decision: "insufficient_info",
    evidence: ["D1", "D3"],
  });
});
test("preflight permits judge clients and release reports only its commit", async () => {
  const res = await worker.fetch(new Request(endpoint, { method: "OPTIONS" }));
  expect(res.status).toBe(204);
  expect(res.headers.get("access-control-allow-origin")).toBe("*");
  const env = { RELEASE: "a".repeat(40), other: "private" };
  expect(
    await (
      await worker.fetch(new Request("https://radarix.test/api/version"), env)
    ).json(),
  ).toEqual({ commit: env.RELEASE });
});
test("enforces the byte limit with or without Content-Length", async () => {
  const request = new Request(endpoint, {
    method: "POST",
    body: "क".repeat(180000),
  });
  expect((await worker.fetch(request)).status).toBe(413);
});
