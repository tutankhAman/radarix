import { expect, test } from "vitest";
import { examples } from "../../src/context-war/examples";
import type { Packet, Review } from "../../src/context-war/types";
import worker from "../../src/context-war/worker";

async function inspect(packet: Packet): Promise<Review> {
  const res = await worker.fetch(
    new Request("https://local/api/context-war?explain=1", {
      method: "POST",
      body: JSON.stringify(packet),
    }),
  );
  expect(res.status).toBe(200);
  return res.json();
}
const [asha, mira, dev] = examples;
if (!asha || !mira || !dev) throw Error("missing examples");
test("proof relationships distinguish a draft and an official correction", async () => {
  const original = await inspect(asha);
  expect(original.records.find((r) => r.id === "D2")).toMatchObject({
    kind: "draft",
    replacedBy: ["D1"],
  });
  const corrected = await inspect(mira);
  expect(corrected.records.find((r) => r.id === "T1")).toMatchObject({
    replacedBy: ["T2"],
  });
  expect(corrected.guidance?.[0]?.text).toContain("0.2");
  expect(corrected.guidance?.[0]?.trial?.decision).toBe("eligible");
  expect(corrected.verification?.valid).toBe(true);
});
test("show a specific request for missing evidence and both conflicting IDs", async () => {
  const partial = await inspect({
    ...asha,
    documents: asha.documents.slice(0, 4),
  });
  expect(partial.guidance?.[0]?.text).toMatch(/backlog/i);
  expect((await inspect(dev)).guidance?.[0]?.text).toMatch(/T1.*T2/);
});
test("avoid a suggested rewrite when two measurements have the same value", async () => {
  const review = await inspect({
    ...mira,
    documents: mira.documents.map((d) =>
      d.id === "T2" ? { ...d, text: `${d.text} Earlier reading: 7.3.` } : d,
    ),
  });
  expect(review.guidance?.[0]?.text).toContain("0.2");
  expect(review.guidance?.[0]?.trial).toBeUndefined();
});
