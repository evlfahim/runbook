import http from "node:http";
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join, extname, basename } from "node:path";
import { fileURLToPath } from "node:url";
import {
  scanGitLog, parseIssues, parseLog, generateChecklist,
  buildSession, exportMarkdown, exportJSON, exportHTML,
} from "runbook-core";

const __dirname = fileURLToPath(new URL(".", import.meta.url));
const DIST = join(__dirname, "dist");
const PORT = Number(process.env.PORT || 8787);

const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".ico": "image/x-icon" };

function send(res, status, body, type = "application/json") {
  const buf = typeof body === "string" ? body : JSON.stringify(body);
  res.writeHead(status, { "content-type": type, "access-control-allow-origin": "*" });
  res.end(buf);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = "";
    req.on("data", (c) => { data += c; if (data.length > 20 * 1024 * 1024) reject(new Error("too large")); });
    req.on("end", () => resolve(data));
    req.on("error", reject);
  });
}

function scanPath(dir, since) {
  const events = [];
  const skipped = [];
  // git
  if (existsSync(join(dir, ".git"))) {
    try {
      const commits = scanGitLog(dir, since ? { since } : {});
      events.push(...commits);
    } catch (e) { skipped.push(`git: ${e.message}`); }
  }
  // issues + logs
  let entries = [];
  try { entries = readdirSync(dir); } catch (e) { return { events, skipped: [`read dir: ${e.message}`], error: e.message }; }
  for (const name of entries) {
    const p = join(dir, name);
    let st; try { st = statSync(p); } catch { continue; }
    if (!st.isFile()) continue;
    const ext = extname(name).toLowerCase();
    if (/^issues?\.(json|csv)$/i.test(name) || (ext === ".csv") || (ext === ".json" && /issue/i.test(name))) {
      try {
        const raw = readFileSync(p, "utf8");
        const fmt = ext === ".csv" ? "csv" : "json";
        const issues = parseIssues(raw, fmt);
        events.push(...issues);
      } catch (e) { skipped.push(`${name}: ${e.message}`); }
    } else if (ext === ".log" || ext === ".txt") {
      try {
        const raw = readFileSync(p, "utf8");
        events.push(...parseLog(raw, basename(name)));
      } catch (e) { skipped.push(`${name}: ${e.message}`); }
    }
  }
  return { events, skipped };
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://localhost");
    if (req.method === "GET" && url.pathname === "/api/scan") {
      const dir = url.searchParams.get("path");
      const since = url.searchParams.get("since") || undefined;
      if (!dir) return send(res, 400, { error: "missing path" });
      if (!existsSync(dir)) return send(res, 400, { error: `path not found: ${dir}` });
      let st; try { st = statSync(dir); } catch { return send(res, 400, { error: `path not found: ${dir}` }); }
      if (!st.isDirectory()) return send(res, 400, { error: `path not a directory: ${dir}` });
      const { events, skipped, error } = scanPath(dir, since);
      if (error) return send(res, 400, { error: `${error} (path: ${dir})` });
      const checklist = generateChecklist(events);
      return send(res, 200, { events, checklist, skippedFiles: skipped, source: "path", path: dir });
    }
    if (req.method === "POST" && url.pathname === "/api/scan-files") {
      const body = JSON.parse(await readBody(req));
      const events = [];
      const skipped = [];
      for (const f of body.files ?? []) {
        try {
          const ext = extname(f.name).toLowerCase();
          if (ext === ".json" || ext === ".csv") {
            const fmt = ext === ".csv" ? "csv" : "json";
            events.push(...parseIssues(f.content, fmt));
          } else if (ext === ".log" || ext === ".txt") {
            events.push(...parseLog(f.content, basename(f.name)));
          } else { skipped.push(`${f.name}: unsupported type`); }
        } catch (e) { skipped.push(`${f.name}: ${e.message}`); }
      }
      const checklist = generateChecklist(events);
      return send(res, 200, { events, checklist, skippedFiles: skipped, source: "upload" });
    }
    if (req.method === "POST" && url.pathname === "/api/export") {
      const body = JSON.parse(await readBody(req));
      const { checklist, meta = {}, format = "md" } = body;
      if (!checklist) return send(res, 400, { error: "missing checklist" });
      if (format === "md") return send(res, 200, exportMarkdown(checklist, meta), "text/markdown");
      if (format === "json") return send(res, 200, exportJSON(checklist, meta), "application/json");
      if (format === "html") return send(res, 200, exportHTML(checklist, meta), "text/html");
      return send(res, 400, { error: "unknown format" });
    }
    // static
    let file = url.pathname === "/" ? "/index.html" : url.pathname;
    const p = join(DIST, file);
    if (existsSync(p) && statSync(p).isFile()) {
      const type = MIME[extname(p)] ?? "application/octet-stream";
      res.writeHead(200, { "content-type": type });
      return res.end(readFileSync(p));
    }
    // SPA fallback
    const idx = join(DIST, "index.html");
    if (existsSync(idx)) { res.writeHead(200, { "content-type": "text/html" }); return res.end(readFileSync(idx)); }
    send(res, 404, { error: "not found" });
  } catch (e) {
    send(res, 500, { error: e.message });
  }
});

server.listen(PORT, () => console.log(`evidence-runbook web on http://localhost:${PORT}`));
