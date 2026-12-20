import {
  GlobalWorkerOptions,
  getDocument,
} from "pdfjs-dist/legacy/build/pdf.mjs";
import workerSrc from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url";
import type { TextContent } from "pdfjs-dist/types/src/display/api";
import { ImportError, textBuffer } from "./text-buffer";

if (typeof window !== "undefined") GlobalWorkerOptions.workerSrc = workerSrc;

export async function pdfText(data: Uint8Array, remaining: number) {
  if (!new TextDecoder().decode(data.subarray(0, 1024)).includes("%PDF-"))
    throw new ImportError("Invalid PDF. Export the original file again.");
  const task = getDocument({
    data,
    disableFontFace: true,
    useSystemFonts: false,
    useWorkerFetch: false,
    useWasm: false,
    stopAtErrors: true,
  });
  const output = textBuffer(remaining);
  try {
    const pdf = await task.promise;
    if (pdf.numPages > 100)
      throw new ImportError("Use a PDF with at most 100 pages.");
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const reader = page.streamTextContent().getReader();
      try {
        if (i > 1) output.add("\n");
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          for (const item of (value as TextContent).items) {
            if (!("str" in item)) continue;
            output.add(item.str);
            if (item.hasEOL) output.add("\n");
          }
        }
      } finally {
        reader.releaseLock();
        page.cleanup();
      }
    }
    const text = output.result();
    if (!text)
      throw new ImportError(
        "No selectable text found. For a scanned or image-only PDF, use OCR first.",
      );
    return text;
  } catch (e) {
    if (e instanceof ImportError) throw e;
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
