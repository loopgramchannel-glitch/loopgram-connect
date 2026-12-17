import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  owner: vi.fn(),
  audit: vi.fn(),
  redis: vi.fn(),
  sendJob: vi.fn(),
  d1: vi.fn(),
  redisPipeline: vi.fn(),
}));
vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => ({
    inputValidator: () => ({ handler: (fn: (a: unknown) => unknown) => fn }),
  }),
}));
vi.mock("../lib/auth.server", () => ({
  requireOwner: mocks.owner,
  audit: mocks.audit,
  AuthError: class extends Error {
    status = 403;
  },
}));
vi.mock("../lib/backend.server", () => ({
  redis: mocks.redis,
  d1: mocks.d1,
  redisPipeline: mocks.redisPipeline,
}));
import { studioUploadDone } from "../lib/upload.functions";
import { processBatch } from "../lib/queue.server";

describe("converter removal", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.owner.mockResolvedValue({ uid: "owner" });
    mocks.redis.mockResolvedValue(null);
    mocks.audit.mockResolvedValue(undefined);
  });
  it("completes an original video upload without writing a conversion job", async () => {
    const key = "media/originals/a-1.mp4";
    await expect(studioUploadDone({ data: { token: "owner-token", key } })).resolves.toEqual({
      ok: true,
    });
    expect(mocks.owner).toHaveBeenCalledWith("owner-token");
    expect(mocks.audit).toHaveBeenCalledWith({ uid: "owner" }, "media.upload.done", key, "ok");
    expect(mocks.d1).not.toHaveBeenCalled();
    expect(mocks.redis).toHaveBeenCalledWith(["DEL", "stream:v1:media/originals/a-1"]);
  });
  it("clears obsolete conversion jobs without passing them to search processing", async () => {
    mocks.d1
      .mockResolvedValueOnce({
        results: [
          {
            id: "old-job",
            kind: "transcode",
            payload: JSON.stringify({ v: 1, kind: "transcode", key: "media/originals/a.mp4" }),
            attempts: 1,
          },
        ],
      })
      .mockResolvedValue({ results: [] });
    const handler = vi.fn();
    const result = await processBatch(handler);
    expect(handler).not.toHaveBeenCalled();
    expect(result.dead).toBe(1);
    expect(mocks.d1).toHaveBeenCalledWith("DELETE FROM jobs WHERE id = ?1", ["old-job"]);
  });
});
