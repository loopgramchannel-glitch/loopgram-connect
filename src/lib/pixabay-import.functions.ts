import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { PixabayCount, PixabayKind, pixabayPostId, pixabaySource } from "./pixabay";
import { Post, mixKey } from "./posts";

const tok = z.object({ token: z.string().min(20).max(4096) });
export const studioPixabaySearch = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    tok
      .extend({
        kind: PixabayKind,
        query: z.string().trim().min(1).max(100),
        count: PixabayCount,
        page: z.number().int().min(1).max(3).default(1),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const { requireOwner } = await import("./auth.server");
    await requireOwner(data.token);
    const { pixabayQuery, pixabayItem } = await import("./pixabay.server");
    const perPage = Math.min(200, data.count);
    if ((data.page - 1) * perPage >= data.count) return { items: [], hasMore: false, total: 0 };
    const j = await pixabayQuery(data.kind, {
      q: data.query,
      per_page: String(perPage),
      page: String(data.page),
    });
    const items = j.hits
      .map((h) => pixabayItem(h, data.kind))
      .filter((h) => h !== null)
      .slice(0, data.count - (data.page - 1) * perPage);
    return {
      items,
      total: j.totalHits,
      hasMore: data.page * perPage < Math.min(data.count, j.totalHits),
    };
  });
export const studioImportPixabay = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    tok.extend({ kind: PixabayKind, id: z.number().int().positive() }).parse(d),
  )
  .handler(async ({ data }) => {
    const { requireOwner, audit } = await import("./auth.server");
    const me = await requireOwner(data.token);
    const { d1 } = await import("./backend.server");
    const id = pixabayPostId(data.kind, data.id);
    if ((await d1("SELECT id FROM posts WHERE id = ?1", [id])).results.length)
      throw new Error("409: This Pixabay item is already saved.");
    const { pixabayQuery, pixabayItem, copyPixabay } = await import("./pixabay.server");
    const j = await pixabayQuery(data.kind, { id: String(data.id), per_page: "3" });
    const hit = j.hits.find((h) => Number(h["id"]) === data.id);
    const item = hit ? pixabayItem(hit, data.kind) : null;
    if (!item) throw new Error("404: This Pixabay item is no longer available or is too large.");
    if (data.kind === "video" && item.width / item.height >= 0.9)
      throw new Error("400: Only vertical videos can be imported into Shorts.");
    const key = data.kind === "video" ? `media/originals/${id}.mp4` : `media/images/${id}.jpg`;
    const mediaUrl = await copyPixabay(
      item.media,
      key,
      data.kind === "video" ? "video/mp4" : "image/jpeg",
    );
    let imageUrl = data.kind === "photo" ? mediaUrl : "";
    if (data.kind === "video" && item.preview) {
      try {
        imageUrl = await copyPixabay(item.preview, `media/images/${id}.jpg`, "image/jpeg");
      } catch {
        /* optional video cover */
      }
    }
    await audit(me, "media.pixabay.import", key, "ok");
    // The browser uses studioPostSave, exactly like TikTok. Videos remain drafts;
    // publication still requires a trusted sound marker, never a browser assertion.
    return {
      post: Post.parse({
        id,
        title: item.title,
        text: `By ${item.user || "a Pixabay contributor"} on Pixabay\n${item.pageUrl}`,
        source: pixabaySource(data.kind, data.id),
        mix: mixKey(`pixabay:${item.user}`),
        videoUrl: data.kind === "video" ? mediaUrl : "",
        imageUrl,
        ratio: item.width / item.height,
        createdAt: Date.now(),
        published: data.kind === "photo",
      }),
      key,
    };
  });
