import { describe, expect, it } from "vitest";
import { selectVastMedia } from "./vast-media";

describe("VAST media selection", () => {
  it("selects playable video and respects the creative's five-second skip delay", () => {
    const selected = selectVastMedia({ ads: [{ creatives: [{ type: "linear", skipDelay: 5,
      mediaFiles: [{ mimeType: "video/mp4", fileURL: "https://ads.example/video.mp4" }] }] }] });
    expect(selected?.url).toBe("https://ads.example/video.mp4");
    expect(selected?.skipDelay).toBe(5);
  });
  it("does not invent a skip delay when the advertiser specifies no skipping", () => {
    expect(selectVastMedia({ ads: [{ creatives: [{ type: "linear", skipDelay: null,
      mediaFiles: [{ mimeType: "video/mp4", fileURL: "https://ads.example/video.mp4" }] }] }] })?.skipDelay).toBeNull();
  });
  it("rejects unsafe URLs and executable creatives", () => {
    expect(selectVastMedia({ ads: [{ creatives: [{ type: "linear", mediaFiles: [
      { mimeType: "video/mp4", fileURL: "javascript:alert(1)" },
      { mimeType: "video/mp4", apiFramework: "VPAID", fileURL: "https://ads.example/video.mp4" },
    ] }] }] })).toBeNull();
  });
  it("returns no creative for unfilled or malformed VAST", () => {
    expect(selectVastMedia({ ads: [] })).toBeNull();
    expect(selectVastMedia(null)).toBeNull();
  });
});