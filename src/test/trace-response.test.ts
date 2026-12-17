import { describe, expect, it } from "vitest";
import { traceResponse } from "@/lib/trace-response";

describe("Cloudflare trace fallback", () => {
  it("returns a successful local trace with unknown country, preserving consent protection", async () => {
    const response = traceResponse(new Request("http://localhost:8080/cdn-cgi/trace"));
    expect(response?.status).toBe(200);
    expect(await response?.text()).toBe("h=localhost\nloc=XX\n");
    expect(response?.headers.get("cache-control")).toBe("no-store");
  });
  it("uses real Cloudflare country metadata when present", async () => {
    const request = new Request("https://loopgramchannel.com/cdn-cgi/trace");
    Object.assign(request, { cf: { country: "DE" } });
    expect(await traceResponse(request)?.text()).toBe("h=loopgramchannel.com\nloc=DE\n");
  });
  it("returns no body for HEAD and rejects other methods", async () => {
    const url = "http://localhost:8080/cdn-cgi/trace";
    expect(await traceResponse(new Request(url, { method: "HEAD" }))?.text()).toBe("");
    expect(traceResponse(new Request(url, { method: "POST" }))?.status).toBe(405);
  });
  it("leaves ordinary website requests alone", () => {
    expect(traceResponse(new Request("http://localhost:8080/"))).toBeNull();
  });
});