import { afterEach, expect, test, vi } from "vitest";
import worker from "../../src/context-war/worker";

const records = [
  {
    id: "P",
    text: "Nexa policy (final): minimum CGPA 7.0 and no outstanding papers.",
  },
  { id: "T", text: "Official transcript, Asha: CGPA 7.6." },
  { id: "E", text: "Exam cell record, Asha: one outstanding paper." },
];
const request = () =>
  new Request("https://local/api/context-war?explain=1", {
    method: "POST",
    body: JSON.stringify({
      case_id: "dual",
      question: "Does Asha qualify for Nexa?",
      documents: records,
    }),
  });
const options = { MODEL_API_KEY: "test-only" };
afterEach(() => vi.unstubAllGlobals());
test("a single validated model response supports all removal trials", async () => {
  const f = vi.fn(async () =>
    Response.json({
      choices: [
        {
          finish_reason: "stop",
          message: {
            content: JSON.stringify({
              items: [
                {
                  id: "P",
                  key: "backlogs",
                  value: 0,
                  op: "<=",
                  quote: "no outstanding papers",
                },
                {
                  id: "E",
                  key: "backlogs",
                  value: 1,
                  op: "fact",
                  quote: "one outstanding paper",
                },
              ],
            }),
          },
        },
      ],
    }),
  );
  vi.stubGlobal("fetch", f);
  const response = await worker.fetch(request(), options);
  expect(await response.json()).toMatchObject({
    engine: "hybrid",
    decision: "ineligible",
    evidence: ["P", "E"],
    audit: expect.arrayContaining([
      expect.objectContaining({ id: "E", decision: "insufficient_info" }),
    ]),
  });
  expect(f).toHaveBeenCalledTimes(1);
});
test("model outage cannot silently erase the unresolved course requirement", async () => {
  vi.stubGlobal("fetch", async () => new Response(null, { status: 503 }));
  const response = await worker.fetch(request(), options);
  expect(await response.json()).toMatchObject({
    decision: "insufficient_info",
    engine: "fallback",
    guidance: [
      expect.objectContaining({ text: expect.stringMatching(/policy/i) }),
    ],
  });
});

test("unambiguous uncleared course counts need no external interpretation", async () => {
  const res = await worker.fetch(
    new Request("https://local/api/context-war?explain=1", {
      method: "POST",
      body: (await request().text())
        .replace("no outstanding papers", "no unresolved courses")
        .replace("one outstanding paper", "one uncleared course"),
    }),
  );
  expect(await res.json()).toMatchObject({
    engine: "local",
    decision: "ineligible",
    evidence: ["P", "E"],
  });
});
