import { describe, expect, it } from "vitest";
import { adPositions, AD_KINDS, adDocument, resolveSlotNetwork, vastUrl, validPlacement } from "@/lib/ads";
import { SiteSettings } from "@/lib/studio.functions";
describe("ExoClick placements", () => {
  it("sets the supplied Shorts VAST zone", () => {
    expect(SiteSettings.parse({}).adShortsKey).toBe("https://s.magsrv.com/v1/vast.php?idz=6130172");
    expect(vastUrl("6130172")).toBe("https://s.magsrv.com/v1/vast.php?idz=6130172");
  });
  it("sets Watch zone 6130184", () => expect(SiteSettings.parse({}).adWatchKey).toBe("6130184"));
  it("sets Feed zone 6130188", () => expect(SiteSettings.parse({}).adFeedKey).toBe("6130188"));
  it("preserves the saved master-off switch when upgrading old placement keys", () => {
    const s = SiteSettings.parse({ adsOn: false, adShortsOn: false, banner: "Keep me", adFeedKey: "a".repeat(32), adShortsKey: "b".repeat(32), adWatchKey: "c".repeat(32) });
    expect(s.adsOn).toBe(false);
    expect(s.adShortsOn).toBe(false);
    expect(s.banner).toBe("Keep me");
    expect([s.adFeedKey, s.adWatchKey]).toEqual(["6130188", "6130184"]);
    expect(AD_KINDS.map((k) => resolveSlotNetwork(k, s))).toEqual(["none", "none", "none"]);
  });
  it.each(AD_KINDS)("disables %s independently", (kind) => {
    const field = kind === "feed" ? "adFeedOn" : kind === "shorts" ? "adShortsOn" : "adWatchOn";
    const s = SiteSettings.parse({ [field]: false });
    expect(resolveSlotNetwork(kind, s)).toBe("none");
    for (const other of AD_KINDS.filter((k) => k !== kind)) expect(resolveSlotNetwork(other, s)).toBe("exoclick");
  });
  it("keeps configured frequency without a final trailing ad", () => expect(adPositions(20, 8)).toEqual([7, 15]));
  it("rejects script injection and untrusted VAST hosts", () => {
    expect(adDocument("watch", '<script>alert(1)</script>')).toBe("");
    expect(validPlacement("shorts", "https://evil.example/v1/vast.php?idz=6130172")).toBe(false);
    expect(SiteSettings.safeParse({ adWatchKey: "bad" }).success).toBe(false);
  });
});
