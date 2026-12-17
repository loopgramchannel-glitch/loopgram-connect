import { describe, expect, it } from "vitest";
import { isProbePath } from "./probe-guard";

describe("isProbePath", () => {
  it.each([
    "/.env", "/.env.local", "/src/.env", "/old/.git/HEAD", "/.svn/wc.db", "/mail.php",
    "/hosting/phpinfo.php", "/wp-login.php", "/wp-includes/css/buttons.css", "/vendor",
    "/backup/.aws/credentials", "/docker-compose.yaml", "/pnpm-lock.yaml", "/go.sum",
    "/key.json", "/id_rsa.bak", "/package-updates/save.cgi", "/telescope/requests",
    "/config/packages/prod/parameters.yaml", "/%2eenv",
  ])("blocks %s", (p) => expect(isProbePath(p)).toBe(true));

  it.each([
    "/", "/shorts", "/explore", "/search", "/post/tt-7682016970425830677", "/post/yt-6733554a32703534776730",
    "/privacy", "/terms", "/contact", "/studio", "/login", "/api/public/stats",
    "/assets/index-abc123.js", "/assets/useNavigate-CmQAczud.js.map", "/ads.txt", "/robots.txt",
    "/sitemap.xml", "/.well-known/security.txt", "/__/auth/handler", "/_serverFn/abc",
  ])("allows %s", (p) => expect(isProbePath(p)).toBe(false));
});
