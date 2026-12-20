import { examples } from "../examples";
import { extract } from "../extract";
import { prove } from "../proof";
import { type Packet, packetSchema, type Review } from "../types";

export type Entry = {
  key: string;
  at: number;
  packet: Packet;
  result: Review;
  sample: boolean;
  assistance?: { question: boolean; scans: number } | undefined;
};
export const labels = {
  eligible: "Eligible",
  insufficient_info: "In review",
  ineligible: "Ineligible",
};
export const titles: Record<string, string> = {
  "CW-001": "Draft vs. final policy",
  "CW-002": "Official correction",
  "CW-003": "Conflicting grades",
};
const students =
  "Asha Mira Dev Riya Jai Noor Nikhil Maya Aditi Ishan Sanjana Ankit Diya Mihir Aditya Kiran Tara Arjun Meera Nisha Alia Sanjay Om Kavya Neil Lila Aarav Sara Rohit Priya Sana".split(
    " ",
  );
const drives =
  "Nexa Orbit Lumen Vela Kite Northstar Terra Comet Iris Vale Nova Prism Drift Maple Trident Summit Pearl Elm Crest".split(
    " ",
  );
function sample(n: number): Packet {
  const name = students[n % students.length],
    drive = drives[n % drives.length];
  const pick = (n * 7 + Math.floor(n / 5)) % 13;
  const docs = [
    `${drive} drive policy (final): minimum CGPA 7.0 and no active backlogs.`,
    `Official transcript, ${name}: CGPA ${pick === 4 ? "6.8" : "7.6"}.`,
    `Message from a senior: ${drive} needs a CGPA of 8.0.`,
    `${drive} drive draft policy: minimum CGPA 7.5.`,
  ];
  if (pick !== 1)
    docs.push(
      `Exam cell record for ${name}: ${pick === 2 ? "one active backlog" : "no active backlogs"}.`,
    );
  if (pick === 3) docs.push(`Official transcript for ${name}: CGPA 6.7.`);
  if (pick === 7)
    docs.push(`Registrar correction for ${name} replacing R2: CGPA 6.9.`);
  if (pick === 9)
    docs.push(
      `Official amendment to ${drive} policy: minimum CGPA raised to 7.8.`,
    );
  return {
    case_id: `CW-${String(n + 1).padStart(3, "0")}`,
    question: `Does ${name} qualify for the ${drive} drive?`,
    documents: docs.map((text, i) => ({ id: `R${i + 1}`, text })),
  };
}
// Give the chart a reproducible fictional history. Every point is backed by
// the same packets and decisions a reviewer can inspect in the case list.
export function sampleHistory() {
  const items: Entry[] = [];
  const volumes = [
    12, 14, 11, 9, 10, 13, 8, 9, 12, 10, 7, 8, 12, 10, 9, 6, 9, 11, 10, 7, 8, 9,
    10, 11, 9, 7, 6, 9, 11, 8,
  ];
  const today = new Date();
  volumes.forEach((count, i) => {
    const date = new Date(today);
    date.setDate(date.getDate() - i);
    for (let j = 0; j < count; j++) {
      const packet = examples[items.length] ?? sample(items.length);
      const result = prove(extract(packet));
      items.push({
        key: packet.case_id,
        packet,
        result,
        sample: true,
        at: date.getTime(),
      });
    }
  });
  return items;
}

export async function evaluate(
  packet: Packet,
  signal: AbortSignal,
): Promise<Review> {
  signal.throwIfAborted();
  const body = JSON.stringify(packet);
  // Keep unusually large packets off the public judge endpoint and the main thread.
  if (packet.documents.length > 100 || new Blob([body]).size > 512 * 1024) {
    return new Promise<Review>((resolve, reject) => {
      const worker = new Worker(new URL("./large-review.ts", import.meta.url), {
        type: "module",
      });
      const stop = () => {
        worker.terminate();
        signal.removeEventListener("abort", cancel);
      };
      const cancel = () => {
        stop();
        reject(signal.reason);
      };
      signal.addEventListener("abort", cancel, { once: true });
      worker.onmessage = ({ data }) => {
        stop();
        if (data) resolve(data);
        else
          reject(
            Error("Could not verify this packet. Check the records and retry."),
          );
      };
      worker.onerror = () => {
        stop();
        reject(
          Error(
            "Could not analyze this packet on this device. Try a smaller file.",
          ),
        );
      };
      worker.postMessage(packet);
    });
  }
  const response = await fetch("/api/context-war?explain=1", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
    signal: AbortSignal.any([signal, AbortSignal.timeout(22000)]),
  });
  const data = await response.json();
  if (!response.ok) throw Error(data.error || "Could not evaluate this case.");
  return data;
}

export function shareURL(packet: Packet, base: string) {
  const bytes = new TextEncoder().encode(JSON.stringify(packet));
  if (bytes.length > 45000)
    throw Error(
      "This packet is too large for a link. Export the case file instead.",
    );
  return new URL(`#packet=${btoa(String.fromCharCode(...bytes))}`, base).href;
}
export function readLink(hash: string) {
  if (!hash.startsWith("#packet=") || hash.length > 65000)
    throw Error("Invalid case link.");
  const str = atob(hash.slice(8));
  return packetSchema.parse(
    JSON.parse(
      new TextDecoder().decode(Uint8Array.from(str, (c) => c.charCodeAt(0))),
    ),
  );
}
const openStore = () =>
  new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open("radarix-reviews", 1);
    req.onupgradeneeded = () =>
      req.result.createObjectStore("reviews", { keyPath: "key" });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
export async function historyStore(add?: Entry[], remove?: string) {
  const db = await openStore();
  try {
    return await new Promise<Entry[]>((resolve, reject) => {
      const tx = db.transaction("reviews", "readwrite");
      const store = tx.objectStore("reviews");
      if (remove) store.delete(remove);
      for (const entry of add ?? []) store.put(entry);
      const rows = store.getAll();
      tx.oncomplete = () =>
        resolve((rows.result as Entry[]).sort((a, b) => b.at - a.at));
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}
