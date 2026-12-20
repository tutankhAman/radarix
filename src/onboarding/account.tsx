import { type ReactNode, useEffect, useState } from "react";
import { z } from "zod";
import {
  type Profile,
  parseSaved,
  readSaved,
  type Saved,
  save,
  schema,
} from "./profile";

const record = z.strictObject({ profile: schema, revision: z.uuid() });
const cacheKey = "sprout.campus.v1";
export type Account = { data: Saved | null; revision: string | null };
async function request(method: "GET" | "PUT" | "DELETE", body?: unknown) {
  const res = await fetch("/api/profile", {
    method,
    headers: { "x-sprout-profile": "1", "content-type": "application/json" },
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(6000),
    body: body ? JSON.stringify(body) : null,
  });
  if (!res.ok) throw Error("Profile request failed");
  return record.nullable().parse(await res.json());
}
export async function writeProfile(profile: Profile, revision: string | null) {
  const saved = await request("PUT", { profile, revision });
  if (
    !saved ||
    (!revision && (await request("GET"))?.revision !== saved.revision)
  )
    throw Error("Profile cookie unavailable");
  return saved.revision;
}
export async function forgetProfile(revision: string) {
  await request("DELETE", { revision });
}
export function cache(data: Saved | null, revision: string | null) {
  if (data?.sample) return save(data, true);
  if (data && !revision) return save(data, false);
  try {
    if (!save(null, false)) return false;
    if (data)
      localStorage.setItem(
        cacheKey,
        JSON.stringify({ revision, ids: data.ids, status: data.status }),
      );
    else localStorage.removeItem(cacheKey);
    return true;
  } catch {
    return false;
  }
}
async function load(): Promise<Account> {
  const local = readSaved();
  if (local?.sample) return { data: local, revision: null };
  const current = await request("GET");
  if (!current) return { data: local, revision: null };
  const { profile, revision } = current;
  const data: Saved = {
    profile,
    ids: [],
    sample: false,
    status: "unavailable",
  };
  try {
    const value = JSON.parse(localStorage.getItem(cacheKey) ?? "null");
    if (value?.revision === revision)
      return {
        data:
          parseSaved(
            JSON.stringify({ ...data, ids: value.ids, status: value.status }),
          ) ?? data,
        revision,
      };
  } catch {
    /* A saved profile also works without a local shortlist. */
  }
  return { data, revision };
}
export function WithProfile({
  children,
}: {
  children: (account: Account) => ReactNode;
}) {
  const [account, set] = useState<Account>();
  const [failed, fail] = useState(false);
  useEffect(() => {
    let live = true;
    load().then(
      (value) => {
        if (live) set(value);
      },
      () => {
        if (live) {
          fail(true);
          set({ data: readSaved(), revision: null });
        }
      },
    );
    function restore(event: PageTransitionEvent) {
      if (event.persisted) location.reload();
    }
    window.addEventListener("pageshow", restore);
    return () => {
      live = false;
      window.removeEventListener("pageshow", restore);
    };
  }, []);
  if (!account)
    return (
      <p className="p-6 text-[#15372e]" role="status">
        Opening your radar…
      </p>
    );
  return (
    <>
      {failed && (
        <p role="alert" className="bg-amber-50 p-4 text-center text-amber-950">
          Couldn’t load server preferences.{" "}
          <a className="underline" href={location.pathname}>
            Try again
          </a>
        </p>
      )}
      {children(account)}
    </>
  );
}
