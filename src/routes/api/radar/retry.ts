import type { Review, Snapshot } from "../../../db/store";
export type Pending = {
  fingerprint: string;
  snapshot: Snapshot;
  review?: Review | undefined;
};
const encoder = new TextEncoder();
async function key(secret: string) {
  const raw = await crypto.subtle.digest("SHA-256", encoder.encode(secret));
  return crypto.subtle.importKey("raw", raw, "AES-GCM", false, [
    "encrypt",
    "decrypt",
  ]);
}
function binding(owner: string, id: string) {
  return encoder.encode(JSON.stringify(["archive-retry-v1", owner, id]));
}
export async function seal(secret: string, owner: string, pending: Pending) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = encoder.encode(
    JSON.stringify({ ...pending, expires: Date.now() + 3600000 }),
  );
  const encrypted = await crypto.subtle.encrypt(
    {
      name: "AES-GCM",
      iv,
      additionalData: binding(owner, pending.snapshot.requestId),
    },
    await key(secret),
    data,
  );
  let binary = String.fromCharCode(...iv);
  for (const byte of new Uint8Array(encrypted))
    binary += String.fromCharCode(byte);
  return btoa(binary);
}
export async function unseal(
  secret: string,
  owner: string,
  id: string,
  token: string,
): Promise<Pending> {
  const raw = atob(token);
  if (btoa(raw) !== token) throw Error("Malformed retry");
  const bytes = Uint8Array.from(raw, (c) => c.charCodeAt(0));
  const result = await crypto.subtle.decrypt(
    {
      name: "AES-GCM",
      iv: bytes.slice(0, 12),
      additionalData: binding(owner, id),
    },
    await key(secret),
    bytes.slice(12),
  );
  const pending = JSON.parse(new TextDecoder().decode(result));
  if (!(pending.expires > Date.now())) throw Error("Expired retry");
  return pending;
}
