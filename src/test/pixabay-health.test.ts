import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ owner: vi.fn(), d1: vi.fn(), kvGet: vi.fn(), query: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => ({
    inputValidator: () => ({ handler: (fn: (a: unknown) => unknown) => fn }),
    handler: (fn: (a: unknown) => unknown) => fn,
  }),
}));
vi.mock("../lib/auth.server", () => ({
  requireOwner: mocks.owner,
  AuthError: class extends Error {
    status = 403;
  },
}));
vi.mock("../lib/backend.server", () => ({ d1: mocks.d1, kvGet: mocks.kvGet }));
vi.mock("../lib/pixabay.server", () => ({ pixabayQuery: mocks.query }));
import { SERVICE_KEYS, studioHealth } from "../lib/studio.functions";

describe("Studio Pixabay health", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.owner.mockResolvedValue({ uid: "owner" });
    mocks.kvGet.mockResolvedValue(null);
    mocks.d1.mockResolvedValue({ results: [{ n: 0 }] });
  });
  it("requires the owner before checking any service", async () => {
    mocks.owner.mockRejectedValue(new Error("Forbidden"));
    await expect(studioHealth({ data: { token: "invalid" } })).rejects.toThrow();
    expect(mocks.owner).toHaveBeenCalledWith("invalid");
    expect(mocks.query).not.toHaveBeenCalled();
    expect(mocks.d1).not.toHaveBeenCalled();
  });
  it("lists the Pixabay key and reports a missing key honestly", async () => {
    const old = process.env["PIXABAY_API_KEY"];
    delete process.env["PIXABAY_API_KEY"];
    try {
      expect(SERVICE_KEYS["Pixabay API"]?.required).toEqual(["PIXABAY_API_KEY"]);
      const result = await studioHealth({ data: { token: "owner-token" } });
      const pix = result.checks.find((c) => c.name === "Pixabay API");
      expect(pix?.status).toBe("not_configured");
      expect(pix?.keys).toEqual([{ name: "PIXABAY_API_KEY", set: false, required: true }]);
    } finally {
      if (old === undefined) delete process.env["PIXABAY_API_KEY"];
      else process.env["PIXABAY_API_KEY"] = old;
    }
  });
  const R2_KEYS = [
    "R2_ENDPOINT",
    "R2_BUCKET_NAME",
    "R2_ACCESS_KEY_ID",
    "R2_SECRET_ACCESS_KEY",
  ] as const;
  const withR2 = (fn: () => Promise<void>) => async () => {
    const old = R2_KEYS.map((n) => [n, process.env[n]] as const);
    process.env["R2_ENDPOINT"] = "https://example.r2.cloudflarestorage.com";
    process.env["R2_BUCKET_NAME"] = "loopgram-media";
    process.env["R2_ACCESS_KEY_ID"] = "ak";
    process.env["R2_SECRET_ACCESS_KEY"] = "sk";
    try {
      await fn();
    } finally {
      for (const [n, v] of old) {
        if (v === undefined) delete process.env[n];
        else process.env[n] = v;
      }
    }
  };
  it(
    "reports sound verification OK when all four R2 keys are present",
    withR2(async () => {
      const result = await studioHealth({ data: { token: "owner-token" } });
      const sound = result.checks.find((c) => c.name === "Pixabay sound verification");
      expect(sound?.status).toBe("ok");
      expect(sound?.note).toContain("R2 storage credentials active");
    }),
  );
  it(
    "reports sound verification as not configured when an R2 key is missing",
    withR2(async () => {
      delete process.env["R2_SECRET_ACCESS_KEY"];
      const result = await studioHealth({ data: { token: "owner-token" } });
      expect(result.checks.find((c) => c.name === "Pixabay sound verification")?.status).toBe(
        "not_configured",
      );
    }),
  );
});
