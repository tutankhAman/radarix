import { expect, test, vi } from "vitest";
import { main, wording } from "../../workflows/nodes/digest";
import { shortlistFor } from "./sample";

test("empty and unavailable digests bypass the model", async () => {
  const model = vi.fn();
  expect(await wording(0, model)).toBe("");
  expect(model).not.toHaveBeenCalled();
  expect(
    main({ shortlist: [], status: "unavailable", reply: "" }).digest,
  ).toBeNull();
  expect(
    main({ shortlist: [], status: "complete", reply: "" }).digest,
  ).toContain("No confirmed matches");
});
test("only a grounded opening can change and the model gets counts only", async () => {
  const shortlist = shortlistFor();
  const model = vi.fn(async () =>
    JSON.stringify({ intro: "Your shortlist is ready." }),
  );
  const reply = await wording(shortlist.length, model);
  expect(model).toHaveBeenCalledTimes(1);
  expect(model).toHaveBeenCalledWith(1, expect.any(AbortSignal));
  const result = main({ shortlist, status: "partial", reply });
  expect(result.digestMode).toBe("model");
  expect(result.digest).toContain("Partial");
  expect(result.digest).toContain(shortlist[0]?.sourceUrl);
  expect(result.digest).toContain("2026-12-22T18:00:00+05:30");
});
test("timeout, malformed JSON or unsupported claims use deterministic wording", async () => {
  const shortlist = shortlistFor();
  const failed = await wording(1, async () => {
    throw Error("unavailable");
  });
  const late = await wording(1, async () => new Promise<string>(() => {}), 5);
  for (const reply of [
    failed,
    late,
    "bad",
    '{"intro":"Guaranteed hiring."}',
    '{"intro":"Your shortlist is ready.","score":500}',
  ]) {
    const result = main({ shortlist, status: "complete", reply });
    expect(result.digestMode).toBe("template");
    expect(result.digest).toContain("Platform Engineering Intern");
  }
});
test("oversized or missing replies cannot alter a digest", () => {
  for (const reply of [null, "a".repeat(161)])
    expect(
      main({ shortlist: shortlistFor(), reply, status: "complete" }).digestMode,
    ).toBe("template");
});
