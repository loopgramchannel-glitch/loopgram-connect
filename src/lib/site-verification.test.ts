// @vitest-environment node
import { describe, expect, it } from "vitest";
import { siteVerificationResponse } from "./site-verification";

describe("ExoClick verification", () => {
  it.each([
    "/5cfd5980b645461a7ed1dcb78164ddf6.html",
    "/5cfd5980b645461a7ed1dcb78164ddf6",
  ])("serves the exact token without redirect at %s", async (path) => {
    const response = siteVerificationResponse(new Request(`https://loopgramchannel.com${path}`));
    expect(response?.status).toBe(200);
    expect(response?.headers.has("location")).toBe(false);
    expect(await response?.text()).toBe("5cfd5980b645461a7ed1dcb78164ddf6");
  });

  it("handles a HEAD check without a body", async () => {
    const response = siteVerificationResponse(new Request(
      "https://loopgramchannel.com/5cfd5980b645461a7ed1dcb78164ddf6.html",
      { method: "HEAD" },
    ));
    expect(response?.status).toBe(200);
    expect(await response?.text()).toBe("");
  });

  it("leaves unrelated URLs alone", () => {
    expect(siteVerificationResponse(new Request("https://loopgramchannel.com/"))).toBeNull();
    expect(siteVerificationResponse(new Request("https://loopgramchannel.com/other.html"))).toBeNull();
  });

  it("rejects writes to the verification endpoint", () => {
    const response = siteVerificationResponse(new Request(
      "https://loopgramchannel.com/5cfd5980b645461a7ed1dcb78164ddf6.html",
      { method: "POST" },
    ));
    expect(response?.status).toBe(405);
    expect(response?.headers.get("allow")).toBe("GET, HEAD");
  });
});