import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  ready: true,
  user: null as { email: string } | null,
  role: null as string | null,
}));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ ...state, settings: null }) }));
vi.mock("@tanstack/react-router", () => ({
  Link: ({ to, children, ...props }: React.PropsWithChildren<{ to: string }>) => <a href={to} {...props}>{children}</a>,
}));
vi.mock("@/components/CookieBanner", () => ({ openCookieSettings: vi.fn() }));
import { MoreMenu } from "@/components/MoreMenu";

afterEach(cleanup);
beforeEach(() => { state.ready = true; state.user = null; state.role = null; });
const open = () => { render(<MoreMenu />); fireEvent.click(screen.getByRole("button", { name: "Account settings and more" })); };

it("does not expose Creator Studio to a guest", () => {
  open();
  expect(screen.queryByRole("menuitem", { name: "Creator Studio" })).toBeNull();
});
it("does not expose Creator Studio to an ordinary signed-in member", () => {
  state.user = { email: "member@example.com" }; state.role = "user";
  open();
  expect(screen.queryByRole("menuitem", { name: "Creator Studio" })).toBeNull();
});
it("exposes Creator Studio to the verified owner", () => {
  state.user = { email: "owner@example.com" }; state.role = "owner";
  open();
  expect(screen.getByRole("menuitem", { name: "Creator Studio" }).getAttribute("href")).toBe("/studio");
});