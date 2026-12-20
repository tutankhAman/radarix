import { main as context } from "../nodes/context";
export function main({ scheduled_for }: { scheduled_for?: string } = {}) {
  // The schedule editor does not currently expose trigger fields to custom functions.
  const time =
    scheduled_for === undefined ? Date.now() : Date.parse(scheduled_for);
  if (!Number.isFinite(time)) throw Error("Missing scheduled instant");
  const { caseId, profileId, policyVersion, referenceTime } = context({
    caseId: "morning-five",
  });
  const start = new Date(time);
  start.setUTCHours(3, 30, 0, 0);
  if (start.getTime() > time) start.setUTCDate(start.getUTCDate() - 1);
  const slot = start.toISOString();
  return {
    payload: JSON.stringify({
      slot,
      caseId,
      profileId,
      policyVersion,
      referenceTime,
    }),
  };
}
