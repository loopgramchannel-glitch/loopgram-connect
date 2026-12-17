import { AwsClient } from "aws4fetch";
import { kvGet, kvPut } from "./backend.server";
import { readEnv } from "./worker-env";
import { soundEligible, type PixabayItem, type PixabayKindT } from "./pixabay";

const CACHE_SECONDS = 86400;
export function pixabayR2() {
  const accessKeyId = readEnv("R2_ACCESS_KEY_ID"),
    secretAccessKey = readEnv("R2_SECRET_ACCESS_KEY");
  const endpoint = readEnv("R2_ENDPOINT"),
    bucket = readEnv("R2_BUCKET_NAME"),
    publicUrl = readEnv("R2_PUBLIC_URL");
  if (!accessKeyId || !secretAccessKey || !endpoint || !bucket || !publicUrl)
    throw new Error("503: Media storage is not configured.");
  return {
    client: new AwsClient({ accessKeyId, secretAccessKey, service: "s3", region: "auto" }),
    base: `${endpoint.replace(/\/$/, "")}/${bucket}`,
    publicUrl: publicUrl.replace(/\/$/, ""),
  };
}
export function pixabayMediaUrl(raw: string): string {
  const u = new URL(raw);
  if (
    u.protocol !== "https:" ||
    u.username ||
    u.password ||
    !(u.hostname === "pixabay.com" || u.hostname.endsWith(".pixabay.com"))
  )
    throw new Error("502: Invalid Pixabay media address.");
  return u.href;
}
export async function pixabayQuery(kind: PixabayKindT, params: Record<string, string>) {
  const key = readEnv("PIXABAY_API_KEY");
  if (!key) throw new Error("503: Add PIXABAY_API_KEY in project secrets.");
  const u = new URL(
    kind === "video" ? "https://pixabay.com/api/videos/" : "https://pixabay.com/api/",
  );
  for (const [k, v] of Object.entries({
    ...params,
    safesearch: "true",
    ...(kind === "photo" ? { image_type: "photo" } : {}),
  }))
    u.searchParams.set(k, v);
  const cacheKey = `pixabay:api:${kind}:${u.searchParams.toString()}`;
  const cached = await kvGet(cacheKey);
  if (cached) {
    try {
      return JSON.parse(cached) as { hits: Record<string, unknown>[]; totalHits: number };
    } catch {
      /* re-fetch corrupted cache */
    }
  }
  u.searchParams.set("key", key);
  let r: Response;
  try {
    r = await fetch(u, { redirect: "manual", signal: AbortSignal.timeout(12000) });
  } catch {
    throw new Error("502: Pixabay is not responding. Try again later.");
  }
  if (!r.ok)
    throw new Error(
      r.status === 429
        ? "429: Pixabay's request limit was reached. Wait a minute."
        : `502: Pixabay request failed (${r.status}).`,
    );
  const j = (await r.json()) as { hits: Record<string, unknown>[]; totalHits: number };
  if (!Array.isArray(j.hits)) throw new Error("502: Pixabay returned an invalid result.");
  // Fail closed when caching is unavailable: Pixabay requires every query to be cached for 24 hours.
  await kvPut(cacheKey, JSON.stringify(j), CACHE_SECONDS);
  return j;
}
export function pixabayItem(hit: Record<string, unknown>, kind: PixabayKindT): PixabayItem | null {
  const id = Number(hit["id"]);
  if (!Number.isSafeInteger(id) || id < 1) return null;
  let media = "",
    preview = "",
    width = 0,
    height = 0;
  if (kind === "video") {
    const versions = Object.values(hit["videos"] ?? {}) as Record<string, unknown>[];
    const v = versions
      .filter((v) => v["url"] && Number(v["size"]) <= 32 * 1024 * 1024)
      .sort((a, b) => Number(b["width"]) - Number(a["width"]))[0];
    if (!v) return null;
    media = String(v["url"]);
    width = Number(v["width"]);
    height = Number(v["height"]);
    preview = String(v["thumbnail"] ?? hit["userImageURL"] ?? "");
  } else {
    media = String(hit["imageURL"] || hit["fullHDURL"] || hit["largeImageURL"] || "");
    preview = String(hit["webformatURL"] || hit["previewURL"] || "");
    width = Number(hit["imageWidth"]);
    height = Number(hit["imageHeight"]);
  }
  if (!media || !(width > 0 && height > 0)) return null;
  try {
    media = pixabayMediaUrl(media);
    if (preview) preview = pixabayMediaUrl(preview);
  } catch {
    return null;
  }
  const pageUrl = String(hit["pageURL"] ?? "");
  try {
    pixabayMediaUrl(pageUrl);
  } catch {
    return null;
  }
  return {
    id,
    kind,
    title: String(hit["tags"] || `Pixabay ${kind} ${id}`).slice(0, 200),
    pageUrl,
    preview,
    media,
    width,
    height,
    user: String(hit["user"] ?? "").slice(0, 100),
  };
}
export async function copyPixabay(url: string, key: string, mime: string) {
  let r: Response;
  try {
    r = await fetch(pixabayMediaUrl(url), {
      redirect: "manual",
      signal: AbortSignal.timeout(60000),
    });
  } catch {
    throw new Error("502: Could not download this Pixabay file.");
  }
  if (!r.ok || !r.body) throw new Error("502: Pixabay did not send the file.");
  // Bounded copies keep both the chunks and final upload buffer within the website's memory budget.
  const max = 32 * 1024 * 1024;
  if (Number(r.headers.get("content-length")) > max) {
    await r.body.cancel();
    throw new Error("400: File exceeds the 32 MB import limit.");
  }
  const reader = r.body.getReader();
  let size = 0;
  const parts: Uint8Array[] = [];
  while (true) {
    const chunk = await reader.read();
    if (chunk.done) break;
    size += chunk.value.byteLength;
    if (size > max) {
      await reader.cancel();
      throw new Error("400: File exceeds the 32 MB import limit.");
    }
    parts.push(chunk.value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const p of parts) {
    bytes.set(p, offset);
    offset += p.length;
  }
  const { client, base, publicUrl } = pixabayR2();
  const put = await client.fetch(`${base}/${key}`, {
    method: "PUT",
    body: bytes,
    headers: { "Content-Type": mime },
  });
  if (!put.ok) throw new Error(`502: Media storage refused the file (${put.status}).`);
  return `${publicUrl}/${key}`;
}
export async function requirePixabaySound(videoUrl: string) {
  const match = /\/media\/originals\/(pix-video-\d+)\.mp4$/.exec(videoUrl);
  if (!match) throw new Error("400: Invalid Pixabay video.");
  const { client, base } = pixabayR2();
  const r = await client.fetch(`${base}/media/checks/${match[1]}.json`);
  if (!r.ok) throw new Error("400: This video is waiting for sound verification.");
  const v = (await r.json()) as {
    videoUrl?: string;
    audible?: boolean;
    width?: number;
    height?: number;
  };
  if (v.videoUrl !== videoUrl || !soundEligible(v.audible === true, v.width ?? 0, v.height ?? 0))
    throw new Error("400: Only vertical Pixabay videos with verified sound can be published.");
}
