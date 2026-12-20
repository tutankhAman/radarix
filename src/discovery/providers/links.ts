import type { Source } from "../contracts";

const uuid = "[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}";
const hosts = {
  greenhouse:
    /^https:\/\/(?:job-boards|boards)\.greenhouse\.io\/canonical\/jobs\/[1-9]\d*$/,
  ashby: new RegExp(`^https://jobs[.]ashbyhq[.]com/sarvam/${uuid}$`),
  lever: new RegExp(`^https://jobs[.]lever[.]co/fampay/${uuid}$`),
  jobicy: /^https:\/\/jobicy\.com\/jobs\/[1-9]\d*-[a-z0-9-]+$/,
  himalayas:
    /^https:\/\/himalayas\.app\/companies\/[a-z0-9-]+\/jobs\/[a-z0-9-]+(?:\?utm_source=[a-zA-Z0-9_-]+)?$/,
};
export function safeLink(source: Source, value: string): boolean {
  return value.length <= 512 && hosts[source].test(value);
}
