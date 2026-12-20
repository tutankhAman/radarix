import { z } from "zod";
import type { Batch, Listing, Scope, Source } from "../contracts";
import { sameInput } from "../fit/passages";
import { employerListing, employers } from "./employers";
import { himalayas, jobicy } from "./normalize";

const pageSize = 20;
const maxBytes = 1_000_000;
const envelope = z.object({
  jobs: z.array(z.unknown()).max(1000),
  totalCount: z.int().nonnegative().optional(),
  hasMore: z.boolean().optional(),
  nextCursor: z.string().nullish(),
  success: z.literal(true).optional(),
});

function urls(source: Source, scope: Scope) {
  if (source !== "jobicy" && source !== "himalayas")
    return [employers[source].url];
  if (source === "jobicy") {
    const root = `https://jobicy.com/api/jobs?count=${pageSize}&geo=${scope === "india" ? "india,anywhere" : "anywhere"}`;
    return [`${root}&level=entry-level,junior`, `${root}&type=internship`];
  }
  const root = `https://himalayas.app/jobs/api/search?${scope === "india" ? "country=IN" : "worldwide=true"}`;
  return [
    `${root}&seniority=Entry-level&sort=recent`,
    `${root}&employment_type=Intern&sort=recent`,
  ];
}

function retryDelay(value: string | null) {
  if (!value) return 60;
  const seconds = /^\d+$/.test(value)
    ? Number(value)
    : Math.ceil((Date.parse(value) - Date.now()) / 1000);
  return Number.isSafeInteger(seconds) && seconds > 0 ? seconds : 60;
}

async function read(response: Response, source: Source) {
  const media = response.headers
    .get("content-type")
    ?.split(";")[0]
    ?.toLowerCase()
    .trim();
  if (
    !response.body ||
    media !== "application/json" ||
    Number(response.headers.get("content-length")) > maxBytes
  ) {
    await response.body?.cancel();
    return null;
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let bytes = 0,
    body = "";
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      bytes += chunk.value.byteLength;
      if (bytes > maxBytes) return null;
      body += decoder.decode(chunk.value, { stream: true });
    }
    const payload: unknown = JSON.parse(body + decoder.decode());
    const parsed = envelope.safeParse(
      source === "lever" ? { jobs: payload } : payload,
    );
    return parsed.success ? parsed.data : null;
  } catch (error) {
    if (error instanceof SyntaxError || error instanceof TypeError) return null;
    throw error;
  } finally {
    await reader.cancel().catch(() => undefined);
  }
}

export async function fetchSource(
  source: Source,
  scope: Scope,
  signal: AbortSignal,
): Promise<Batch> {
  const checkedAt = new Date().toISOString();
  const limit = AbortSignal.any([signal, AbortSignal.timeout(7000)]);
  const employer = source !== "jobicy" && source !== "himalayas";
  const unique = new Map<string, Listing | null>();
  let secondPage = false,
    completed = 0,
    truncated = false,
    overlaps = 0,
    rejected = 0;
  function finish(
    status: Batch["status"],
    retryAfter: number | null = null,
  ): Batch {
    const listings = Array.from(unique.values()).filter((row) => row !== null);
    const missing =
      completed > 0 &&
      (listings.length > 0 || rejected === 0) &&
      (status === "failed" || status === "throttled" || status === "rejected")
        ? secondPage
          ? { pageFailure: status }
          : { internshipFailure: status }
        : {};
    if (
      listings.length ||
      "internshipFailure" in missing ||
      "pageFailure" in missing
    ) {
      truncated ||= status !== "ok";
      status = listings.length ? "ok" : "empty";
    } else if (status === "ok") status = rejected ? "rejected" : "empty";
    return {
      source,
      ...missing,
      pagesRead: completed,
      checkedAt,
      status,
      truncated,
      rejected,
      overlaps,
      retryAfter,
      listings,
    };
  }
  try {
    const queue = urls(source, scope).map((url) => ({
      url,
      second: false,
      prior: 0,
      knownTotal: 0,
    }));
    for (const { url, second, prior, knownTotal } of queue) {
      secondPage = second;
      limit.throwIfAborted();
      const response = await fetch(url, {
        redirect: "error",
        headers: { accept: "application/json" },
        signal: limit,
      });
      if (!response.ok) {
        await response.body?.cancel();
        const retry = response.headers.get("retry-after");
        if (response.status === 429)
          return finish("throttled", retryDelay(retry));
        return finish("failed", retry ? retryDelay(retry) : null);
      }
      const page = await read(response, source);
      if (!page) return finish("rejected");
      const cursor = page.nextCursor;
      const more =
        page.jobs.length >= pageSize ||
        !!page.hasMore ||
        !!cursor ||
        Math.max(knownTotal, page.totalCount ?? 0) > prior + page.jobs.length;
      if (
        !employer &&
        !second &&
        (source === "himalayas"
          ? page.jobs.length > 0
          : cursor && cursor.length <= 2048)
      ) {
        const next = new URL(url);
        if (source === "jobicy" && cursor)
          next.searchParams.set("cursor", cursor);
        else next.searchParams.set("page", "2");
        queue.push({
          url: next.href,
          second: true,
          prior: page.jobs.length,
          knownTotal: page.totalCount ?? 0,
        });
      } else if (!employer) truncated ||= more;
      if (!employer) truncated ||= page.jobs.length > pageSize;
      const rows = employer
        ? page.jobs.map((row) => employerListing(source, row, scope))
        : await Promise.all(
            page.jobs
              .slice(0, pageSize)
              .map((row) =>
                source === "jobicy"
                  ? jobicy(row, scope)
                  : himalayas(row, scope),
              ),
          );
      for (const row of rows) {
        if (row === undefined) continue;
        if (!row) {
          rejected++;
          continue;
        }
        const prior = unique.get(row.id);
        if (prior === undefined) unique.set(row.id, row);
        else if (
          !prior ||
          !sameInput(prior, row) ||
          JSON.stringify(row) !== JSON.stringify(prior)
        ) {
          // Suppress both conflicting versions rather than selecting by page order.
          rejected += prior ? 2 : 1;
          unique.set(row.id, null);
        } else overlaps++;
      }
      completed++;
    }
    return finish("ok");
  } catch {
    return finish("failed");
  }
}
