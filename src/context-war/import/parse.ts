import { type Packet, packetSchema } from "../types";

import { newId } from "./draft";
import { checkTotal, textLimit } from "./text-buffer";

function size(text: string) {
  return new TextEncoder().encode(text).length;
}
function count(n: number) {
  if (n === 0) throw Error("Include at least one case.");
  if (n > 30) throw Error("Use up to 30 cases at a time.");
}
export class CaseIssue extends Error {
  constructor(
    message: string,
    readonly index: number,
    readonly field: string,
  ) {
    super(message);
  }
}
export function validateCases(values: unknown[]): Packet[] {
  count(values.length);
  const ids = new Set<string>();
  let bytes = 0;
  return values.map((value, i) => {
    const parsed = packetSchema.safeParse(value);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      const [field, position, prop] = issue?.path ?? [];
      let message = issue?.message ?? "Check the format.";
      if (field === "case_id") message = "Enter a case ID.";
      if (field === "question")
        message = "Enter a question with the student and drive names.";
      if (field === "documents") {
        if (typeof position === "number") {
          const label = `Record ${position + 1}`;
          if (message === "Duplicate record ID")
            message = `${label} · Duplicate record ID. Choose a unique ID.`;
          else
            message = `${label} needs ${prop === "text" ? "text" : prop === "id" ? "an ID" : "an ID and text"}.`;
        } else message = "Include 1 to 100 records in a documents array.";
      }
      throw new CaseIssue(
        `Case ${i + 1} · ${issue?.path.join(".") || "packet"}: ${message}`,
        i,
        issue?.path.join(".") ?? "",
      );
    }
    const packet = parsed.data;
    if (ids.has(packet.case_id))
      throw new CaseIssue(
        `Duplicate case ID “${packet.case_id}” in case ${i + 1}. Give each case a unique ID.`,
        i,
        "case_id",
      );
    ids.add(packet.case_id);
    const length = size(JSON.stringify(packet));
    if (length > 512 * 1024)
      throw Error(`Case ${i + 1} exceeds 512 KB. Shorten the records.`);
    bytes += length;
    checkTotal(bytes);
    return packet;
  });
}
export function parseJSON(raw: string) {
  checkTotal(size(raw));
  let value: unknown;
  try {
    value = JSON.parse(raw.trim());
  } catch {
    throw Error(
      "Check the JSON syntax. Use double quotes and remove trailing commas.",
    );
  }
  const rows = Array.isArray(value) ? value : [value];
  const packets =
    rows.length &&
    rows.every(
      (row) =>
        row &&
        typeof row === "object" &&
        "text" in row &&
        !("documents" in row),
    )
      ? [{ documents: rows }]
      : rows;
  count(packets.length);
  // Missing metadata is editable in preview. Submission always revalidates the completed packet.
  const missing = new Set<number>();
  const normalized = packets.map((row, index) => {
    if (!row || typeof row !== "object" || !Array.isArray(row.documents))
      return row;
    const draft = { ...row };
    if (
      draft.case_id == null ||
      (typeof draft.case_id === "string" && !draft.case_id.trim())
    )
      draft.case_id = newId();
    if (
      draft.question == null ||
      (typeof draft.question === "string" && !draft.question.trim())
    ) {
      missing.add(index);
      draft.question = "?";
    }
    return draft;
  });
  return validateCases(normalized).map((packet, i) =>
    missing.has(i) ? { ...packet, question: "" } : packet,
  );
}
type Documents = Packet["documents"];
export function nextId(docs: Documents) {
  const ids = new Set(docs.map((d) => d.id));
  let n = 1;
  while (ids.has(`D${n}`)) n++;
  return `D${n}`;
}
function textRecords(name: string, raw: string) {
  const lines = raw.replace(/\r\n?/g, "\n").trim().split("\n");
  // Brackets mark arbitrary IDs. Restrict bare labels to numbered keys so prose like "CGPA: 7" stays intact.
  const marker =
    /^(?:#{1,6}\s+)?(?:\[([^\]\n]+)\]\s*:?|([A-Za-z][\w-]*\d)\s*:)\s*(.*)$/;
  if (!marker.test(lines[0] ?? ""))
    return [
      { id: name.replace(/\.(txt|md|docx|pdf)$/i, ""), text: lines.join("\n") },
    ];
  const docs: Documents = [];
  for (const line of lines) {
    const match = marker.exec(line);
    if (match) {
      if (docs.length >= 100)
        throw Error("Use up to 100 text records in one case.");
      docs.push({
        id: (match[1] ?? match[2] ?? "").trim(),
        text: match[3] ?? "",
      });
    } else {
      const last = docs.at(-1);
      if (last) last.text += `\n${line}`;
    }
  }
  return docs.map((d) => ({ ...d, text: d.text.trim() }));
}
type Upload = Pick<File, "name" | "size" | "text"> &
  Partial<Pick<File, "arrayBuffer">>;

async function readText(file: Upload, remaining: number) {
  if (/\.(json|md|txt)$/i.test(file.name)) return file.text();
  if (!/\.(docx|pdf)$/i.test(file.name))
    throw Error("Use PDF, DOCX, JSON, TXT or Markdown (.md).");
  if (!file.arrayBuffer)
    throw Error("Could not read this file. Choose it again.");
  const data = new Uint8Array(await file.arrayBuffer());
  if (/\.pdf$/i.test(file.name))
    return (await import("./pdf")).pdfText(data, remaining);
  return (await import("./docx")).docxText(data, remaining);
}

export async function readFiles(
  files: Upload[],
  onProgress?: (completed: number, total: number) => void,
) {
  if (files.reduce((sum, f) => sum + f.size, 0) > 15 * 1024 * 1024)
    throw Error("Files exceed 15 MB. Split them into smaller batches.");
  checkTotal(
    files
      .filter((f) => /\.(json|md|txt)$/i.test(f.name))
      .reduce((sum, f) => sum + f.size, 0),
  );
  let bytes = 0,
    completed = 0;
  const packets: Packet[] = [];
  const documents: Documents = [];
  for (const file of files) {
    try {
      const raw = await readText(file, textLimit - bytes);
      bytes += size(raw);
      checkTotal(bytes);
      if (!raw.trim()) throw Error("The file is empty. Add a record first.");
      if (raw.includes("\0")) throw Error("Save the file as UTF-8 text.");
      if (/\.json$/i.test(file.name)) packets.push(...parseJSON(raw));
      else documents.push(...textRecords(file.name, raw));
      if (documents.length > 100)
        throw Error("Use up to 100 text records in one case.");
      count(packets.length + Number(documents.length > 0));
      completed++;
      onProgress?.(completed, files.length);
    } catch (e) {
      throw Error(
        `${file.name} · ${e instanceof Error ? e.message : "Could not read the file."}`,
      );
    }
  }
  if (documents.length)
    packets.push({ case_id: newId(), question: "", documents });
  count(packets.length);
  return packets;
}
