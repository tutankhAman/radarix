import { object } from "../../src/contracts/feed";
import type { Ranked } from "../../src/contracts/result";
export type Coverage = "complete" | "partial" | "unavailable";

export async function wording(
  count: number,
  model: (count: number, signal: AbortSignal) => Promise<string>,
  timeoutMs = 4000,
) {
  if (!count) return "";
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      model(count, controller.signal),
      new Promise<string>((resolve) => {
        timer = setTimeout(() => {
          controller.abort();
          resolve("");
        }, timeoutMs);
      }),
    ]);
  } catch {
    return "";
  } finally {
    clearTimeout(timer);
  }
}

function opening(reply: unknown) {
  if (typeof reply !== "string" || reply.length > 160) return null;
  try {
    const candidate: unknown = JSON.parse(reply);
    if (!object(candidate) || Object.keys(candidate).length !== 1) return null;
    const intro = candidate.intro;
    return intro === "Your shortlist is ready." ||
      intro === "Here are your matches." ||
      intro === "Here is your match."
      ? intro
      : null;
  } catch {
    return null;
  }
}
export function main({
  shortlist,
  status,
  reply,
}: {
  shortlist: Ranked[];
  status: Coverage;
  reply?: unknown;
}) {
  if (status === "unavailable")
    return { digest: null, digestMode: "skipped" as const };
  const prefix =
    status === "partial" ? "Partial results. A source is unavailable.\n" : "";
  if (!shortlist.length)
    return {
      digest: `${prefix}No confirmed matches for this profile.`,
      digestMode: "template" as const,
    };
  const intro = opening(reply);
  const valid =
    intro === "Your shortlist is ready." ||
    intro ===
      (shortlist.length === 1
        ? "Here is your match."
        : "Here are your matches.");
  const lines = shortlist.map(
    (item, i) =>
      `${i + 1}. ${item.title} · ${item.organizer}\nCloses ${item.deadline} · Fit ${item.fitScore.toFixed(2)}/100\n${item.whyItFits}\n${item.sourceUrl}`,
  );
  return {
    digest:
      prefix +
      [valid ? intro : "Confirmed opportunities", ...lines].join("\n\n"),
    digestMode: valid ? ("model" as const) : ("template" as const),
  };
}
