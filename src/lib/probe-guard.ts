// Scanner/bot probe paths (leaked-secret and CMS hunts). Rejected before SSR so they cost ~0 CPU. Pure; tested.
const DOT_SEGMENT = /(^|\/)\.(?!well-known(\/|$))[^/]/i; // /.env, /.git/HEAD, /src/.env, but not /.well-known
const BAD_EXT = /\.(php\d?|phtml|asp|aspx|jsp|cgi|env|ya?ml|sql|bak|old|swp|ini|conf|log|db|sqlite|pem|key)(\.[a-z0-9]+)?$/i;
const BAD_SEGMENT =
  /(^|\/)(wp-admin|wp-includes|wp-content|wp-login|wordpress|wp\d?|phpmyadmin|vendor|backup|telescope|cgi-bin|id_rsa[^/]*|docker-compose[^/]*|package-updates|server-info|composer\.(json|lock)|pnpm-lock\.yaml|go\.sum|key\.json|credentials)(\/|$)/i;

export function isProbePath(pathname: string): boolean {
  let p = pathname;
  try {
    p = decodeURIComponent(pathname);
  } catch {
    return true;
  }
  if (p.startsWith("/__/")) return false; // Firebase auth proxy
  return DOT_SEGMENT.test(p) || BAD_EXT.test(p) || BAD_SEGMENT.test(p);
}

export function probeResponse(): Response {
  return new Response("Not found", {
    status: 404,
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "public, max-age=86400",
      "x-robots-tag": "noindex",
    },
  });
}
