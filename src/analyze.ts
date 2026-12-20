import { extract } from "./extract";
import { prove } from "./proof";
import { explain, verify } from "./proof/inspect";
import { guardGaps, refine } from "./semantic";
import type { Packet, Review } from "./types";
export async function analyze(
  packet: Packet,
  key: string,
  detailed: boolean,
): Promise<Review | null> {
  const local = extract(packet);
  const { input: enriched, engine } = await refine(local, key);
  const inputRecords = guardGaps(enriched);
  const additions = new Map(
    inputRecords.records
      .filter((r, i) => r !== local.records[i])
      .map((r) => [r.id, r]),
  );
  const result = prove(inputRecords);
  const { decision, evidence } = result;
  const verification = verify(inputRecords, result);
  const known = new Set(packet.documents.map((d) => d.id));
  if (
    (!verification.valid && decision !== "insufficient_info") ||
    evidence.length < 1 ||
    evidence.length > 5 ||
    new Set(evidence).size !== evidence.length ||
    evidence.some((id) => !known.has(id))
  )
    return null;
  if (!detailed) return result;
  // Re-extract each reduced packet so that links and superseded facts
  // are resolved independently after the referenced record disappears.
  const audit =
    packet.documents.length === 1
      ? []
      : evidence.map((id) => {
          const trial = extract({
            ...packet,
            documents: packet.documents.filter((d) => d.id !== id),
          });
          // Retain only validated values from unchanged, still authoritative
          // records. Re-resolve references instead of reusing the full answer.
          trial.records = trial.records.map((r) => {
            const extra = additions.get(r.id);
            return extra?.kind === r.kind &&
              r.supersedes.join() === extra.supersedes.join()
              ? extra
              : r;
          });
          const alternate = prove(trial);
          const policyPresent = trial.records.some(
            (r) => r.kind === "final" || r.kind === "draft",
          );
          return {
            id,
            decision: alternate.decision,
            summary: alternate.summary,
            evidence: policyPresent ? alternate.evidence : [],
          };
        });
  return {
    ...explain(inputRecords, result, verification),
    engine,
    audit,
  };
}
