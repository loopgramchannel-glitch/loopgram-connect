/** Cloudflare normally serves this itself; local/preview servers need a safe fallback. */
export function traceResponse(request: Request): Response | null {
  const url = new URL(request.url);
  if (url.pathname !== "/cdn-cgi/trace") return null;
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response(null, { status: 405, headers: { allow: "GET, HEAD" } });
  }
  const country = (request as Request & { cf?: { country?: unknown } }).cf?.country;
  // Unknown location keeps the existing consent logic conservative; never invent a US visitor.
  const loc = typeof country === "string" && /^[A-Z]{2}$/.test(country) ? country : "XX";
  return new Response(request.method === "HEAD" ? null : `h=${url.hostname}\nloc=${loc}\n`, {
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}