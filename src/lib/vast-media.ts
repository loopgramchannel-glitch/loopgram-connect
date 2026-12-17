type RecordValue = Record<string, unknown>;
function record(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null;
}
export function safeAdUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password ? url.href : null;
  } catch { return null; }
}
export function selectVastMedia(response: unknown) {
  if (!record(response) || !Array.isArray(response['ads'])) return null;
  for (const ad of response['ads']) {
    if (!record(ad) || !Array.isArray(ad['creatives'])) continue;
    for (const creative of ad['creatives']) {
      if (!record(creative) || creative['type'] !== "linear" || !Array.isArray(creative['mediaFiles'])) continue;
      const media = creative['mediaFiles'].find((file: unknown) => record(file) &&
        (file['mimeType'] === "video/mp4" || file['mimeType'] === "video/webm") &&
        !file['apiFramework'] && safeAdUrl(file['fileURL']));
      if (!record(media)) continue;
      const url = safeAdUrl(media['fileURL']);
      if (!url) continue;
      const skip = creative['skipDelay'];
      return { ad, creative, url,
        skipDelay: typeof skip === "number" && Number.isFinite(skip) && skip >= 0 ? skip : null,
        clickUrl: safeAdUrl(record(creative['videoClickThroughURLTemplate'])
          ? creative['videoClickThroughURLTemplate']['url'] : creative['videoClickThroughURLTemplate']),
      };
    }
  }
  return null;
}