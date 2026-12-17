import { describe, expect, it, vi } from "vitest";
import { attachSource } from "./hls-attach";

describe("original video playback without conversion", () => {
  it("plays the original MP4 directly without probing a generated playlist", () => {
    const video = document.createElement("video");
    const canPlay = vi.spyOn(video, "canPlayType");
    const url = "https://media.example.com/media/originals/a-1.mp4";
    const detach = attachSource(video, url);
    expect(video.src).toBe(url);
    expect(canPlay).not.toHaveBeenCalled();
    detach();
    expect(video.src).toBe(url);
  });
});
