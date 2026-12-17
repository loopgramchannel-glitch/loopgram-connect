// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { mayServeOnError, shareableRequest, shielded } from "./edge-shield";

const now = 1_000_000;
const policy = "public, s-maxage=10, stale-while-revalidate=20, stale-if-error=60";
const req = new Request("https://loopgramchannel.com/");
const page = () => new Response("fresh page", { headers: { "cache-control": policy } });
function cacheWith(age: number | null = null) {
  const match = vi.fn(async (_key: RequestInfo | URL) =>
    age === null
      ? undefined
      : new Response("cached page", {
          headers: {
            "x-edge-stored-at": String(now - age * 1000),
            "x-edge-policy": policy,
            "cache-control": "public, max-age=70",
          },
        }),
  );
  const put = vi.fn(async (_key: RequestInfo | URL, response: Response) => {
    await response.text();
  });
  return { match, put };
}
afterEach(() => vi.restoreAllMocks());
describe("edge shield isolation", () => {
  it.each([
    new Request(req, { headers: { cookie: "session=example" } }),
    new Request(req, { headers: { authorization: "Bearer example" } }),
    new Request(req, { method: "POST" }),
    new Request("https://loopgramchannel.com/studio"),
    new Request("https://loopgramchannel.com/login"),
    new Request("https://loopgramchannel.com/api/public/jobs"),
    new Request("https://loopgramchannel.com/__/auth/handler"),
  ])("never shares authenticated or private requests: %s", async (request) => {
    const cache = cacheWith(0);
    const origin = vi.fn(async () => page());
    expect(shareableRequest(request)).toBe(false);
    expect(await (await shielded(request, undefined, origin, "build", cache)).text()).toBe(
      "fresh page",
    );
    expect(cache.match).not.toHaveBeenCalled();
    expect(cache.put).not.toHaveBeenCalled();
  });
  it.each([
    { "cache-control": "private, s-maxage=10" },
    { "cache-control": policy, "set-cookie": "session=example" },
    { "cache-control": policy, vary: "Cookie" },
    { "cache-control": policy, vary: "*" },
  ])("does not store private or varying responses: %s", async (headers) => {
    const cache = cacheWith();
    await shielded(
      req,
      undefined,
      async () => new Response("private", { headers }),
      "build",
      cache,
    );
    expect(cache.put).not.toHaveBeenCalled();
  });
});
describe("edge shield resilience", () => {
  it("serves fresh cache without rendering", async () => {
    vi.spyOn(Date, "now").mockReturnValue(now);
    const cache = cacheWith(5);
    const origin = vi.fn(async () => page());
    const res = await shielded(req, undefined, origin, "build", cache);
    expect(await res.text()).toBe("cached page");
    expect(res.headers.get("cache-control")).toBe(policy);
    expect(res.headers.has("x-edge-policy")).toBe(false);
    expect(origin).not.toHaveBeenCalled();
  });
  it("runs only one stale refresh for concurrent visitors", async () => {
    vi.spyOn(Date, "now").mockReturnValue(now);
    const cache = cacheWith(15);
    let finish: ((response: Response) => void) | undefined;
    const origin = vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          finish = resolve;
        }),
    );
    const work: Promise<unknown>[] = [];
    const ctx = {
      waitUntil: (p: Promise<unknown>) => {
        work.push(p);
      },
    };
    const results = await Promise.all(
      Array.from({ length: 20 }, () => shielded(req, ctx, origin, "build", cache)),
    );
    expect(origin).toHaveBeenCalledTimes(1);
    expect(await results[0]?.text()).toBe("cached page");
    if (!finish) throw new Error("Missing refresh");
    finish(page());
    await Promise.all(work);
    expect(cache.put).toHaveBeenCalledTimes(1);
  });
  it("serves stale on origin 503 only within the error grace period", async () => {
    vi.spyOn(Date, "now").mockReturnValue(now);
    const res = await shielded(
      req,
      undefined,
      async () => new Response("unavailable", { status: 503 }),
      "build",
      cacheWith(40),
    );
    expect(res.headers.get("x-edge-cache")).toBe("STALE-ON-ERROR");
    expect(await res.text()).toBe("cached page");
  });
  it("does not serve stale beyond the error deadline", async () => {
    vi.spyOn(Date, "now").mockReturnValue(now);
    const res = await shielded(
      req,
      undefined,
      async () => new Response("unavailable", { status: 503 }),
      "build",
      cacheWith(70),
    );
    expect(res.status).toBe(503);
    expect(await res.text()).toBe("unavailable");
    expect(mayServeOnError(now - 70_000, { sMaxAge: 10, swr: 20, sie: 60 }, now)).toBe(false);
  });
  it("never resurrects a removed page on a successful 404", async () => {
    vi.spyOn(Date, "now").mockReturnValue(now);
    const res = await shielded(
      req,
      undefined,
      async () => new Response("not found", { status: 404 }),
      "build",
      cacheWith(40),
    );
    expect(res.status).toBe(404);
  });
  it("serves stale for a thrown origin error within its deadline", async () => {
    vi.spyOn(Date, "now").mockReturnValue(now);
    expect(
      await (
        await shielded(
          req,
          undefined,
          async () => {
            throw new Error("origin offline");
          },
          "build",
          cacheWith(40),
        )
      ).text(),
    ).toBe("cached page");
  });
  it("does not mask a thrown error beyond the deadline", async () => {
    vi.spyOn(Date, "now").mockReturnValue(now);
    await expect(
      shielded(
        req,
        undefined,
        async () => {
          throw new Error("origin offline");
        },
        "build",
        cacheWith(71),
      ),
    ).rejects.toThrow("origin offline");
  });
  it("cache read and write failures do not break a successful page", async () => {
    const cache = {
      match: vi.fn(async () => {
        throw new Error("read offline");
      }),
      put: vi.fn(async () => {
        throw new Error("write offline");
      }),
    };
    expect(await (await shielded(req, undefined, async () => page(), "build", cache)).text()).toBe(
      "fresh page",
    );
  });
  it("streams cold responses into cache without buffering them", async () => {
    const cache = cacheWith();
    const originResponse = page();
    vi.spyOn(Response.prototype, "arrayBuffer").mockRejectedValue(new Error("Must not buffer"));
    const response = await shielded(req, undefined, async () => originResponse, "build-2", cache);
    expect(await response.text()).toBe("fresh page");
    expect(cache.put).toHaveBeenCalledTimes(1);
    const key = cache.match.mock.calls[0]?.[0];
    if (!(key instanceof Request)) throw new Error("Missing request cache key");
    expect(new URL(key.url).searchParams.get("__b")).toBe("build-2");
  });
});
