const entities: Record<string, string> = {
  amp: "&",
  apos: "'",
  quot: '"',
  nbsp: " ",
  ndash: "–",
  mdash: "—",
  rsquo: "’",
  lt: "<",
  gt: ">",
  commat: "@",
  colon: ":",
  period: ".",
};
function decode(value: string) {
  return value.replace(
    /&(#\d{1,7}|#x[\da-f]{1,6}|[a-z]{2,10});/gi,
    (_, key: string) => {
      if (!key.startsWith("#"))
        return Object.hasOwn(entities, key.toLowerCase())
          ? (entities[key.toLowerCase()] ?? " ")
          : " ";
      const code =
        key[1]?.toLowerCase() === "x"
          ? Number.parseInt(key.slice(2), 16)
          : Number(key.slice(1));
      return code <= 0x10ffff ? String.fromCodePoint(code) : " ";
    },
  );
}
function hidden(tag: string) {
  for (const [, key, doubled, single, bare] of tag.matchAll(
    /\s+([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g,
  )) {
    const value = decode(doubled ?? single ?? bare ?? "").trim();
    if (key?.toLowerCase() === "hidden") return true;
    if (
      key?.toLowerCase() === "style" &&
      /(?:^|;)\s*(?:display\s*:\s*none|visibility\s*:\s*hidden)\b/i.test(value)
    )
      return true;
  }
  return false;
}
export function visible(raw: string) {
  const source = raw.slice(0, 48000);
  let truncated = source.length < raw.length;
  let skip = "",
    depth = 0;
  const parts: string[] = [];
  let last = 0;
  for (const matchTag of source.matchAll(
    /<!--[\s\S]*?(?:-->|$)|<(?:[^<>"']|"[^"]*"|'[^']*')*>|</g,
  )) {
    const tag = matchTag[0];
    if (tag === "<") return { text: "", truncated: true };
    if (!skip) parts.push(source.slice(last, matchTag.index));
    last = matchTag.index + tag.length;
    const match = /^<(\/?)([\w-]+)/.exec(tag);
    const name = match?.[2]?.toLowerCase();
    if (!name) continue;
    if (skip) {
      if (name === skip) {
        depth += match?.[1] ? -1 : 1;
        if (depth === 0) skip = "";
      }
      continue;
    }
    if (/^(img|input|hr|meta|link|source|br)$/.test(name)) {
      parts.push("\n");
      continue;
    }
    if (
      !match?.[1] &&
      (/^(script|style|template|noscript|iframe|svg|object)$/.test(name) ||
        hidden(tag))
    ) {
      skip = name;
      depth = 1;
      parts.push("\n");
      continue;
    }
    parts.push(
      /^(p|div|li|ul|ol|section|article|h[1-6]|tr|table)$/.test(name)
        ? "\n"
        : " ",
    );
  }
  if (!skip) parts.push(source.slice(last));
  else truncated = true;
  const plain = parts.join("");
  if (plain.includes("<")) truncated = true;
  const text = decode(plain)
    .normalize("NFKC")
    .replace(/[^\S\n]+/g, " ")
    .replace(/(?!\n)[\p{Cc}\p{Cf}<>]/gu, " ")
    .split(/(\s+)/)
    .map((word) =>
      !/^[(]?[bm]\.(?:tech|sc|eng)[.,)]?$/i.test(word) &&
      /@|\/\/|www\.|\.[a-z]{2,}(?:[/?#.,;:)]|$)|mailto:/i.test(word)
        ? "[redacted]"
        : word,
    )
    .join("")
    .replace(/[^\S\n]+/g, " ")
    .trim();
  return { text, truncated };
}
