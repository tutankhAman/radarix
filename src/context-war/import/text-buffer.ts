export const textLimit = 100 * 1024 * 1024;

export class ImportError extends Error {}
export function checkTotal(bytes: number) {
  if (bytes > textLimit)
    throw new ImportError(
      "The document expands beyond 100 MB of text. Split this file.",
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
      if (chunks.length >= 50000)
        chunks.splice(0, chunks.length, chunks.join(""));
      chunks.push(text);
    },
    result() {
      return chunks.join("").trim();
    },
  };
}
