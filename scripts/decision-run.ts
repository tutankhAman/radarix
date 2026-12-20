import worker from "../src/worker";
import { main as bind } from "../workflows/nodes/context";
import { main as deadline } from "../workflows/nodes/deadline";
import { wording } from "../workflows/nodes/digest";
import { main as eligibility } from "../workflows/nodes/eligibility";
import { main as output } from "../workflows/nodes/output";
import { main as rank } from "../workflows/nodes/rank";
import { main as review } from "../workflows/nodes/review";
import { main as score } from "../workflows/nodes/score";
import { inspectFeeds } from "./inspect-feeds";
export async function evaluateCase(caseId: string) {
  const { profileId, referenceTime } = bind({ caseId });
  const { status, feedErrors, rows, records, merged, inputCount } =
    await inspectFeeds(caseId, async (url, options) =>
      worker.fetch(new Request(url, options), {}),
    );
  const { dated } = deadline({ records, referenceTime });
  const { decisions } = eligibility({ dated, profileId });
  const { eligible } = review({ decisions });
  const { shortlist } = rank(score({ decisions: eligible }));
  let calls = 0;
  const reply = await wording(shortlist.length, async () => {
    calls++;
    return "";
  });
  return {
    calls,
    ...output({
      caseId,
      status,
      feedErrors,
      rows,
      inputCount,
      decisions,
      shortlist,
      merged,
      reply,
    }),
  };
}
