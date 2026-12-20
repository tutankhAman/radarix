import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { intake } from "../../scripts/samples/records";
import { prepare } from "../../src/context-war/import/draft";
import { infer } from "../../src/context-war/import/infer";
import { readFiles } from "../../src/context-war/import/parse";
import type { Packet } from "../../src/context-war/types";
import worker from "../../src/context-war/worker";

function file(name: string) {
  const path = new URL(
    `../../src/context-war/samples/commercial/meridian-${name}`,
    import.meta.url,
  );
  return new File([readFileSync(path)], `meridian-${name}`);
}
async function check(
  packet: Packet,
  student: string,
  decision: string,
  evidence: string[],
) {
  expect(packet.documents).toHaveLength(30);
  expect(infer(packet.documents)).toEqual({
    students: [student],
    drives: ["Meridian Analytics"],
  });
  expect(packet.question).toBe(
    `Does ${student} qualify for the Meridian Analytics drive?`,
  );
  const response = await worker.fetch(
    new Request("https://local.invalid/api/context-war", {
      method: "POST",
      body: JSON.stringify(packet),
    }),
  );
  expect(response.status).toBe(200);
  const result = await response.json();
  expect(result).toEqual({
    case_id: packet.case_id,
    decision,
    evidence: expect.arrayContaining(evidence),
  });
  expect(result.evidence).toHaveLength(evidence.length);
}
it.each([
  {
    student: "Nila Menon",
    name: "register.docx",
    decision: "eligible",
    evidence: ["P3", "R4", "R5", "R6"],
    original: "ineligible",
  },
  {
    student: "Kabir Das",
    name: "kabir.docx",
    decision: "ineligible",
    evidence: ["P3", "R4"],
    original: "eligible",
  },
  {
    student: "Leela Sen",
    name: "leela.docx",
    decision: "insufficient_info",
    evidence: ["P3", "R3", "R4"],
    original: "eligible",
  },
])(
  "infers $student and proves $decision with either upload order",
  async ({ student, name, decision, evidence, original }) => {
    const docs = [file("policy.pdf"), file(name)];
    for (const files of [docs, [...docs].reverse()]) {
      const packets = await readFiles(files);
      expect(packets).toHaveLength(1);
      const [packet] = packets;
      if (!packet) throw Error("Missing case");
      const draft = prepare(packet);
      expect(draft.documents.map((d) => d.id).sort()).toEqual(
        intake[0]?.documents.map((d) => d.id).sort(),
      );
      await check(draft, student, decision, evidence);
      // Removing the second score makes the original transcript decisive.
      const withoutSecondScore = {
        ...draft,
        documents: draft.documents.map((d) =>
          d.id === "R4"
            ? { ...d, text: "Correction request received. No decision issued." }
            : d,
        ),
      };
      await check(
        withoutSecondScore,
        student,
        original,
        original === "eligible" ? ["P3", "R3", "R5", "R6"] : ["P3", "R3"],
      );
    }
  },
);
it("reviews all eight Meridian cases against independently labeled minimal proofs", async () => {
  const batch = await readFiles([file("batch.json")]);
  expect(batch).toEqual(intake);
  const expected: [string, string, string[]][] = [
    ["Nila Menon", "eligible", ["P3", "R4", "R5", "R6"]],
    ["Kabir Das", "ineligible", ["P3", "R4"]],
    ["Leela Sen", "insufficient_info", ["P3", "R3", "R4"]],
    ["Adil Kumar", "ineligible", ["P3", "R5"]],
    ["Sana Paul", "eligible", ["P3", "R3", "R5", "R6"]],
    ["Rohan Shah", "insufficient_info", ["P3", "R5"]],
    ["Priya Nair", "ineligible", ["P3", "R6"]],
    ["Tejas Rao", "eligible", ["P3", "R4", "R5", "R6"]],
  ];
  expect(batch).toHaveLength(expected.length);
  for (const [i, label] of expected.entries()) {
    const packet = batch[i];
    if (!packet) throw Error("Missing case");
    await check(packet, ...label);
  }
});
