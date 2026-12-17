import { postIsEmpty, type PostT } from "./posts";
import { writeCache } from "./posts.functions";

/** Shared trusted save: owner RPC and offline verification use identical durable/cache/search writes. */
export async function saveOwnerPost(p: PostT, me: { uid: string; email?: string | undefined }) {
  const { audit } = await import("./auth.server");
  const { d1, r2Probe } = await import("./backend.server");
  const { mediaKeyFromUrl, sniffMime, publishGate } = await import("./owner-content");
  if (postIsEmpty(p)) throw new Error("400: Write something or attach a video or picture.");
  const base = process.env["R2_PUBLIC_URL"] ?? "";
  const ownKey = p.videoUrl ? mediaKeyFromUrl(p.videoUrl, base) : null;
  if (
    p.published &&
    (p.source.startsWith("pixabay-video:") ||
      /^media\/originals\/pix-video-\d+\.mp4$/.test(ownKey ?? ""))
  ) {
    const { requirePixabaySound } = await import("./pixabay.server");
    await requirePixabaySound(p.videoUrl);
  }
  const check = async (url: string, label: string) => {
    if (!url) return null;
    const key = mediaKeyFromUrl(url, base);
    if (!key) throw new Error(`400: The ${label} must be uploaded from Studio.`);
    let probe;
    try {
      probe = await r2Probe(key);
    } catch {
      throw new Error(`503: Couldn't check the ${label} right now. Try again.`);
    }
    return { exists: probe.exists, mime: probe.head ? sniffMime(probe.head) : null };
  };
  // Video: our own upload is checked in storage; a pasted platform link must be one we know how to play.
  const { parseVideoSource } = await import("./video-source");
  const src = p.videoUrl ? parseVideoSource(p.videoUrl, { uploadBase: base || undefined }) : null;
  if (src && src.provider === "unknown")
    throw new Error(
      "400: That video link isn't supported. Use YouTube, Vimeo, Dailymotion, Twitch, Streamable, Facebook or a direct .mp4 link.",
    );
  const videoCheck =
    src?.provider === "loopgram" || (src && mediaKeyFromUrl(p.videoUrl, base))
      ? await check(p.videoUrl, "video")
      : null;
  const gate = publishGate(p.published, videoCheck, await check(p.imageUrl, "picture"));
  if (gate.status === "REJECTED") {
    await audit(me, "post.rejected", `post:${p.id}`, "denied");
    const msg: Record<string, string> = {
      VIDEO_MISSING: "The video file isn't in storage yet — upload it again.",
      VIDEO_BAD_SIGNATURE: "That file isn't a real video (MP4, WebM or MOV).",
      IMAGE_MISSING: "The picture isn't in storage yet — upload it again.",
      IMAGE_BAD_SIGNATURE: "That file isn't a real picture (JPG, PNG or WebP).",
    };
    throw new Error(`400: ${msg[gate.reason ?? ""] ?? "This post couldn't be checked."}`);
  }
  // Permanent save first; only then refresh the cache. Same id = same item, so retries never duplicate.
  let changed = 0;
  try {
    const now = Date.now();
    // Out-of-order guard: an older, delayed save can never overwrite a newer one.
    const r = await d1(
      `INSERT INTO posts (id, status, body, created_at, updated_at, updated_by) VALUES (?1, ?2, ?3, ?4, ?5, ?6)
         ON CONFLICT(id) DO UPDATE SET status = excluded.status, body = excluded.body, updated_at = excluded.updated_at, updated_by = excluded.updated_by
         WHERE posts.updated_at <= excluded.updated_at`,
      [p.id, gate.status, JSON.stringify(p), p.createdAt || now, now, me.uid],
    );
    changed = r.meta.changes ?? 1;
  } catch {
    throw new Error("502: Could not save (storage unavailable).");
  }
  if (changed === 0)
    throw new Error("409: A newer version of this post was saved. Reload and try again.");
  await writeCache();
  await audit(me, "post.save", `post:${p.id}`, "ok");
  // Search follows the saved state; failures go to a retry set and the next reconcile fixes them.
  const { syncPost } = await import("./algolia.server");
  const search = await syncPost(p, gate.status).catch(() => "failed");
  const { purgePostPages } = await import("./cf-purge.server");
  await purgePostPages([p.id]);
  return { ok: true, status: gate.status, search };
}
