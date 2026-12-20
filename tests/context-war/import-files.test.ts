import { readFileSync } from "node:fs";
import { strToU8, zipSync } from "fflate";
import { expect, it, vi } from "vitest";
import { readFiles } from "../../src/context-war/import/parse";

function fixture(name: string) {
  return new File(
    [
      readFileSync(
        new URL(`../../src/context-war/samples/${name}`, import.meta.url),
      ),
    ],
    name,
  );
}
function docx(body: string, filename = "report.docx") {
  const xml = `<doc:document xmlns:doc="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><doc:body>${body}</doc:body></doc:document>`;
  const bytes = zipSync({
    "word/document.xml": strToU8(xml),
    "word/header1.xml": strToU8("ignore this heading"),
  });
  return new File([new Uint8Array(bytes)], filename);
}
it("reads only local PDF and DOCX text and reports each completed file", async () => {
  const progress = vi.fn();
  const [packet] = await readFiles(
    [fixture("policy.pdf"), fixture("transcript.docx")],
    progress,
  );
  expect(packet?.documents).toEqual([
    { id: "P1", text: "Nexa drive policy (final): CGPA of at least 7.0." },
    { id: "T1", text: "Official transcript, Asha: CGPA 7.2." },
  ]);
  expect(progress.mock.calls).toEqual([
    [1, 2],
    [2, 2],
  ]);
});
it("preserves run boundaries, paragraphs, XML entities, breaks and record IDs", async () => {
  const source =
    docx(`<doc:p><doc:r><doc:t>[T</doc:t></doc:r><doc:r><doc:t>-3] Ali &amp; Co</doc:t><doc:br/><doc:t>Final</doc:t></doc:r></doc:p>
 <doc:p><doc:r><doc:t>CGPA: 7.5</doc:t></doc:r></doc:p>
 <doc:p><doc:r><doc:t>D4: No backlogs</doc:t><doc:tab/><doc:t>confirmed</doc:t></doc:r></doc:p>`);
  const [packet] = await readFiles([source]);
  expect(packet?.documents).toEqual([
    { id: "T-3", text: "Ali & Co\nFinal\nCGPA: 7.5" },
    { id: "D4", text: "No backlogs\tconfirmed" },
  ]);
});
it("uses filename stems when documents have no labels", async () => {
  const [packet] = await readFiles([
    docx(
      "<doc:p><doc:r><doc:t>Transcript</doc:t></doc:r></doc:p>",
      "R.25.DOCX",
    ),
  ]);
  expect(packet?.documents).toEqual([{ id: "R.25", text: "Transcript" }]);
});
it("does not include deleted text or external fields", async () => {
  const [packet] = await readFiles([
    docx(
      "<doc:p><doc:del><doc:r><doc:t>Old value</doc:t></doc:r></doc:del><doc:r><doc:instrText>secret</doc:instrText><doc:t>Verified</doc:t></doc:r></doc:p>",
    ),
  ]);
  expect(packet?.documents[0]?.text).toBe("Verified");
});
it("rejects scans and stops progress before the failed file", async () => {
  const progress = vi.fn();
  await expect(
    readFiles([new File(["hello"], "R.txt"), fixture("scan.pdf")], progress),
  ).rejects.toThrow(/scan.pdf.*(scan|image|OCR)/i);
  expect(progress.mock.calls).toEqual([[1, 2]]);
});
it("gives practical errors for damaged, password-protected and empty documents", async () => {
  await expect(readFiles([new File(["garbage"], "bad.pdf")])).rejects.toThrow(
    /bad.pdf.*(invalid|damaged|read)/i,
  );
  await expect(
    readFiles([
      new File(
        [Uint8Array.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])],
        "locked.docx",
      ),
    ]),
  ).rejects.toThrow(/password|protected/i);
  await expect(readFiles([docx("<doc:p>")])).rejects.toThrow(
    /invalid|damaged|read/i,
  );
  await expect(readFiles([docx("<doc:p/>")])).rejects.toThrow(/no text|empty/i);
});
it("accepts multiple large Word sources and combined extracted text beyond 3 MB", async () => {
  const src = fixture("transcript.docx");
  const mocked = {
    name: "b.docx",
    size: 10 * 1024 * 1024,
    text: async () => "",
    arrayBuffer: () => src.arrayBuffer(),
  };
  await expect(readFiles([mocked])).resolves.toHaveLength(1);
  await expect(readFiles([mocked, mocked])).resolves.toHaveLength(1);
  const paragraph = `<doc:p><doc:r><doc:t>${"€".repeat(550000)}</doc:t></doc:r></doc:p>`;
  await expect(
    readFiles([docx(paragraph), docx(paragraph)]),
  ).resolves.toHaveLength(1);
});
it("keeps indented Word record labels and ignores paragraph tab stops", async () => {
  const data = docx(
    ["[D1] Policy", "[D2] Transcript", "  [D3] Correction"]
      .map(
        (t) =>
          `<doc:p><doc:pPr><doc:tabs><doc:tab doc:val="left"/></doc:tabs></doc:pPr><doc:r><doc:t>${t}</doc:t></doc:r></doc:p>`,
      )
      .join(""),
  );
  const [packet] = await readFiles([data]);
  expect(packet?.documents.map((d) => d.id)).toEqual(["D1", "D2", "D3"]);
});
