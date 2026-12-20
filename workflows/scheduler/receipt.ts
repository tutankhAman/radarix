import { object } from "../../src/contracts/feed";
export function main({
  body,
  status_code,
}: {
  body: string;
  status_code: number;
}) {
  if (status_code !== 200) throw Error("Morning callback unavailable");
  const data: unknown = JSON.parse(body);
  if (
    !object(data) ||
    !object(data.result) ||
    data.result.caseId !== "morning-five" ||
    !data.result.runId ||
    !data.result.requestId
  )
    throw Error("Missing scheduled result");
  return { result: data.result };
}
