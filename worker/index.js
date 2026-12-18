// Cloudflare Worker: GET /api/checklist/S123… fetches the checklist from eBird with the key
// (secret EBIRD_API_KEY). The page itself is on GitHub Pages; browsers may call this only from
// the sites in ALLOWED_ORIGINS (wrangler.toml).
import { checklistResponse } from "./ebird.js";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const m = url.pathname.match(/^\/api\/checklist\/([^/]+)$/);
    if (!m) return new Response("Not found", { status: 404 });
    if (request.method !== "GET") return new Response("Method not allowed", { status: 405 });

    const allowed = (env.ALLOWED_ORIGINS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
    const origin = request.headers.get("Origin");
    if (origin && !allowed.includes(origin)) return new Response("Forbidden", { status: 403 });

    const res = await checklistResponse(decodeURIComponent(m[1]), env.EBIRD_API_KEY);
    const headers = new Headers(res.headers);
    if (origin) headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Vary", "Origin");
    return new Response(res.body, { status: res.status, headers });
  },
};
