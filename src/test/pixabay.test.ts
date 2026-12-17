import { describe, expect, it } from "vitest";
import {
  PixabayCount,
  audiblePeak,
  soundEligible,
  pixabayPage,
  pixabayPostId,
} from "../lib/pixabay";

describe("Pixabay import rules", () => {
  it("allows counts from 15 through 500 inclusive", () => {
    expect(PixabayCount.parse(15)).toBe(15);
    expect(PixabayCount.parse(500)).toBe(500);
    expect(PixabayCount.parse(237)).toBe(237);
    expect(PixabayCount.safeParse(14).success).toBe(false);
    expect(PixabayCount.safeParse(501).success).toBe(false);
    expect(PixabayCount.safeParse(15.5).success).toBe(false);
  });
  it("never admits silent audio or a missing sound measurement", () => {
    expect(audiblePeak("max_volume: -inf dB")).toBe(false);
    expect(audiblePeak("max_volume: -91.0 dB")).toBe(false);
    expect(audiblePeak("no audio stream")).toBe(false);
    expect(audiblePeak("max_volume: -3.5 dB")).toBe(true);
    expect(soundEligible(false, 1080, 1920)).toBe(false);
  });
  it("only admits verified vertical videos to Shorts", () => {
    expect(soundEligible(true, 1080, 1920)).toBe(true);
    expect(soundEligible(true, 1920, 1080)).toBe(false);
    expect(soundEligible(true, 0, 0)).toBe(false);
  });
  it("keeps video and photo IDs separate and sends downloads to Pixabay", () => {
    expect(pixabayPostId("photo", 42)).toBe("pix-photo-42");
    expect(pixabayPostId("video", 42)).toBe("pix-video-42");
    expect(pixabayPage("pixabay-photo:42")).toBe("https://pixabay.com/photos/id-42/");
    expect(pixabayPage("pixabay-video:42")).toBe("https://pixabay.com/videos/id-42/");
    expect(pixabayPage("tiktok:42")).toBeNull();
  });
});
