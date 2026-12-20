import { expect, test } from "vitest";
import { evaluateCase } from "../../scripts/decision-run";

test.each(["2027", "2028"])(
  "review of B-202 reruns policy for %s with original evidence unchanged",
  async (year) => {
    const revised = (await evaluateCase(`review-${year}`)).result;
    const original = (await evaluateCase("morning-five")).result;
    expect(original.reviewQueue.map((i) => i.key)).toEqual(["B:B-202"]);
    expect(revised.reviewQueue).toEqual([]);
    expect(revised.records.find((r) => r.key === "B:B-202")).toMatchObject({
      action: year === "2027" ? "shortlisted" : "excluded",
      eligibility: year,
    });
    expect(revised.records.filter((r) => r.key !== "B:B-202")).toEqual(
      original.records.filter((r) => r.key !== "B:B-202"),
    );
    expect(revised.referenceTime).toBe(original.referenceTime);
  },
);
