import { expect, it } from "vitest";
import { examples } from "../../src/context-war/examples";
import {
  nextId,
  parseJSON,
  readFiles,
  validateCases,
} from "../../src/context-war/import/parse";

const sample = examples[0];
if (!sample) throw Error("Missing example");
const file = (name: string, text: string) => ({
  name,
  size: text.length,
  text: async () => text,
});
it("reads individual or batched cases, stripping a BOM and preserving exact IDs", () => {
  expect(parseJSON(`\ufeff${JSON.stringify(sample)}`)).toEqual([sample]);
  expect(parseJSON(JSON.stringify(examples))).toEqual(examples);
  expect(() => parseJSON("[]")).toThrow(/one case/);
  expect(() => parseJSON("no")).toThrow(/JSON/);
});
it("identifies the failing case, record and field", () => {
  expect(() =>
    parseJSON(
      JSON.stringify([
        sample,
        { ...sample, case_id: "B", documents: [{ text: "no ID" }] },
      ]),
    ),
  ).toThrow(/Case 2.*documents.0.id/);
  expect(() =>
    parseJSON(
      JSON.stringify({
        ...sample,
        documents: [sample.documents[0], sample.documents[0]],
      }),
    ),
  ).toThrow(/Duplicate record ID/);
  expect(() => validateCases([sample, sample])).toThrow(/Duplicate case ID/);
});
it("combines JSON batches and multiple text records without splitting ordinary prose", async () => {
  const result = await readFiles([
    file("reviews.json", JSON.stringify(examples)),
    file("D1.md", "Nexa policy (final): CGPA 7.0."),
    file(
      "evidence.txt",
      "[S-2] Transcript\r\nStudent A\r\nD3: Branch CSE\nContinuation",
    ),
  ]);
  expect(result.slice(0, 3)).toEqual(examples);
  expect(result[3]?.documents).toEqual([
    { id: "D1", text: "Nexa policy (final): CGPA 7.0." },
    { id: "S-2", text: "Transcript\nStudent A" },
    { id: "D3", text: "Branch CSE\nContinuation" },
  ]);
});
it("keeps one file per record when ordinary headings contain colons", async () => {
  const [packet] = await readFiles([
    file("Asha.md", "Transcript: Asha\nCGPA: 7.2"),
  ]);
  expect(packet?.documents).toEqual([
    { id: "Asha", text: "Transcript: Asha\nCGPA: 7.2" },
  ]);
});
it("explains file errors without dropping unreadable records", async () => {
  await expect(readFiles([file("empty.txt", " ")])).rejects.toThrow(
    /empty.txt/,
  );
  await expect(readFiles([file("grades.pdf", "PDF")])).rejects.toThrow(
    /grades.pdf/,
  );
  await expect(readFiles([file("bad.json", "{")])).rejects.toThrow(/bad.json/);
});
it("uses the first free record ID", () => {
  expect(
    nextId([
      { id: "D1", text: "" },
      { id: "D3", text: "" },
    ]),
  ).toBe("D2");
});
it("enforces the 30 case, 512 KB case and 3 MB batch limits in bytes", async () => {
  const cases = Array.from({ length: 30 }, (_, i) => ({
    ...sample,
    case_id: String(i),
  }));
  expect(validateCases(cases)).toHaveLength(30);
  expect(() => validateCases([...cases, sample])).toThrow(/30 cases/);
  expect(() =>
    validateCases([{ ...sample, question: "€".repeat(180000) }]),
  ).toThrow(/512 KB/);
  expect(() =>
    validateCases(cases.map((p) => ({ ...p, question: "a".repeat(110000) }))),
  ).toThrow(/3 MB/);
  await expect(
    readFiles([{ ...file("too-big.txt", "one"), size: 3 * 1024 * 1024 + 1 }]),
  ).rejects.toThrow(/3 MB/);
});
it("rejects more than 100 labelled records before opening the editor", async () => {
  await expect(
    readFiles([
      file(
        "all.md",
        Array.from({ length: 101 }, (_, i) => `[D${i}] Text`).join("\n"),
      ),
    ]),
  ).rejects.toThrow(/100 text records/);
});
it("points to the missing field in the editable preview", () => {
  expect(() => validateCases([{ ...sample, question: " " }])).toThrow(
    /Enter a question/,
  );
  expect(() =>
    validateCases([{ ...sample, documents: [{ id: "D1", text: "" }] }]),
  ).toThrow(/record 1.*text/i);
});

it("previews incomplete case metadata without changing supplied IDs or relaxing submission checks", () => {
  const documents = [{ id: "P", text: "Nexa final policy: minimum CGPA 7.0." }];
  const [first, second] = parseJSON(
    JSON.stringify([{ documents }, { case_id: "EXISTING", documents }]),
  );
  expect(first?.case_id).toMatch(/^CW-/);
  expect(first?.question).toBe("");
  expect(second?.case_id).toBe("EXISTING");
  expect(() => validateCases([first])).toThrow(/question/);
  expect(parseJSON(JSON.stringify(documents))[0]?.documents).toEqual(documents);
});
