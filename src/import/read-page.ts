export async function readPage(image: string, signal: AbortSignal) {
  const response = await fetch("/api/read-image", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ image }),
    signal: AbortSignal.any([signal, AbortSignal.timeout(35000)]),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || typeof data?.text !== "string" || !data.text.trim())
    throw Error(
      data?.error || "Could not read this page. Retry with a clearer image.",
    );
  return data.text.trim() as string;
}
