import { afterEach, describe, expect, it, vi } from "vitest";
import { attachSource } from "@/lib/hls-attach";

afterEach(() => vi.unstubAllGlobals());
describe("direct video playback", () => {
  it("attaches MP4 directly without probing a guessed playlist or reading old HLS cache", () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    vi.stubGlobal("sessionStorage", {
      getItem: () => {
        throw new Error("must not read HLS cache");
      },
    });
    const video = document.createElement("video");
    const url = "https://media.example/media/originals/lite-video.mp4?token=test";
    const cleanup = attachSource(video, url);
    expect(video.src).toBe(url);
    expect(fetch).not.toHaveBeenCalled();
    cleanup();
  });
  it("keeps native playback for an explicitly supplied HLS URL with query parameters", () => {
    const video = document.createElement("video");
    vi.spyOn(video, "canPlayType").mockReturnValue("probably");
    const url = "https://media.example/video/index.m3u8?token=test";
    const cleanup = attachSource(video, url);
    expect(video.src).toBe(url);
    cleanup();
  });
});
