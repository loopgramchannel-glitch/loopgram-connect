import { describe, expect, it, vi } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { needsAnswer } from "@/lib/consent";

const SRC = resolve(__dirname, "..");
const VISITOR_ROUTES = [
  "index",
  "shorts",
  "explore",
  "search",
  "post.$id",
  "about",
  "contact",
  "dmca",
  "privacy",
  "terms",
].map((name) => resolve(SRC, "routes", `${name}.tsx`));
/** Sign-in code is shared by every page but only starts on account pages (see useAuth). */
const GATED = resolve(SRC, "hooks/useAuth.tsx");

function fileFor(from: string, spec: string): string | null {
  const base = spec.startsWith("@/")
    ? resolve(SRC, spec.slice(2))
    : spec.startsWith(".")
      ? resolve(dirname(from), spec)
      : null;
  if (!base) return null;
  return (
    [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`].find(
      (path) => existsSync(path) && /\.tsx?$/.test(path),
    ) ?? null
  );
}

/** Every module a visitor page pulls in, with the packages each one imports. */
function reachable(): { files: string[]; packages: Map<string, string[]> } {
  const seen = new Set<string>();
  const packages = new Map<string, string[]>();
  const queue = [...VISITOR_ROUTES];
  while (queue.length > 0) {
    const file = queue.pop();
    if (!file || seen.has(file) || file === GATED) continue;
    seen.add(file);
    const code = readFileSync(file, "utf8");
    const specs = [...code.matchAll(/(?:from\s+|import\s*\(\s*|import\s+)["']([^"']+)["']/g)].map(
      (match) => match[1] ?? "",
    );
    for (const spec of specs) {
      const next = fileFor(file, spec);
      if (next) queue.push(next);
      else packages.set(file, [...(packages.get(file) ?? []), spec]);
    }
  }
  return { files: [...seen], packages };
}

describe("visitor pages stay off the server", () => {
  const graph = reachable();

  it("finds every visitor page", () => {
    for (const route of VISITOR_ROUTES) expect(existsSync(route), route).toBe(true);
  });

  it("pull in no server function or server-only module", () => {
    const bad = graph.files.filter((file) => /\.(functions|server)\.tsx?$/.test(file));
    expect(bad.map((file) => file.slice(SRC.length + 1))).toEqual([]);
  });

  it("pull in no sign-in, search-service or captcha package", () => {
    const bad = [...graph.packages.entries()].flatMap(([file, specs]) =>
      specs
        .filter((spec) => /^(firebase|algoliasearch|@marsidev)/.test(spec))
        .map((spec) => `${file.slice(SRC.length + 1)} -> ${spec}`),
    );
    expect(bad).toEqual([]);
  });

  it("only fetch from the media address", () => {
    const callers = graph.files
      .filter((file) => /\bfetch\(|sendBeacon|XMLHttpRequest/.test(readFileSync(file, "utf8")))
      .map((file) => file.slice(SRC.length + 1));
    expect(callers).toEqual(["lib/api.ts"]);
    expect(readFileSync(resolve(SRC, "lib/api.ts"), "utf8")).toContain("fetch(`${MEDIA_BASE}/");
  });

  it("ask the cookie question without any request", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    expect(await needsAnswer(["advertising"])).toBe(true);
    expect(fetchSpy).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});
