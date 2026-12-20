import { unzipSync } from "fflate";
import { SaxesParser } from "saxes";
import { ImportError, textBuffer, textLimit } from "./text-buffer";

const documentName = "word/document.xml";
const namespaces = new Set([
  "http://schemas.openxmlformats.org/wordprocessingml/2006/main",
  "http://purl.oclc.org/ooxml/wordprocessingml/main",
]);
function documentXML(data: Uint8Array) {
  // Password-encrypted Office documents use a compound file instead of ZIP.
  if (
    data[0] === 0xd0 &&
    data[1] === 0xcf &&
    data[2] === 0x11 &&
    data[3] === 0xe0
  )
    throw new ImportError(
      "This Word file may be password-protected or in an older format. Export an unlocked .docx copy.",
    );
  let entries = 0;
  let found = false;
  const files = unzipSync(data, {
    filter(entry) {
      if (++entries > 3000)
        throw new ImportError(
          "This Word file contains too many parts. Export it as plain text.",
        );
      if (entry.name !== documentName) return false;
      if (found)
        throw new ImportError(
          "Ambiguous Word document. Save a new .docx copy.",
        );
      found = true;
      if (Math.max(entry.originalSize, entry.size) > textLimit)
        throw new ImportError(
          "This Word file expands beyond 100 MB of markup. Export it as plain text.",
        );
      return true;
    },
  });
  const xml = files[documentName];
  if (!xml) throw Error();
  const encoding =
    xml[0] === 0xff && xml[1] === 0xfe
      ? "utf-16le"
      : xml[0] === 0xfe && xml[1] === 0xff
        ? "utf-16be"
        : "utf-8";
  return new TextDecoder(encoding, { fatal: true }).decode(xml);
}

export function docxText(data: Uint8Array, remaining: number) {
  const output = textBuffer(remaining);
  try {
    const parser = new SaxesParser({ xmlns: true });
    let depth = 0,
      skip = 0,
      body = false,
      literal = false,
      paragraphs = 0;
    parser.on("doctype", () => {
      throw new ImportError(
        "Unsupported XML declaration. Export a fresh .docx file.",
      );
    });
    parser.on("opentag", (tag) => {
      if (++depth > 128)
        throw new ImportError(
          "This Word document is too deeply nested. Export it as plain text.",
        );
      if (skip || !namespaces.has(tag.uri)) return;
      if (tag.local === "body") body = true;
      if (!body) return;
      switch (tag.local) {
        case "pPr":
        case "del":
        case "moveFrom":
        case "drawing":
        case "object":
          skip = depth;
          break;
        case "p":
          if (paragraphs++) output.add("\n");
          break;
        case "t":
          literal = true;
          break;
        case "tab":
          output.add("\t");
          break;
        case "br":
        case "cr":
          output.add("\n");
          break;
      }
    });
    parser.on("text", (value) => {
      if (literal && !skip) output.add(value);
    });
    parser.on("closetag", (tag) => {
      if (skip === depth) skip = 0;
      depth--;
      if (skip || !namespaces.has(tag.uri)) return;
      if (tag.local === "t") literal = false;
      if (tag.local === "body") body = false;
    });
    parser.write(documentXML(data)).close();
    const text = output.result();
    if (!text)
      throw new ImportError(
        "No text found in the Word document. Upload scanned pages as PDF or images.",
      );
    return text;
  } catch (e) {
    if (e instanceof ImportError) throw e;
    throw new ImportError(
      "Could not read this Word document. Save a new, unlocked .docx copy.",
    );
  }
}
