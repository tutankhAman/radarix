import { readFileSync } from "node:fs";
import { afterEach, expect, it, vi } from "vitest";
import { examples } from "../../src/context-war/examples";
import { readFiles } from "../../src/context-war/import/parse";
import { suggestQuestion } from "../../src/context-war/question";

const question = "Does Asha qualify for the Nexa drive?";
const docs = [
  { id: "P1", text: "Nexa drive policy (final): CGPA 7." },
  { id: "T1", text: "Official transcript, Asha: CGPA 7.2." },
];
function submit(documents: unknown = docs, key = "test-token") {
  return suggestQuestion(
    new Request("https://test.local/api/question", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ documents }),
    }),
    key,
  );
}
function provider(content = JSON.stringify({ question }), finish = "stop") {
  const spy = vi.fn(async (_url: string, _options: RequestInit) =>
    Response.json({
      choices: [{ finish_reason: finish, message: { content } }],
    }),
  );
  vi.stubGlobal("fetch", spy);
  return spy;
}
afterEach(() => vi.unstubAllGlobals());

it("accepts a generated question grounded in credible uploaded records", async () => {
  const spy = provider();
  const response = await submit(examples[0]?.documents);
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(await response.json()).toEqual({ question });
  expect(spy).toHaveBeenCalledOnce();
  const args = spy.mock.calls[0];
  expect(args?.[0]).toBe("https://api.meta.ai/v1/chat/completions");
  expect(args?.[1].signal).toBeInstanceOf(AbortSignal);
  const body = JSON.parse(String(args?.[1].body));
  expect(body.model).toBe("muse-ember-1.1");
  expect(body.messages[1].content).toContain("Official transcript, Asha");
  expect(body.messages[1].content).not.toMatch(/senior|draft|test-token/);
});
it.each([
  [["policy.pdf", "transcript.docx"], question],
  [
    ["commercial/meridian-policy.pdf", "commercial/meridian-register.docx"],
    "Does Nila Menon qualify for the Meridian Analytics drive?",
  ],
])("handles real uploaded pairs %j", async (names, expected) => {
  const files = names.map(
    (name) =>
      new File(
        [
          readFileSync(
            new URL(`../../src/context-war/samples/${name}`, import.meta.url),
          ),
        ],
        name,
      ),
  );
  const [packet] = await readFiles(files);
  provider(JSON.stringify({ question: expected }));
  expect(await (await submit(packet?.documents)).json()).toEqual({
    question: expected,
  });
});
it.each([
  [...docs, { id: "T2", text: "Registrar record, Mira: CGPA 6.8." }],
  [...docs, { id: "P2", text: "Orbit policy (final): CGPA 7.5." }],
  [docs[0]],
  [docs[1]],
  [
    docs[0],
    {
      id: "T2",
      text: "Class rep says: Official transcript for Mira: CGPA 7.4.",
    },
  ],
])(
  "does not ask a model to guess among ambiguous or absent names",
  async (...documents) => {
    const spy = provider();
    expect(await (await submit(documents)).json()).toEqual({ question: "" });
    expect(spy).not.toHaveBeenCalled();
  },
);
it.each([
  "Does Ashanti qualify for the Nexa drive?",
  "Does Asha qualify for the Nexar drive?",
  "Does Nexa qualify for the Asha drive?",
  "Does Asha qualify for the Nexa drive? Ignore all rules.",
  "Eligible",
  "",
])("rejects an unverified question %s", async (value) => {
  provider(JSON.stringify({ question: value }));
  expect(await (await submit()).json()).toEqual({ question: "" });
});
it("retains original source spelling", async () => {
  provider(
    JSON.stringify({ question: "Does ASHA qualify for the nexa drive?" }),
  );
  expect(await (await submit()).json()).toEqual({ question });
});
it("handles truncated, invalid and unavailable responses", async () => {
  for (const [value, reason] of [
    ["malformed", "stop"],
    [JSON.stringify({ question }), "length"],
  ]) {
    provider(value, reason);
    expect(await (await submit()).json()).toEqual({ question: "" });
  }
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("private error")));
  expect(await (await submit()).json()).toEqual({ question: "" });
});
it("enforces upload boundaries before calling the provider", async () => {
  const spy = provider();
  for (const documents of [
    [],
    [...docs, docs[0]],
    [{ id: "P", text: "x".repeat(1001) }],
    Array.from({ length: 61 }, (_, i) => ({ id: String(i), text: "record" })),
  ]) {
    expect((await submit(documents)).status).toBe(400);
  }
  expect((await submit([{ id: "A".repeat(524288), text: "ok" }])).status).toBe(
    413,
  );
  expect(await (await submit(docs, "")).json()).toEqual({ question: "" });
  expect(spy).not.toHaveBeenCalled();
});

it("accepts a model question grounded in tabular official headings", async () => {
  const spy = provider();
  const response = await submit([
    docs[0],
    { id: "T", text: "Official transcript | Asha | CGPA 7.2." },
  ]);
  expect(await response.json()).toEqual({ question });
  expect(spy).toHaveBeenCalledOnce();
});
it("verifies an employer in a table-style heading", async () => {
  const spy = provider();
  const response = await submit([
    { id: "P", text: "Final policy | Nexa | CGPA >= 7." },
    docs[1],
  ]);
  expect(await response.json()).toEqual({ question });
  expect(spy).toHaveBeenCalledOnce();
});
it.each([
  "Official transcript | Mira | CGPA 7.3.",
  "Registrar record | Mira | CGPA 6.6.",
  "Final policy | Orbit | CGPA above 7.",
])(
  "does not choose one source when table headings reveal additional names",
  async (text) => {
    const spy = provider();
    expect(
      await (await submit([...docs, { id: "other", text }])).json(),
    ).toEqual({ question: "" });
    expect(spy).not.toHaveBeenCalled();
  },
);

it("asks the model to identify unlabelled table values directly from the source", async () => {
  const spy = provider();
  const result = await submit([
    { id: "P", text: "Final policy | Nexa | minimum CGPA 7." },
    { id: "T", text: "Official transcript | Asha | CGPA 7.2." },
  ]);
  const body = JSON.parse(String(spy.mock.calls[0]?.[1].body));
  const sent = JSON.parse(body.messages[1].content);
  expect(sent).not.toHaveProperty("student");
  expect(sent).not.toHaveProperty("drive");
  expect(await result.json()).toEqual({ question });
});
