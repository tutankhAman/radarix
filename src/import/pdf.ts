import {
  GlobalWorkerOptions,
  getDocument,
} from "pdfjs-dist/legacy/build/pdf.mjs";
import workerSrc from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url";
import type {
  PDFPageProxy,
  TextContent,
} from "pdfjs-dist/types/src/display/api";
import { imageScale, jpegFrame } from "./image";
import { ImportError, textBuffer } from "./text-buffer";

if (typeof window !== "undefined") GlobalWorkerOptions.workerSrc = workerSrc;

type Vision = (image: string, page: number) => Promise<string>;
async function selectableText(page: PDFPageProxy, remaining: number) {
  const reader = page.streamTextContent().getReader();
  const buffer = textBuffer(remaining);
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      for (const item of (value as TextContent).items) {
        if (!("str" in item)) continue;
        buffer.add(item.str);
        if (item.hasEOL) buffer.add("\n");
      }
    }
    return buffer.result();
  } finally {
    reader.releaseLock();
  }
}
function readable(text: string) {
  return (
    /[\p{L}\p{N}]/u.test(text) &&
    !/^\s*(?:page\s*)?\d+(?:\s*(?:of|\/)\s*\d+)?\s*$/i.test(text)
  );
}
async function scan(page: PDFPageProxy, vision?: Vision) {
  const n = page.pageNumber;
  if (!vision)
    throw new ImportError(
      `Page ${n} appears scanned or image-only. Use OCR or export a PDF with selectable text.`,
    );
  try {
    const { width, height } = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: imageScale(width, height) });
    const image = await jpegFrame(
      viewport.width,
      viewport.height,
      (ctx) =>
        page.render({ canvas: ctx.canvas, viewport, background: "white" })
          .promise,
    );
    const text = (await vision(image, n)).trim();
    if (!readable(text))
      throw new ImportError(
        "No readable text in this scan. Try a clearer image or paste the record.",
      );
    return text;
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") throw error;
    throw new ImportError(
      `Page ${n} · ${error instanceof Error ? error.message : "Could not read the scan. Try a clearer copy."}`,
    );
  }
}

export async function pdfText(
  data: Uint8Array,
  remaining: number,
  vision?: Vision,
) {
  if (!new TextDecoder().decode(data.subarray(0, 1024)).includes("%PDF-"))
    throw new ImportError("Invalid PDF. Export the original file again.");
  const task = getDocument({
    data,
    disableFontFace: true,
    useSystemFonts: false,
    useWorkerFetch: false,
    useWasm: false,
    stopAtErrors: true,
    canvasMaxAreaInBytes: 16 * 1024 * 1024,
  });
  const output = textBuffer(remaining);
  const encoder = new TextEncoder();
  let available = remaining;
  try {
    const pdf = await task.promise;
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      try {
        if (i > 1) {
          output.add("\n");
          available--;
        }
        const local = await selectableText(page, available);
        const text = readable(local) ? local : await scan(page, vision);
        output.add(text);
        available -= encoder.encode(text).length;
      } finally {
        page.cleanup();
      }
    }
    return output.result();
  } catch (e) {
    if (
      e instanceof ImportError ||
      (e instanceof Error && e.name === "AbortError")
    )
      throw e;
    if (e instanceof Error && e.name === "PasswordException")
      throw new ImportError(
        "This PDF is password-protected. Export an unlocked copy.",
      );
    throw new ImportError(
      "Could not read this PDF. Export a fresh copy with selectable text.",
    );
  } finally {
    await task.destroy();
  }
}
