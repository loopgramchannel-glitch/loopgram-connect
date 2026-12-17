import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { canTrack, onConsentChange, readChoice, saveChoices } from "./consent";

describe("Independent advertising consent without Google ads", () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it("saves an advertising refusal without calling Google tags", async () => {
    const googleTag = vi.fn();
    vi.stubGlobal("gtag", googleTag);
    saveChoices({ advertising: "denied" });
    expect(readChoice("advertising")).toBe("denied");
    expect(await canTrack("advertising")).toBe(false);
    expect(googleTag).not.toHaveBeenCalled();
  });

  it("preserves independent choices and notifies ad listeners", async () => {
    const changed = vi.fn();
    const unsubscribe = onConsentChange(changed);
    try {
      saveChoices({ advertising: "granted", analytics: "denied" });
      expect(await canTrack("advertising")).toBe(true);
      expect(await canTrack("analytics")).toBe(false);
      expect(changed).toHaveBeenCalledTimes(1);
    } finally {
      unsubscribe();
    }
  });
});