import { z } from "zod";
import { main as bind } from "../../../../workflows/nodes/context";

const context = bind({ caseId: "morning-five" });
const schema = z.strictObject({
  slot: z.iso.datetime({ offset: true }),
  caseId: z.literal(context.caseId),
  profileId: z.literal(context.profileId),
  policyVersion: z.literal(context.policyVersion),
  referenceTime: z.literal(context.referenceTime),
});
export async function schedule(data: unknown) {
  const entry = schema.safeParse(data);
  if (!entry.success) return null;
  const { slot, caseId, profileId, policyVersion } = entry.data;
  const time = Date.parse(slot);
  const age = Date.now() - time;
  if (time % 86400000 !== 12600000 || age < -60000 || age > 86400000)
    return null;
  const scheduledFor = new Date(time).toISOString();
  const fingerprint = JSON.stringify([
    "morning",
    scheduledFor,
    caseId,
    profileId,
    policyVersion,
  ]);
  const bytes = new Uint8Array(
    await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(fingerprint),
    ),
  );
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join(
    "",
  );
  const requestId = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-8${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
  return { requestId, caseId, scheduledFor, fingerprint };
}
