import { expect, test } from "vitest";
import { timeline } from "../../src/context-war/activity/model";
import {
  readLink,
  sampleHistory,
  shareURL,
} from "../../src/context-war/ui/workspace";

test("the activity chart counts individually inspectable sample decisions", () => {
  const rows = sampleHistory();
  expect(rows[0]?.packet.case_id).toBe("CW-001");
  expect(new Set(rows.map((row) => row.key)).size).toBe(rows.length);
  const days = timeline(rows, 30);
  expect(days).toHaveLength(30);
  expect(days.every((day) => day.reviewed > 0)).toBe(true);
  expect(days.reduce((n, d) => n + d.reviewed, 0)).toBe(rows.length);
  for (const row of rows) expect(row.result.case_id).toBe(row.packet.case_id);
});
test("shared packet is entirely in the fragment and survives Unicode", () => {
  const packet = {
    case_id: "आशा",
    question: "Asha’s case?",
    documents: [{ id: "d1", text: "A ⟷ B" }],
  };
  const link = new URL(shareURL(packet, "https://sample.test/"));
  expect(link.search).toBe("");
  expect(readLink(link.hash)).toEqual(packet);
  expect(() => readLink("#packet=!!")).toThrow();
});
