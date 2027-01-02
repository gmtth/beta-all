// Browser-only administrative mutations. OAuth endpoints use their own protocol checks.
const siteOrigins = new Set([
  "https://beta-mcp.thngrns.chatgpt.site",
  "https://beta-mcp-homolog.thngrns.chatgpt.site",
]);

export function rejectCrossOriginAdminMutation(request: Request): Response | null {
  const target = new URL(request.url);
  const local = (process.env.NODE_ENV === "development" || process.env.NODE_ENV === "test") &&
    (target.hostname === "localhost" || target.hostname === "127.0.0.1") &&
    target.protocol === "http:";
  const origin = request.headers.get("origin");
  if ((!siteOrigins.has(target.origin) && !local) || origin !== target.origin) {
    return Response.json({ error: "forbidden_origin" }, {
      status: 403, headers: { "cache-control": "no-store, private" },
    });
  }
  return null;
}
