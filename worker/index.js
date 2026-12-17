// Cloudflare Worker: /api/checklist/S123… goes to eBird with the key (secret EBIRD_API_KEY);
// everything else is the static page in public/.
import { checklistResponse } from "./ebird.js";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const m = url.pathname.match(/^\/api\/checklist\/([^/]+)$/);
    if (m) {
      if (request.method !== "GET") return new Response("Method not allowed", { status: 405 });
      return checklistResponse(decodeURIComponent(m[1]), env.EBIRD_API_KEY);
    }
    return env.ASSETS.fetch(request);
  },
};
