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
const session = z.strictObject({
  id: z.string().min(1),
  username: z.string().min(1),
  saved: record.nullable(),
});
export type Account = {
  data: Saved | null;
  revision: string | null;
  id: string;
  username: string;
};
const guest: Account = { data: null, revision: null, id: "", username: "" };
async function request(
  method: string,
  id: string,
  body?: unknown,
  path = "profile",
) {
  const res = await fetch(`/api/${path}`, {
    method,
    headers: {
      "x-sprout-profile": "1",
      "x-sprout-user": id,
      "content-type": "application/json",
    },
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(12000),
    body: body ? JSON.stringify(body) : null,
  });
  if (!res.ok) throw Error(String(res.status));
  return res;
}
export async function writeProfile(
  id: string,
  profile: Profile,
  revision: string | null,
) {
  const saved = record.parse(
    await (await request("PUT", id, { profile, revision })).json(),
  );
  return saved.revision;
}
export async function forgetProfile(id: string, revision: string) {
  await request("DELETE", id, { revision });
}
const channel = "sprout.account";
const tab = crypto.randomUUID();
function clearHistory() {
  try {
    for (const key of [
      "sprout.demo.session",
      "radarix.board.v1",
      "radarix.dashboard.v1",
      "sprout.demo.runs",
      "sprout.demo.discovery",
      "sprout.personal.retry",
      "sprout.sample.retry",
    ])
      sessionStorage.removeItem(key);
  } catch {
    /* Session storage blocked. */
  }
}
export async function authenticate(
  mode: "register" | "login" | "logout",
  credentials?: { username: string; password: string },
) {
  await request("POST", "", credentials ?? {}, `auth/${mode}`);
  // A transient profile outage after sign-up is retried by the destination page.
  if (mode !== "logout" && (await current().catch(() => undefined)) === null)
    throw Error("cookies");
  if (mode !== "logout") save(null);
  clearHistory();
  if (typeof BroadcastChannel !== "undefined") {
    const bus = new BroadcastChannel(channel);
    bus.postMessage(tab);
    bus.close();
  }
  location.replace(mode === "logout" ? "/" : "/?setup=1");
}
function key(revision: string) {
  return `sprout.campus.${revision}`;
}
export function cache(data: Saved | null, revision: string | null) {
  if (data?.sample) return save(data);
  if (!revision) return false;
  try {
    if (data)
      localStorage.setItem(
        key(revision),
        JSON.stringify({ ids: data.ids, status: data.status }),
      );
    else localStorage.removeItem(key(revision));
    return true;
  } catch {
    return false;
  }
}
async function current() {
  return session.nullable().parse(await (await request("GET", "")).json());
}
async function load(): Promise<Account> {
  const sample = readSaved();
  if (sample?.sample) return { ...guest, data: sample };
  const identity = await current();
  if (!identity) return guest;
  const { id, username, saved } = identity;
  if (!saved) return { ...guest, id, username };
  const { profile, revision } = saved;
  let data: Saved = { profile, ids: [], sample: false, status: "uncached" };
  try {
    const value = JSON.parse(localStorage.getItem(key(revision)) ?? "null");
    if (value)
      data =
        parseSaved(
          JSON.stringify({ ...data, ids: value.ids, status: value.status }),
        ) ?? data;
  } catch {
    /* A saved profile also works without a local shortlist. */
  }
  return { data, revision, id, username };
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
          set(guest);
        }
      },
    );
    function restore(event: PageTransitionEvent) {
      if (event.persisted) location.reload();
    }
    window.addEventListener("pageshow", restore);
    const bus =
      typeof BroadcastChannel !== "undefined"
        ? new BroadcastChannel(channel)
        : null;
    if (bus)
      bus.onmessage = (event) => {
        if (event.data === tab) return;
        clearHistory();
        location.reload();
      };
    return () => {
      live = false;
      bus?.close();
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
