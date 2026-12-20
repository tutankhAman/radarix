import { z } from "zod";
import { prompt } from "../../../workflows/prompts/fit";
import type { Passage } from "./passages";
import { verify } from "./schema";

export const model = "muse-ember-1.1";
export async function digest(id: string, value: Passage) {
  const data = JSON.stringify([model, prompt, id, value.text, value.partial]);
  const hash = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(data),
  );
  return Array.from(new Uint8Array(hash), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");
}
const answer = z.object({
  choices: z
    .array(
      z.object({
        finish_reason: z.literal("stop"),
        message: z.object({ content: z.string().max(12000) }),
      }),
    )
    .length(1),
});
export async function interpret(key: string, input: Passage) {
  if (new TextEncoder().encode(input.text).length > 6000 || !input.text.trim())
    throw Error("Invalid input");
  const response = await fetch("https://api.meta.ai/v1/chat/completions", {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(22000),
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${key}`,
    },
    body: JSON.stringify({
      model,
      reasoning_effort: "minimal",
      max_tokens: 1800,
      messages: [
        { role: "system", content: prompt },
        { role: "user", content: input.text },
      ],
    }),
  });
  if (!response.ok) throw Error("Model unavailable");
  const { choices } = answer.parse(await response.json());
  return verify(choices[0]?.message.content, input.text, input.partial);
}
export async function run(key: string, ticket: string) {
  const response = await fetch("https://cloud.xpectrum.dev/v1/runs", {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(36000),
    headers: {
      authorization: `Bearer ${key}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      user: "sprout-fit",
      stream: false,
      variables: { ticket },
    }),
  });
  if (!response.ok) throw Error("Workflow unavailable");
  z.object({
    id: z.uuid(),
    status: z.literal("succeeded"),
    error: z.literal("").nullish(),
  }).parse(await response.json());
}
