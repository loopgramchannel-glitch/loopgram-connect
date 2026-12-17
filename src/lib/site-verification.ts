export const EXOCLICK_VERIFICATION_TOKEN = "5cfd5980b645461a7ed1dcb78164ddf6";

// Keep verification independent of SSR, maintenance, and catalog availability.
export function siteVerificationResponse(request: Request): Response | null {
  const pathname = new URL(request.url).pathname;
  if (
    pathname !== `/${EXOCLICK_VERIFICATION_TOKEN}.html` &&
    pathname !== `/${EXOCLICK_VERIFICATION_TOKEN}`
  ) return null;

  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response(null, { status: 405, headers: { Allow: "GET, HEAD" } });
  }

  return new Response(request.method === "HEAD" ? null : EXOCLICK_VERIFICATION_TOKEN, {
    status: 200,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "public, max-age=3600",
    },
  });
}