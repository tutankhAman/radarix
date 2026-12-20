import { expect, it } from "vitest";
import { pdfText } from "../../src/context-war/import/pdf";
import { textLimit } from "../../src/context-war/import/text-buffer";

// A compact multi-page PDF sharing one text stream across all ordinary pages.
function packet(pages: number, footerOnly?: number) {
  const children = Array.from({ length: pages }, (_, i) => `${i + 6} 0 R`);
  function stream(text: string) {
    const body = `BT /F1 12 Tf 30 750 Td (${text}) Tj ET`;
    return `<< /Length ${body.length} >>\nstream\n${body}\nendstream`;
  }
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Count ${pages} /Kids [${children.join(" ")}] >>`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    stream("Official transcript, Mira: CGPA 7.4."),
    stream("Page 2 of 3"),
    ...children.map(
      (_, i) =>
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${i + 1 === footerOnly ? 5 : 4} 0 R >>`,
    ),
  ];
  let pdf = "%PDF-1.4\n";
  const references = ["0000000000 65535 f "];
  for (const [i, body] of objects.entries()) {
    references.push(`${String(pdf.length).padStart(10, "0")} 00000 n `);
    pdf += `${i + 1} 0 obj\n${body}\nendobj\n`;
  }
  const offset = pdf.length;
  pdf += `xref\n0 ${references.length}\n${references.join("\n")}\ntrailer\n<< /Root 1 0 R /Size ${references.length} >>\nstartxref\n${offset}\n%%EOF`;
  return new TextEncoder().encode(pdf);
}
it("extracts more than 100 pages when text fits the byte budget", async () => {
  const text = await pdfText(packet(101), textLimit);
  expect(text.match(/Mira/g)).toHaveLength(101);
});
it("never silently omits a page that has only a page number", async () => {
  await expect(pdfText(packet(3, 2), textLimit)).rejects.toThrow(
    /page 2.*scan/i,
  );
});
it("keeps the total UTF-8 text budget across pages", async () => {
  await expect(pdfText(packet(3), 60)).rejects.toThrow(
    `${textLimit / (1024 * 1024)} MB`,
  );
});
it("keeps recognized text on-device and does not call the vision provider", async () => {
  const text = await pdfText(packet(2), textLimit, async () => {
    throw Error("Unexpected vision request");
  });
  expect(text.match(/Mira/g)).toHaveLength(2);
});
