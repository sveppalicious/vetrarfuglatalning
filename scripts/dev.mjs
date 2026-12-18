// Local server: the page from public/, and /api/checklist/:id with EBIRD_API_KEY from the
// environment or from .dev.vars (EBIRD_API_KEY=…), the same file wrangler uses.
import { createServer } from "node:http";
import { readFileSync, existsSync, statSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { checklistResponse } from "../worker/ebird.js";

process.chdir(fileURLToPath(new URL("..", import.meta.url)));

if (!process.env.EBIRD_API_KEY && existsSync(".dev.vars")) {
  const m = readFileSync(".dev.vars", "utf8").match(/^EBIRD_API_KEY=(.+)$/m);
  if (m) process.env.EBIRD_API_KEY = m[1].trim().replace(/^"|"$/g, "");
}
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", ".txt": "text/plain" };
const port = Number(process.env.PORT ?? 8787);

createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  const m = url.pathname.match(/^\/api\/checklist\/([^/]+)$/);
  if (m) {
    const r = await checklistResponse(decodeURIComponent(m[1]), process.env.EBIRD_API_KEY);
    res.writeHead(r.status, Object.fromEntries(r.headers));
    res.end(await r.text());
    return;
  }
  const rel = normalize(url.pathname === "/" ? "/index.html" : url.pathname).replace(/^(\.\.[/\\])+/, "");
  const file = join("public", rel);
  if (!file.startsWith("public") || !existsSync(file) || !statSync(file).isFile()) { res.writeHead(404); res.end("Not found"); return; }
  res.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream" });
  // Locally, checklists come from this server (the deployed worker only answers the published site).
  if (file.endsWith(".html")) res.end(readFileSync(file, "utf8").replace(/(<meta name="checklist-api" content=")[^"]*/, "$1"));
  else res.end(readFileSync(file));
}).listen(port, "127.0.0.1", () => console.log(`http://127.0.0.1:${port}`));
