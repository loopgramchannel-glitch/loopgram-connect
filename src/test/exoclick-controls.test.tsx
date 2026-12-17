import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SiteSettings } from "@/lib/studio.functions";
const mocks = vi.hoisted(() => ({
  overview: vi.fn(),
  save: vi.fn(),
  consent: vi.fn(),
  auth: { ready: true, role: null as string | null, settings: {} as unknown },
}));
vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({ ...mocks.auth, getToken: async () => "test-owner-token" }),
}));
vi.mock("@/lib/consent", () => ({ canTrack: mocks.consent, onConsentChange: () => () => {} }));
vi.mock("@/lib/studio.functions", async (original) => ({
  ...(await original<typeof import("@/lib/studio.functions")>()),
  studioOverview: mocks.overview,
  studioSaveSettings: mocks.save,
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@dailymotion/vast-client", () => ({
  VASTClient: class { get() { return new Promise(() => {}); } },
  VASTTracker: class {},
}));
import { MonetizationPanel } from "@/components/StudioMonetization";
import { AdSlot } from "@/components/AdSlot";
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});
beforeEach(() => {
  vi.clearAllMocks();
  mocks.auth.role = null;
  mocks.auth.settings = SiteSettings.parse({});
  mocks.consent.mockResolvedValue(true);
  mocks.overview.mockResolvedValue({ settings: SiteSettings.parse({ topIds: ["aaa"] }) });
  mocks.save.mockResolvedValue({ ok: true });
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
});
describe("Studio ExoClick controls", () => {
  it("saves master, independent placement, frequency and key changes without losing unrelated settings", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <MonetizationPanel />
      </QueryClientProvider>,
    );
    fireEvent.click(await screen.findByRole("checkbox", { name: "Shorts video ads" }));
    fireEvent.change(screen.getByLabelText("Home & Explore ads key"), {
      target: { value: "6130190" },
    });
    fireEvent.change(screen.getByLabelText("feed ad frequency"), { target: { value: "12" } });
    fireEvent.change(screen.getByLabelText("shorts ad frequency"), { target: { value: "6" } });
    fireEvent.click(screen.getByRole("checkbox", { name: "Enable all ads" }));
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() =>
      expect(mocks.save).toHaveBeenCalledWith({
        data: {
          token: "test-owner-token",
          settings: SiteSettings.parse({
            topIds: ["aaa"],
            adsOn: false,
            adShortsOn: false,
            adFeedEvery: 12,
            adShortsEvery: 6,
            adFeedKey: "6130190",
          }),
        },
      }),
    );
    client.clear();
  });
});
describe("visitor ad safety", () => {
  it("skips an unavailable Shorts ad after 8 seconds", async () => {
    vi.useFakeTimers();
    const skip = vi.fn();
    render(<AdSlot kind="shorts" onUnavailable={skip} />);
    await act(async () => {
      await Promise.resolve();
    });
    await act(async () => {
      vi.advanceTimersByTime(8000);
    });
    expect(skip).toHaveBeenCalledTimes(1);
  });
  it.each(["feed", "shorts", "watch"] as const)("leaves no %s ad elements when the master switch is off", async (kind) => {
    mocks.auth.settings = SiteSettings.parse({ adsOn: false });
    const { container } = render(<AdSlot kind={kind} />);
    await waitFor(() => expect(mocks.consent).toHaveBeenCalled());
    expect(container.childElementCount).toBe(0);
  });
  it("never loads an ad for the owner", async () => {
    mocks.auth.role = "owner";
    const { container } = render(<AdSlot kind="watch" />);
    await waitFor(() => expect(mocks.consent).toHaveBeenCalled());
    expect(container.childElementCount).toBe(0);
  });
  it("removes every element when a shown display ad is switched off", async () => {
    const { container, rerender } = render(<AdSlot kind="watch" />);
    await screen.findByTitle("ExoClick watch advertisement");
    mocks.auth.settings = SiteSettings.parse({ adsOn: false });
    rerender(<AdSlot kind="watch" />);
    expect(container.childElementCount).toBe(0);
  });
  it("unmounts an unfilled display ad after eight seconds", async () => {
    vi.useFakeTimers();
    const { container } = render(<AdSlot kind="feed" />);
    await act(async () => { await Promise.resolve(); });
    await act(async () => { vi.advanceTimersByTime(8000); });
    expect(container.childElementCount).toBe(0);
  });
  it("does not load ads after advertising consent is denied", async () => {
    mocks.consent.mockResolvedValue(false);
    const { container } = render(<AdSlot kind="shorts" />);
    await waitFor(() => expect(mocks.consent).toHaveBeenCalled());
    expect(container.childElementCount).toBe(0);
  });
  it("loads the exact supplied banner after consent", async () => {
    render(<AdSlot kind="watch" />);
    const frame = await screen.findByTitle("ExoClick watch advertisement");
    expect(frame.getAttribute("srcdoc")).toContain(
      'data-zoneid="6130184"',
    );
    expect(frame.getAttribute("sandbox")).toBe("allow-scripts allow-popups");
  });
});
