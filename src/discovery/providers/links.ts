import type { Source } from "../contracts";
import { boards } from "./boards";

const uuid = "[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}";
const hosts = {
  greenhouse:
    /^https:\/\/(?:job-boards|boards)(?:\.eu)?\.greenhouse\.io\/([a-z0-9-]+)\/jobs\/([1-9]\d*)(?:\?gh_jid=\2)?$/,
  ashby: new RegExp(`^https://jobs[.]ashbyhq[.]com/([A-Za-z0-9-]+)/${uuid}$`),
  lever: new RegExp(`^https://jobs[.]lever[.]co/([a-z0-9-]+)/${uuid}$`),
  jobicy: /^https:\/\/jobicy\.com\/jobs\/[1-9]\d*-[a-z0-9-]+$/,
  himalayas:
    /^https:\/\/himalayas\.app\/companies\/[a-z0-9-]+\/jobs\/[a-z0-9-]+(?:\?utm_source=[a-zA-Z0-9_-]+)?$/,
};
export function safeLink(
  source: Source,
  value: string,
  tenant?: string,
): boolean {
  if (value.length > 512) return false;
  const match = hosts[source].exec(value);
  if (!match) return false;
  if (source === "jobicy" || source === "himalayas") return true;
  const slug = match[1];
  return (
    !!slug &&
    (!tenant || slug === tenant) &&
    Object.hasOwn(boards[source], slug)
  );
}
