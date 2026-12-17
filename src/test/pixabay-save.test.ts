import { beforeEach, describe, expect, it, vi } from "vitest";
import { Post } from "../lib/posts";

const mocks = vi.hoisted(() => ({
  d1: vi.fn(),
  r2Probe: vi.fn(),
  readPosts: vi.fn(),
  writeCache: vi.fn(),
  audit: vi.fn(),
  syncPost: vi.fn(),
  purge: vi.fn(),
  sound: vi.fn(),
}));
vi.mock("../lib/backend.server", () => ({ d1: mocks.d1, r2Probe: mocks.r2Probe }));
vi.mock("../lib/posts.functions", () => ({
  readPosts: mocks.readPosts,
  writeCache: mocks.writeCache,
}));
vi.mock("../lib/auth.server", () => ({ audit: mocks.audit }));
vi.mock("../lib/algolia.server", () => ({ syncPost: mocks.syncPost }));
vi.mock("../lib/cf-purge.server", () => ({ purgePostPages: mocks.purge }));
vi.mock("../lib/pixabay.server", () => ({ requirePixabaySound: mocks.sound }));
import { saveOwnerPost } from "../lib/posts-save.server";

describe("Pixabay uses the same durable post save", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    process.env["R2_PUBLIC_URL"] = "https://media.example.com";
    mocks.d1.mockResolvedValue({ meta: { changes: 1 }, results: [] });
    mocks.readPosts.mockResolvedValue([]);
    mocks.syncPost.mockResolvedValue("ok");
    mocks.r2Probe.mockResolvedValue({
      exists: true,
      head: new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]),
    });
  });
  it("saves a photo to D1, then invalidates local cache and updates search", async () => {
    const photo = Post.parse({
      id: "pix-photo-42",
      source: "pixabay-photo:42",
      imageUrl: "https://media.example.com/media/images/pix-photo-42.jpg",
      createdAt: 123,
      published: true,
    });
    const result = await saveOwnerPost(photo, { uid: "owner" });
    expect(result.status).toBe("PUBLISHED");
    expect(mocks.d1.mock.calls[0]?.[1]).toEqual([
      "pix-photo-42",
      "PUBLISHED",
      JSON.stringify(photo),
      123,
      expect.any(Number),
      "owner",
    ]);
    expect(mocks.writeCache).toHaveBeenCalledWith();
    expect(mocks.readPosts).not.toHaveBeenCalled();
    expect(mocks.syncPost).toHaveBeenCalledWith(photo, "PUBLISHED");
    expect(mocks.d1.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.writeCache.mock.invocationCallOrder[0] ?? 0,
    );
  });
  it("does not write or publish a video without a trusted sound check", async () => {
    mocks.sound.mockRejectedValue(new Error("waiting for sound verification"));
    const video = Post.parse({
      id: "pix-video-42",
      videoUrl: "https://media.example.com/media/originals/pix-video-42.mp4",
      source: "pixabay-video:42",
      createdAt: 123,
      published: true,
    });
    await expect(saveOwnerPost(video, { uid: "owner" })).rejects.toThrow(
      "waiting for sound verification",
    );
    expect(mocks.d1).not.toHaveBeenCalled();
    expect(mocks.writeCache).not.toHaveBeenCalled();
  });
  it("does not bypass sound verification with a query string or blank source", async () => {
    mocks.sound.mockRejectedValue(new Error("unverified"));
    const video = Post.parse({
      id: "pix-video-42",
      videoUrl: "https://media.example.com/media/originals/pix-video-42.mp4?v=1",
      createdAt: 123,
      published: true,
    });
    await expect(saveOwnerPost(video, { uid: "owner" })).rejects.toThrow("unverified");
    expect(mocks.d1).not.toHaveBeenCalled();
  });
  it("persists a pending video as a non-public draft", async () => {
    const bytes = new Uint8Array([0, 0, 0, 20, 102, 116, 121, 112, 105, 115, 111, 109]);
    mocks.r2Probe.mockResolvedValue({ exists: true, head: bytes });
    const video = Post.parse({
      id: "pix-video-42",
      videoUrl: "https://media.example.com/media/originals/pix-video-42.mp4",
      source: "pixabay-video:42",
      createdAt: 123,
      published: false,
    });
    expect((await saveOwnerPost(video, { uid: "owner" })).status).toBe("DRAFT");
    expect(mocks.sound).not.toHaveBeenCalled();
    expect(mocks.syncPost).toHaveBeenCalledWith(video, "DRAFT");
  });
});
