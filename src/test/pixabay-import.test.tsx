import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Post } from "../lib/posts";

const mocks = vi.hoisted(() => ({
  search: vi.fn(),
  import: vi.fn(),
  save: vi.fn(),
}));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({ getToken: async () => "test-owner-token" }),
}));
vi.mock("@/lib/pixabay-import.functions", () => ({
  studioPixabaySearch: mocks.search,
  studioImportPixabay: mocks.import,
}));
vi.mock("@/lib/posts.functions", () => ({ studioPostSave: mocks.save }));
vi.mock("sonner", () => ({ toast: { info: vi.fn() } }));
import { PixabayImport } from "../components/PixabayImport";

describe("Pixabay selected-item save flow", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.save.mockResolvedValue({ status: "PUBLISHED" });
  });
  async function choose(kind: "photo" | "video") {
    const post = Post.parse({
      id: `pix-${kind}-42`,
      source: `pixabay-${kind}:42`,
      imageUrl: kind === "photo" ? "https://media.example.com/media/images/pix-photo-42.jpg" : "",
      videoUrl:
        kind === "video" ? "https://media.example.com/media/originals/pix-video-42.mp4" : "",
      published: kind === "photo",
      createdAt: 123,
      ratio: 0.5625,
    });
    mocks.search.mockResolvedValue({
      items: [
        {
          id: 42,
          kind,
          title: "Nature",
          pageUrl: "https://pixabay.com/photos/id-42/",
          preview: "https://cdn.pixabay.com/example.jpg",
          media: "https://cdn.pixabay.com/example.mp4",
          width: 1080,
          height: 1920,
          user: "Contributor",
        },
      ],
      total: 1,
      hasMore: false,
    });
    mocks.import.mockResolvedValue({ post, key: `media/originals/pix-${kind}-42.mp4` });
    render(<PixabayImport onChange={vi.fn()} />);
    fireEvent.change(screen.getByLabelText("Pixabay media type"), { target: { value: kind } });
    fireEvent.change(screen.getByLabelText("Search Pixabay"), { target: { value: "nature" } });
    fireEvent.click(screen.getByRole("button", { name: "Search Pixabay media" }));
    fireEvent.click(await screen.findByLabelText("Select Nature"));
    fireEvent.click(screen.getByRole("button", { name: "Import 1" }));
    await waitFor(() =>
      expect(mocks.save).toHaveBeenCalledWith({ data: { token: "test-owner-token", post } }),
    );
    return post;
  }
  it("saves only the selected photo through studioPostSave without queueing a video", async () => {
    await choose("photo");
    expect(mocks.import).toHaveBeenCalledWith({
      data: { token: "test-owner-token", kind: "photo", id: 42 },
    });
    expect(mocks.import).toHaveBeenCalledTimes(1);
  });
  it("saves a video as a non-public draft without automatic processing", async () => {
    const post = await choose("video");
    expect(post.published).toBe(false);
    expect(mocks.save).toHaveBeenCalledTimes(1);
    expect(mocks.import).toHaveBeenCalledTimes(1);
  });
});
