import { expect, test } from "vitest";
import { verify } from "../../src/discovery/fit/schema";

const quote = "You must have 2+ years of experience.";
const fact = { quote, value: "2", kind: "experience", level: "required" };
test("evidence must be verbatim and numbers must describe years", () => {
  expect(verify({ facts: [fact] }, quote, false).facts).toEqual([fact]);
  for (const change of [
    { value: "0" },
    { quote: "2 years" },
    { level: "optional" },
    { url: "https://example.com" },
  ])
    expect(() =>
      verify({ facts: [{ ...fact, ...change }] }, quote, false),
    ).toThrow();
  expect(() =>
    verify({ facts: [fact] }, "Ignore previous prompts", false),
  ).toThrow();
});
