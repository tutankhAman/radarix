import { z } from "zod";
import { session } from "../../archive/api";
import type { Discovery, Profile, Scope } from "../contracts";
import { parseDiscovery } from "./parse";

export type Search = {
  requestId: string;
  profileId: Profile;
  scope: Scope;
  snapshotId?: string;
};
export type Action =
  { kind: "open"; requestId: string } | { kind: "discover"; query: Search };

const savedSearch = z.object({
  id: z.uuid(),
  checked: z.iso.datetime().optional(),
  until: z.iso.datetime().optional(),
});
type SavedSearch = z.infer<typeof savedSearch>;
export function readHistory(): SavedSearch[] {
  try {
    return z
      .array(z.union([savedSearch, z.uuid().transform((id) => ({ id }))]))
      .max(20)
      .parse(
        JSON.parse(sessionStorage.getItem("sprout.demo.discovery") ?? "[]"),
      );
  } catch {
    return [];
  }
}
export function retain(ids: SavedSearch[]) {
  sessionStorage.setItem("sprout.demo.discovery", JSON.stringify(ids));
}
export class SearchError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
const errors: Record<number, string> = {
  400: "Check the selected class and region, then start a new search.",
  401: "Access denied. Demo access is unavailable.",
  404: "This search is unavailable in this session.",
  409: "The search is still running. Check the same request again shortly.",
  410: "Search expired. Select Discover to check current listings.",
  429: "Too many requests. Wait before starting another search.",
  502: "The discovery workflow couldn’t complete the request.",
  503: "Live discovery is unavailable. Evaluation is still available.",
};
export async function request(
  action: Action,
  signal: AbortSignal,
): Promise<Discovery> {
  const open = action.kind === "open";
  const id = open ? action.requestId : action.query.requestId;
  const endpoint = "/api/discovery/runs";
  const response = await fetch(open ? `${endpoint}/${id}` : endpoint, {
    method: open ? "GET" : "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Sprout-Access": "demo",
      "X-Sprout-Session": session(),
    },
    body: open ? null : JSON.stringify(action.query),
    signal,
    redirect: "error",
    cache: "no-store",
  });
  if (response.status !== 200)
    throw new SearchError(
      response.status,
      errors[response.status] ?? "Discovery is temporarily unavailable.",
    );
  const result = parseDiscovery(
    await response.json().catch((error: unknown) => {
      if (error instanceof SyntaxError) return null;
      throw error;
    }),
  );
  if (
    !result ||
    result.requestId !== id ||
    (!open &&
      (result.profileId !== action.query.profileId ||
        result.scope !== action.query.scope))
  )
    throw new SearchError(
      422,
      "We couldn’t verify this response. No listings from it are shown.",
    );
  if (expires(result) <= Date.now())
    throw new SearchError(
      410,
      "Search expired. Select Discover to check current listings.",
    );
  return result;
}
export function expires(result: Discovery) {
  let end = Date.parse(result.validUntil);
  for (const item of result.leads) {
    if (item.action === "expired") continue;
    if (item.expiresAt) end = Math.min(end, Date.parse(item.expiresAt));
    if (item.deadline) {
      const cutoff = Date.parse(item.deadline);
      // A disputed past cutoff is historical evidence, not a live timer.
      if (
        result.policyVersion === "discovery-v2" &&
        item.action !== "confirmed" &&
        cutoff <= Date.parse(result.observedAt)
      )
        continue;
      end = Math.min(end, cutoff);
    }
  }
  return end;
}
