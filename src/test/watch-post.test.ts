import { afterEach, describe, expect, it, vi } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import { getPosts, getPublicPost } from "@/lib/posts.functions";
import { appendWatchShorts, loadWatchPost } from "@/lib/watch-post";
import type { PostT } from "@/lib/posts";

vi.mock("@/lib/posts.functions", () => ({
  getPosts: vi.fn(),
  getPublicPost: vi.fn(),
  getPostsPage: vi.fn(),
}));
afterEach(() => vi.clearAllMocks());

describe("watch loading", () => {
  it("loads only the selected post, never the full feed", async () => {
    vi.mocked(getPublicPost).mockResolvedValue(null);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    await expect(loadWatchPost(client, "selected-post")).resolves.toBeNull();
    expect(getPublicPost).toHaveBeenCalledWith({ data: { id: "selected-post" } });
    expect(getPosts).not.toHaveBeenCalled();
    client.clear();
  });
  it("appends deferred Shorts without moving or duplicating the playing post", () => {
    const post = (id: string) => ({ id }) as PostT;
    const current = [post("playing")];
    const incoming = [post("next"), post("playing"), post("next"), post("last")];
    expect(appendWatchShorts(current, incoming).map((p) => p.id)).toEqual([
      "playing",
      "next",
      "last",
    ]);
    expect(appendWatchShorts(current, current)).toBe(current);
  });
});
