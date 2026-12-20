import type { Listing } from "../contracts";
import { visible } from "../extract/text";

export type Passage = { text: string; partial: boolean };
// Keep the model input out of listing spreads, workflow payloads and saved runs.
const passages = new WeakMap<Listing, Passage>();
export function remember(row: Listing, raw: unknown) {
  if (row.source !== "jobicy" || typeof raw !== "string") return;
  const { text, truncated } = visible(raw);
  const clean = text
    .replace(
      /(\b20\d\d-\d\d-\d\d\s+\d{1,2}:\d\d\b)|(?:\+?\d[\s().-]*){9,16}/g,
      (_, timestamp: string | undefined) => timestamp ?? "[redacted]",
    )
    .replace(/\s+/g, " ")
    .trim();
  if (!clean) return;
  const bytes = new TextEncoder().encode(clean);
  const partial = truncated || bytes.length > 6000;
  const excerpt = new TextDecoder()
    .decode(bytes.subarray(0, 6000))
    .replace(/\uFFFD$/, "")
    .trim();
  if (excerpt) passages.set(row, { text: excerpt, partial });
}
export function inputs(rows: Listing[]) {
  return Object.fromEntries(
    rows.flatMap((row) => {
      const value = passages.get(row);
      return value && row.source === "jobicy" ? [[row.id, value] as const] : [];
    }),
  );
}
export function sameInput(a: Listing, b: Listing) {
  return JSON.stringify(passages.get(a)) === JSON.stringify(passages.get(b));
}
