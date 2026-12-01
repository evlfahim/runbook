import type { GeneratedChecklist } from "../checklist/generator.js";

export interface SessionMeta {
  title?: string;
  generatedAt?: string;
  skippedFiles?: string[];
  notes?: string;
}

export interface Session {
  title: string;
  generatedAt: string;
  stats: GeneratedChecklist["stats"];
  items: GeneratedChecklist["items"];
  links: GeneratedChecklist["links"];
  skippedFiles: string[];
  notes: string;
}

export function buildSession(checklist: GeneratedChecklist, meta: SessionMeta = {}): Session {
  return {
    title: meta.title ?? "Incident Runbook",
    generatedAt: meta.generatedAt ?? new Date().toISOString(),
    stats: checklist.stats,
    items: checklist.items,
    links: checklist.links,
    skippedFiles: meta.skippedFiles ?? [],
    notes: meta.notes ?? "",
  };
}

function escHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function frontmatter(session: Session): string {
  const lines = [
    "---",
    `title: ${JSON.stringify(session.title)}`,
    `generated: ${session.generatedAt}`,
    `total: ${session.stats.total}`,
    `errors: ${session.stats.errors}`,
    `warnings: ${session.stats.warnings}`,
    `info: ${session.stats.info}`,
    `open: ${session.stats.open}`,
  ];
  if (session.skippedFiles.length) lines.push(`skipped: ${JSON.stringify(session.skippedFiles)}`);
  lines.push("---");
  return lines.join("\n");
}

export function exportMarkdown(checklist: GeneratedChecklist, meta: SessionMeta = {}): string {
  const s = buildSession(checklist, meta);
  const out: string[] = [frontmatter(s), "", `# ${s.title}`, ""];
  out.push(`_Generated ${s.generatedAt} · ${s.stats.total} items (${s.stats.errors} errors, ${s.stats.warnings} warnings, ${s.stats.info} info)_`, "");
  if (s.notes) { out.push("## Notes", "", s.notes, ""); }
  out.push("## Checklist", "");
  for (const it of s.items) {
    const box = it.status === "done" ? "x" : " ";
    const owner = it.owner ? ` · owner: **${it.owner}**` : " · owner: _unassigned_";
    const ev = it.evidence.map((r) => `\`${r}\``).join(", ");
    out.push(`- [${box}] **[${it.severity.toUpperCase()}]** ${it.title}${owner}`);
    out.push(`  - ${it.action}`);
    out.push(`  - evidence: ${ev}`);
  }
  if (s.links.length) {
    out.push("", "## Evidence", "");
    for (const l of s.links) out.push(`- [${l.label}](${l.url})`);
  }
  if (s.skippedFiles.length) {
    out.push("", "## Skipped files", "");
    for (const f of s.skippedFiles) out.push(`- ${f}`);
  }
  return out.join("\n") + "\n";
}

export function exportJSON(checklist: GeneratedChecklist, meta: SessionMeta = {}): string {
  return JSON.stringify(buildSession(checklist, meta), null, 2) + "\n";
}

export function exportHTML(checklist: GeneratedChecklist, meta: SessionMeta = {}): string {
  const s = buildSession(checklist, meta);
  const rows = s.items.map((it) => {
    const ev = it.evidence.map((r) => `<code>${escHtml(r)}</code>`).join(" ");
    return `<tr><td><input type="checkbox" disabled ${it.status === "done" ? "checked" : ""}></td><td><span class="sev sev-${it.severity}">${it.severity}</span></td><td>${escHtml(it.title)}<div class="action">${escHtml(it.action)}</div></td><td>${escHtml(it.owner ?? "—")}</td><td>${ev}</td></tr>`;
  }).join("\n");
  const skipped = s.skippedFiles.length ? `<h2>Skipped files</h2><ul>${s.skippedFiles.map((f) => `<li>${escHtml(f)}</li>`).join("")}</ul>` : "";
  const notes = s.notes ? `<h2>Notes</h2><p>${escHtml(s.notes)}</p>` : "";
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escHtml(s.title)}</title>
<style>
body{font-family:system-ui,sans-serif;max-width:960px;margin:2rem auto;padding:0 1rem;color:#1a1a1a;background:#fafafa}
h1{font-size:1.6rem} .meta{color:#666;font-size:.85rem}
.stats{display:flex;gap:.75rem;margin:1rem 0}.stat{background:#fff;border:1px solid #e2e2e2;border-radius:8px;padding:.6rem 1rem}
.stat b{display:block;font-size:1.4rem}
table{width:100%;border-collapse:collapse;background:#fff;border:1px solid #e2e2e2;border-radius:8px;overflow:hidden}
th,td{text-align:left;padding:.5rem .6rem;border-bottom:1px solid #eee;font-size:.9rem;vertical-align:top}
.sev{font-size:.7rem;text-transform:uppercase;padding:.15rem .4rem;border-radius:4px;color:#fff}
.sev-error{background:#c0392b}.sev-warning{background:#e67e22}.sev-info{background:#2980b9}
.action{color:#555;font-size:.8rem;margin-top:.2rem}code{background:#f0f0f0;padding:.1rem .3rem;border-radius:3px}
</style>
</head>
<body>
<h1>${escHtml(s.title)}</h1>
<p class="meta">Generated ${escHtml(s.generatedAt)}</p>
<div class="stats">
<div class="stat"><b>${s.stats.total}</b>items</div>
<div class="stat"><b>${s.stats.errors}</b>errors</div>
<div class="stat"><b>${s.stats.warnings}</b>warnings</div>
<div class="stat"><b>${s.stats.open}</b>open</div>
</div>
<table>
<thead><tr><th></th><th>Severity</th><th>Item</th><th>Owner</th><th>Evidence</th></tr></thead>
<tbody>
${rows}
</tbody>
</table>
${notes}
${skipped}
</body>
</html>
`;
}
