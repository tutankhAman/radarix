// Regenerate all three formats with: bun scripts/samples/commercial.ts
import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "@playwright/test";
import { strToU8, zipSync } from "fflate";
import type { Packet } from "../../src/context-war/types";
import { intake } from "./records";

type Row = Packet["documents"][number];
const directory = new URL(
  "../../src/context-war/samples/commercial/",
  import.meta.url,
);
const escapeText = (value: string) =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");

async function policy(rows: Row[]) {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    const header = rows[0];
    if (!header) throw Error("Missing policy title");
    const [office, title, meta] = header.text.split("\n").map(escapeText);
    const articles = rows.slice(1).map(({ id, text }) => {
      const index = text.indexOf(id === "P2" || id === "P3" ? ":" : ".") + 1;
      return `<article class="${id}"><span>[${id}]</span> <b>${escapeText(text.slice(0, index))}</b>${escapeText(text.slice(index))}</article>`;
    });
    await page.setContent(`<!doctype html><html><head><title>Meridian Analytics | Graduate analyst intake</title><style>
 @page{size:A4;margin:0}
 *{box-sizing:border-box}
 body{margin:0;background:white;color:#172a30;font-family:Arial,sans-serif;font-size:11pt;line-height:1.42}
 header{position:static;background:#103732;color:white;padding:31pt 39pt 25pt;border-top:6pt solid #c1e884;overflow:hidden}
 header::after{content:"";position:absolute;top:-65pt;right:0pt;width:145pt;height:145pt;border-radius:50%;border:1pt solid #75a38c;box-shadow:0 0 0 12pt #103732,0 0 0 13pt #568974,0 0 0 25pt #103732,0 0 0 26pt #396d5a}
 small{font:bold 8.6pt Arial;letter-spacing:normal;color:#d8f4af}
 h1{font:normal 32pt Georgia,serif;margin:13pt 0 6pt;letter-spacing:-.9pt}
 main{padding:12pt 38pt 0}
 article{padding:18pt 10pt 18pt 43pt;text-indent:-33pt;border-bottom:.65pt solid #d9e4de;break-inside:avoid}
 article span{display:inline-block;width:30pt;text-indent:0;color:#00745a;font:bold 9.5pt Arial}
 b{color:#103732}
 .P2{border:none;color:#46555a}
 .P3{background:#eaf5eb;box-shadow:inset 3pt 0 #00745a;border:none}
 .P10{padding-top:17pt;font-size:9.6pt;color:#475b5b;border:none}
 </style></head><body><header><small>[${header.id}] ${office}</small><h1>${title}</h1>${meta}</header><main>${articles.join("")}</main></body></html>`);
    const bytes = await page.pdf({
      format: "A4",
      printBackground: true,
      tagged: false,
    });
    // Neutralize print timestamps without shifting PDF byte offsets.
    return Buffer.from(
      bytes.toString("latin1").replace(/D:\d{14}/g, "D:20261216090000"),
      "latin1",
    );
  } finally {
    await browser.close();
  }
}

function run(text: string, size: number, color: string, bold = false) {
  return `<w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/>${bold ? "<w:b/>" : ""}<w:color w:val="${color}"/><w:sz w:val="${size}"/></w:rPr><w:t xml:space="preserve">${escapeText(text)}</w:t></w:r>`;
}
function register(rows: Row[]) {
  const paragraphs = rows
    .map(({ id, text }, i) => {
      if (i % 10 === 0) {
        const [office = "", title = "", meta = ""] = text.split("\n");
        return `<w:p><w:pPr>${i ? "<w:pageBreakBefore/>" : ""}<w:spacing w:after="180"/></w:pPr>${run(`[${id}]   ${office}`, 18, "006551", true)}</w:p>
 <w:p><w:pPr><w:spacing w:after="100"/></w:pPr>${run(title, 46, "103732", true)}</w:p>
 <w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="18" w:color="75AA81" w:space="9"/></w:pBdr><w:spacing w:after="410"/></w:pPr>${run(meta, 20, "475B5B")}</w:p>`;
      }
      const index = text.indexOf(i >= 2 && i < 6 ? ":" : ".") + 1;
      const tint = id === "R4" ? "EAF6EE" : i % 2 ? "F4F7F6" : "FFFFFF";
      return `<w:p><w:pPr><w:keepLines/><w:shd w:val="clear" w:fill="${tint}"/><w:spacing w:before="220" w:after="220" w:line="360" w:lineRule="exact"/><w:ind w:left="840" w:hanging="780"/></w:pPr>${run(`[${id}]`, 19, "006551", true)}<w:r><w:tab/></w:r>${run(text.slice(0, index), 21, "103732", true)}${run(text.slice(index), 21, "203436")}</w:p>`;
    })
    .join("");
  const root = "http://schemas.openxmlformats.org";
  return zipSync(
    {
      "[Content_Types].xml": strToU8(
        `<Types xmlns="${root}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`,
      ),
      "_rels/.rels": strToU8(
        `<Relationships xmlns="${root}/package/2006/relationships"><Relationship Id="rId1" Type="${root}/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`,
      ),
      "word/document.xml": strToU8(
        `<w:document xmlns:w="${root}/wordprocessingml/2006/main"><w:body>${paragraphs}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="900" w:right="800" w:bottom="900" w:left="800" w:header="450" w:footer="450" w:gutter="0"/></w:sectPr></w:body></w:document>`,
      ),
    },
    { mtime: new Date(2026, 11, 16, 9) },
  );
}
const registers = [
  ["MA-26-241", "meridian-register.docx"],
  ["MA-26-242", "meridian-kabir.docx"],
  ["MA-26-243", "meridian-leela.docx"],
] as const;
const first = intake[0];
if (!first) throw Error("Missing policy");
await mkdir(directory, { recursive: true });
await writeFile(
  new URL("meridian-batch.json", directory),
  `${JSON.stringify(intake, null, 2)}\n`,
);
for (const [caseId, name] of registers) {
  const packet = intake.find((row) => row.case_id === caseId);
  if (!packet) throw Error(`Missing register for ${caseId}`);
  await writeFile(
    new URL(name, directory),
    register(packet.documents.slice(10)),
  );
}
await writeFile(
  new URL("meridian-policy.pdf", directory),
  await policy(first.documents.slice(0, 10)),
);
