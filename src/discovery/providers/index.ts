import { z } from "zod";
import type { Batch, Listing, Scope, Source } from "../contracts";
import { sameInput } from "../fit/passages";
import { boardUrl, defaults } from "./boards";
import { employerListing } from "./employers";
import { himalayas, jobicy } from "./normalize";

const pageSize = 20;
const pagesPerFilter = 4;
const maxBytes = 1_000_000;
const envelope = z.object({
  jobs: z.array(z.unknown()).max(1000),
  totalCount: z.int().nonnegative().optional(),
  hasMore: z.boolean().optional(),
  nextCursor: z.string().nullish(),
  success: z.literal(true).optional(),
});

function urls(source: Source, scope: Scope, tenant?: string) {
  if (source !== "jobicy" && source !== "himalayas")
    return [boardUrl(source, tenant ?? defaults[source])];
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
  tenant?: string,
): Promise<Batch> {
  const checkedAt = new Date().toISOString();
  const limit = AbortSignal.any([signal, AbortSignal.timeout(7000)]);
  const employer = source !== "jobicy" && source !== "himalayas";
  const unique = new Map<string, Listing | null>();
  let filtered = false,
    laterPage = false,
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
        ? laterPage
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
    } else if (status === "ok")
      status = rejected && !filtered ? "rejected" : "empty";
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
    const queue = urls(source, scope, tenant).map((url) => ({
      url,
      number: 1,
      prior: 0,
      knownTotal: 0,
      cursors: new Set<string>(),
      identities: new Set<string>(),
    }));
    // Append to the same queue so both filters run before either advances.
    for (const query of queue) {
      const { url, number, prior, knownTotal, cursors, identities } = query;
      laterPage = number > 1;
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
      const rows = employer
        ? page.jobs.map((row) => employerListing(source, row, scope, tenant))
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
        if (row === undefined) {
          filtered = true;
          continue;
        }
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
      if (employer) continue;

      const count = prior + page.jobs.length;
      const total = Math.max(knownTotal, page.totalCount ?? 0);
      const cursor = page.nextCursor;
      const more =
        !!cursor ||
        !!page.hasMore ||
        total > count ||
        (!total && page.hasMore === undefined && page.jobs.length >= pageSize);
      truncated ||= page.jobs.length > pageSize;
      if (
        !page.jobs.length ||
        page.hasMore === false ||
        (total > 0 && count >= total && !cursor && !page.hasMore)
      ) {
        truncated ||= more;
        continue;
      }

      // Repeated IDs can arrive reordered or with a fresh continuation token.
      const key = rows
        .flatMap((row) => (row ? [row.id] : []))
        .sort()
        .join(",");
      if (key && identities.has(key)) {
        truncated = true;
        continue;
      }
      identities.add(key);
      if (number === pagesPerFilter) {
        truncated ||= more || source === "himalayas";
        continue;
      }
      const next = new URL(url);
      if (source === "jobicy") {
        if (!cursor || cursor.length > 2048 || cursors.has(cursor)) {
          truncated ||= more;
          continue;
        }
        cursors.add(cursor);
        next.searchParams.set("cursor", cursor);
      } else {
        next.searchParams.set("page", String(number + 1));
      }
      queue.push({
        ...query,
        url: next.href,
        number: number + 1,
        prior: count,
        knownTotal: total,
      });
    }
    return finish("ok");
  } catch {
    return finish("failed");
  }
}
