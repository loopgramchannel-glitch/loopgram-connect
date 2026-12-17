// Shared posts queries (Home, Shorts, Explore, Search, watch page): one cache entry per list.
// Everything here reads static files from the media CDN (lib/api.ts); visitors never call the server.
import { infiniteQueryOptions, queryOptions } from "@tanstack/react-query";
import { fetchArchivePage, fetchFeed, fetchManifest, fetchPost } from "@/lib/api";
import { hourSeed, mixFeed } from "@/lib/feed-mix";
import type { PostT } from "@/lib/posts";

export const FEED_PAGE = 20;
export type FeedPage = { posts: PostT[]; next: string | null; cats: string[] };

// Always a list (never undefined), so no page can crash with "data is undefined".
export const postsQuery = queryOptions({
  queryKey: ["posts"],
  queryFn: () => fetchFeed(),
  staleTime: 30_000,
});

/** One post from its own file (removed or unpublished → null). */
export const postQuery = (id: string) =>
  queryOptions({
    queryKey: ["post", id],
    queryFn: () => fetchPost(id),
    staleTime: 30_000,
  });

export function timeAgo(ts: number, now = Date.now()): string {
  const s = Math.max(0, Math.floor((now - ts) / 1000));
  const steps: [number, string][] = [
    [31536000, "year"],
    [2592000, "month"],
    [604800, "week"],
    [86400, "day"],
    [3600, "hour"],
    [60, "minute"],
  ];
  for (const [n, u] of steps)
    if (s >= n) {
      const v = Math.floor(s / n);
      return `${v} ${u}${v > 1 ? "s" : ""} ago`;
    }
  return "just now";
}

/** Cuts one Home page from the mixed list. Cursor "seed:offset" pins the hourly mix so later
 *  pages never repeat or skip posts when the hour changes; "a:k" continues into archive page k. */
export function cutFeedPage(
  list: PostT[],
  cursor: string | undefined,
  archivePages: number,
  now = Date.now(),
): FeedPage {
  const m = /^(\d{1,12}):(\d{1,6})$/.exec(cursor ?? "");
  const seed = m ? Number(m[1]) : hourSeed(now);
  const offset = m ? Number(m[2]) : 0;
  const mixed = mixFeed(list, seed);
  const posts = mixed.slice(offset, offset + FEED_PAGE);
  const end = offset + posts.length;
  return {
    posts,
    next: end < mixed.length ? `${seed}:${end}` : archivePages > 0 ? `a:${archivePages - 1}` : null,
    cats: offset === 0 ? [...new Set(mixed.map((p) => p.category).filter(Boolean))] : [],
  };
}

async function loadFeedPage(cursor: string | undefined): Promise<FeedPage> {
  const a = /^a:(\d{1,6})$/.exec(cursor ?? "");
  if (a) {
    const k = Number(a[1]);
    return { posts: await fetchArchivePage(k), next: k > 0 ? `a:${k - 1}` : null, cats: [] };
  }
  const [list, manifest] = await Promise.all([fetchFeed(), fetchManifest()]);
  return cutFeedPage(list, cursor, manifest?.archivePages ?? 0);
}

/** Home feed, 20 posts per page; the next page loads as the viewer scrolls. The category chips
 *  filter in the browser, so every chip shares the same downloaded files. */
export const feedQuery = (c?: string) =>
  infiniteQueryOptions({
    queryKey: ["feed", c ?? ""],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => loadFeedPage(pageParam),
    getNextPageParam: (last) => last.next ?? undefined,
    // Never swap the visible feed right after load.
    staleTime: Infinity,
  });
