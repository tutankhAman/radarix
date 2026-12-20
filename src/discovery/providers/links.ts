import type { Source } from "../contracts";

const hosts = {
  jobicy: /^https:\/\/jobicy\.com\/jobs\/[1-9]\d*-[a-z0-9-]+$/,
  himalayas:
    /^https:\/\/himalayas\.app\/companies\/[a-z0-9-]+\/jobs\/[a-z0-9-]+(?:\?utm_source=[a-zA-Z0-9_-]+)?$/,
};
export function safeLink(source: Source, value: string): boolean {
  return value.length <= 512 && hosts[source].test(value);
}
