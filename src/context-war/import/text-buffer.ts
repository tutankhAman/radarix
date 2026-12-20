export const textLimit = 3 * 1024 * 1024;

export class ImportError extends Error {}
export function checkTotal(bytes: number) {
  if (bytes > textLimit)
    throw new ImportError(
      "Extracted text exceeds 3 MB. Split it into smaller batches.",
    );
}

// Stop extraction while reading text, before an unbounded string can be built.
export function textBuffer(remaining: number) {
  const encoder = new TextEncoder();
  let bytes = textLimit - remaining;
  const chunks: string[] = [];
  return {
    add(text: string) {
      if (!text) return;
      bytes += encoder.encode(text).length;
      checkTotal(bytes);
      if (chunks.length >= 300000)
        throw new ImportError(
          "Too many text fragments. Export a simpler document or a text file.",
        );
      chunks.push(text);
    },
    result() {
      return chunks.join("").trim();
    },
  };
}
