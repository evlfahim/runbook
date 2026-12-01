"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// main.ts
var main_exports = {};
__export(main_exports, {
  VIEW_TYPE: () => VIEW_TYPE,
  default: () => EvidenceRunbookPlugin
});
module.exports = __toCommonJS(main_exports);
var import_obsidian = require("obsidian");

// ../packages/runbook-core/dist/scanners/issues.js
function normalizeStatus(s) {
  const v = (s || "").trim().toLowerCase();
  if (["open", "todo", "in progress", "in-progress", "doing", "started"].includes(v))
    return "open";
  if (["closed", "done", "resolved", "complete", "completed"].includes(v))
    return "closed";
  return v || "unknown";
}
function parseLabels(v) {
  if (Array.isArray(v))
    return v.map(String).map((s) => s.trim()).filter(Boolean);
  if (typeof v === "string")
    return v.split(/[,;]/).map((s) => s.trim()).filter(Boolean);
  return [];
}
function fromObject(obj, fallbackId) {
  const title = String(obj.title ?? obj.name ?? obj.subject ?? "(untitled)");
  const rawStatus = String(obj.status ?? obj.state ?? obj.state_name ?? "");
  const assignee = obj.assignee ?? obj.assignee_name ?? obj.owner ?? obj.assigned_to;
  const labels = parseLabels(obj.labels ?? obj.tags ?? obj.tag);
  const ts = obj.created_at ?? obj.createdAt ?? obj.created ?? obj.timestamp ?? obj.updated_at ?? obj.updatedAt;
  const id = String(obj.id ?? obj.number ?? obj.key ?? fallbackId);
  return {
    id,
    source: "issue",
    kind: "issue",
    title,
    status: normalizeStatus(rawStatus),
    assignee: assignee ? String(assignee) : void 0,
    labels,
    timestamp: ts ? new Date(String(ts)).toISOString() : void 0,
    ref: id,
    raw: JSON.stringify(obj)
  };
}
function parseIssues(raw, format) {
  const trimmed = raw.trim();
  if (!trimmed)
    return [];
  const fmt = format ?? (trimmed.startsWith("[") || trimmed.startsWith("{") ? "json" : "csv");
  if (fmt === "json") {
    const data = JSON.parse(trimmed);
    const arr = Array.isArray(data) ? data : Array.isArray(data?.issues) ? data.issues : Array.isArray(data?.items) ? data.items : [data];
    return arr.filter((x) => !!x && typeof x === "object").map((x, i) => fromObject(x, `issue-${i}`));
  }
  return parseIssuesCsv(trimmed);
}
function parseIssuesCsv(raw) {
  const lines = raw.split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2)
    return [];
  const headers = splitCsvLine(lines[0]).map((h) => h.trim().toLowerCase());
  const events = [];
  for (let i = 1; i < lines.length; i++) {
    const cells = splitCsvLine(lines[i]);
    const obj = {};
    headers.forEach((h, idx) => {
      obj[h] = cells[idx] ?? "";
    });
    const id = obj.id ?? obj.number ?? obj.key ?? `issue-${i}`;
    const ev = fromObject(obj, String(id));
    ev.id = String(id);
    events.push(ev);
  }
  return events;
}
function splitCsvLine(line) {
  const out = [];
  let cur = "";
  let inQ = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (inQ) {
      if (c === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (c === '"')
        inQ = false;
      else
        cur += c;
    } else if (c === '"')
      inQ = true;
    else if (c === ",") {
      out.push(cur);
      cur = "";
    } else
      cur += c;
  }
  out.push(cur);
  return out;
}

// ../packages/runbook-core/dist/scanners/logs.js
var TS_RE = /(\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:[.,]\d+)?(?:Z|[+-]\d{2}:?\d{2})?)/;
function severityFromLine(line) {
  const l = line.toLowerCase();
  if (/\b(error|fatal|critical|exception|panic|traceback)\b/.test(l))
    return "error";
  if (/\b(warn|warning|deprecated)\b/.test(l))
    return "warning";
  return "info";
}
function parseLog(raw, fileId = "log") {
  const events = [];
  const lines = raw.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line)
      continue;
    const tsMatch = line.match(TS_RE);
    let timestamp;
    if (tsMatch) {
      const d = new Date(tsMatch[1].replace(" ", "T"));
      if (!Number.isNaN(d.getTime()))
        timestamp = d.toISOString();
    }
    events.push({
      id: `${fileId}:${i + 1}`,
      source: "log",
      kind: "log",
      message: line,
      timestamp,
      severity: severityFromLine(line),
      line: i + 1,
      raw: line
    });
  }
  return events;
}

// ../packages/runbook-core/dist/rules/engine.js
var DEPLOY_RE = /\b(deploy|release|ship|rollout|promote)\b/i;
var ERROR_RE = /\b(error|fatal|critical|exception|panic|failed|failure)\b/i;
var defaultRules = [
  {
    id: "log-error",
    description: "Log line with error-level severity",
    match: (e) => e.source === "log" && e.severity === "error",
    build: (e) => ({
      title: "Investigate error in logs",
      action: `Review log line: ${e.message.slice(0, 200)}`,
      severity: "error",
      owner: void 0,
      evidence: [e.id]
    })
  },
  {
    id: "log-warning",
    description: "Log line with warning severity",
    match: (e) => e.source === "log" && e.severity === "warning",
    build: (e) => ({
      title: "Review warning in logs",
      action: `Review log line: ${e.message.slice(0, 200)}`,
      severity: "warning",
      owner: void 0,
      evidence: [e.id]
    })
  },
  {
    id: "deploy-commit",
    description: "Commit message mentions deploy/release/ship",
    match: (e) => e.source === "git" && DEPLOY_RE.test(e.message),
    build: (e) => ({
      title: "Verify deploy",
      action: `Check deploy commit ${e.ref ?? e.id}: ${e.message}`,
      severity: "info",
      owner: e.author,
      evidence: [e.ref ?? e.id]
    })
  },
  {
    id: "error-commit",
    description: "Commit message mentions error/failure",
    match: (e) => e.source === "git" && ERROR_RE.test(e.message),
    build: (e) => ({
      title: "Investigate failing commit",
      action: `Review commit ${e.ref ?? e.id}: ${e.message}`,
      severity: "error",
      owner: e.author,
      evidence: [e.ref ?? e.id]
    })
  },
  {
    id: "open-issue",
    description: "Open issue",
    match: (e) => e.source === "issue" && e.status === "open",
    build: (e) => {
      const issue = e;
      return {
        title: `Follow up on issue: ${issue.title}`,
        action: `Triage open issue #${issue.id}`,
        severity: issue.labels.some((l) => /sev|p0|p1|critical|high/i.test(l)) ? "error" : "warning",
        owner: issue.assignee,
        evidence: [issue.id]
      };
    }
  }
];
function evaluateRules(events, rules = defaultRules) {
  const items = [];
  let n = 0;
  for (const e of events) {
    for (const rule of rules) {
      if (!rule.match(e))
        continue;
      const built = rule.build(e);
      n++;
      items.push({
        id: `item-${n}`,
        title: built.title,
        action: built.action,
        severity: built.severity,
        owner: built.owner,
        evidence: built.evidence,
        status: "open",
        ruleId: rule.id
      });
    }
  }
  return items;
}
function severityRank(s) {
  return s === "error" ? 3 : s === "warning" ? 2 : 1;
}
function sortBySeverity(items) {
  return [...items].sort((a, b) => severityRank(b.severity) - severityRank(a.severity));
}

// ../packages/runbook-core/dist/checklist/generator.js
function linkFor(ref, events) {
  const ev = events.find((e) => e.id === ref || e.ref === ref);
  const source = ev?.source ?? "unknown";
  if (source === "git")
    return { ref, source, label: `commit ${ref.slice(0, 7)}`, url: `git:${ref}` };
  if (source === "issue")
    return { ref, source, label: `issue ${ref}`, url: `issue:${ref}` };
  if (source === "log")
    return { ref, source, label: `log ${ref}`, url: `log:${ref}` };
  return { ref, source, label: ref, url: ref };
}
function ownerFor(item, events, overrides) {
  for (const ref of item.evidence) {
    if (overrides[ref])
      return overrides[ref];
  }
  if (item.owner)
    return item.owner;
  for (const ref of item.evidence) {
    const ev = events.find((e) => e.id === ref || e.ref === ref);
    if (!ev)
      continue;
    if (ev.source === "git" && ev.author)
      return ev.author;
    if (ev.source === "issue") {
      const assignee = ev.assignee;
      if (assignee)
        return assignee;
    }
  }
  return void 0;
}
function dedupeItems(items) {
  const map = /* @__PURE__ */ new Map();
  for (const it of items) {
    const key = `${it.ruleId}|${it.title}|${it.action}|${it.owner ?? ""}`;
    const existing = map.get(key);
    if (existing) {
      for (const ref of it.evidence)
        if (!existing.evidence.includes(ref))
          existing.evidence.push(ref);
    } else {
      map.set(key, { ...it, evidence: [...it.evidence] });
    }
  }
  return [...map.values()];
}
function generateChecklist(events, options = {}) {
  const { rules, ownerOverrides = {}, dedupe = true } = options;
  let items = evaluateRules(events, rules);
  items = items.map((it, i) => ({ ...it, id: `item-${i + 1}`, owner: ownerFor(it, events, ownerOverrides) }));
  if (dedupe)
    items = dedupeItems(items).map((it, i) => ({ ...it, id: `item-${i + 1}` }));
  items = sortBySeverity(items);
  const refs = /* @__PURE__ */ new Set();
  for (const it of items)
    for (const ref of it.evidence)
      refs.add(ref);
  const links = [...refs].map((r) => linkFor(r, events));
  const stats = {
    total: items.length,
    errors: items.filter((i) => i.severity === "error").length,
    warnings: items.filter((i) => i.severity === "warning").length,
    info: items.filter((i) => i.severity === "info").length,
    open: items.filter((i) => i.status === "open").length
  };
  return { items, links, stats };
}

// ../packages/runbook-core/dist/exporters/index.js
function buildSession(checklist, meta = {}) {
  return {
    title: meta.title ?? "Incident Runbook",
    generatedAt: meta.generatedAt ?? (/* @__PURE__ */ new Date()).toISOString(),
    stats: checklist.stats,
    items: checklist.items,
    links: checklist.links,
    skippedFiles: meta.skippedFiles ?? [],
    notes: meta.notes ?? ""
  };
}
function frontmatter(session) {
  const lines = [
    "---",
    `title: ${JSON.stringify(session.title)}`,
    `generated: ${session.generatedAt}`,
    `total: ${session.stats.total}`,
    `errors: ${session.stats.errors}`,
    `warnings: ${session.stats.warnings}`,
    `info: ${session.stats.info}`,
    `open: ${session.stats.open}`
  ];
  if (session.skippedFiles.length)
    lines.push(`skipped: ${JSON.stringify(session.skippedFiles)}`);
  lines.push("---");
  return lines.join("\n");
}
function exportMarkdown(checklist, meta = {}) {
  const s = buildSession(checklist, meta);
  const out = [frontmatter(s), "", `# ${s.title}`, ""];
  out.push(`_Generated ${s.generatedAt} \xB7 ${s.stats.total} items (${s.stats.errors} errors, ${s.stats.warnings} warnings, ${s.stats.info} info)_`, "");
  if (s.notes) {
    out.push("## Notes", "", s.notes, "");
  }
  out.push("## Checklist", "");
  for (const it of s.items) {
    const box = it.status === "done" ? "x" : " ";
    const owner = it.owner ? ` \xB7 owner: **${it.owner}**` : " \xB7 owner: _unassigned_";
    const ev = it.evidence.map((r) => `\`${r}\``).join(", ");
    out.push(`- [${box}] **[${it.severity.toUpperCase()}]** ${it.title}${owner}`);
    out.push(`  - ${it.action}`);
    out.push(`  - evidence: ${ev}`);
  }
  if (s.links.length) {
    out.push("", "## Evidence", "");
    for (const l of s.links)
      out.push(`- [${l.label}](${l.url})`);
  }
  if (s.skippedFiles.length) {
    out.push("", "## Skipped files", "");
    for (const f of s.skippedFiles)
      out.push(`- ${f}`);
  }
  return out.join("\n") + "\n";
}

// src/lib.ts
function collectEvents(files) {
  const events = [];
  for (const f of files) {
    const lower = f.path.toLowerCase();
    try {
      if (lower.endsWith(".log") || lower.endsWith(".txt")) {
        events.push(...parseLog(f.content, f.path));
      } else if (lower.endsWith(".json") || lower.endsWith(".csv")) {
        for (const ev of parseIssues(f.content)) {
          events.push({ ...ev, message: ev.title, severity: ev.status === "open" ? "warning" : "info" });
        }
      }
    } catch {
    }
  }
  return events;
}
function buildRunbook(files) {
  const events = collectEvents(files);
  const checklist = generateChecklist(events);
  const markdown = exportMarkdown(checklist, { title: "Incident runbook" });
  return { checklist, markdown };
}
function renderChecklistHtml(checklist) {
  if (checklist.items.length === 0) {
    return `<p class="evidence-runbook-empty">No evidence found. Add .log/.txt/.json/.csv files to the vault and run <strong>Generate runbook</strong>.</p>`;
  }
  const rows = checklist.items.map(
    (i) => `<li class="evidence-runbook-item severity-${i.severity}">
        <div class="evidence-runbook-item-head"><span class="evidence-runbook-badge">${escapeHtml(i.severity)}</span><strong>${escapeHtml(i.action)}</strong></div>
        <div class="evidence-runbook-meta">Owner: ${escapeHtml(i.owner ?? "unassigned")} \xB7 ${escapeHtml(i.status)}</div>
        <div class="evidence-runbook-evidence">${i.evidence.map((r) => escapeHtml(r)).join(", ")}</div>
      </li>`
  ).join("");
  return `<div class="evidence-runbook-stats">${checklist.stats.total} items \xB7 ${checklist.stats.errors} errors \xB7 ${checklist.stats.warnings} warnings</div><ul class="evidence-runbook-list">${rows}</ul>`;
}
function escapeHtml(s) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

// main.ts
var VIEW_TYPE = "evidence-runbook-view";
var EvidenceRunbookPlugin = class extends import_obsidian.Plugin {
  async onload() {
    this.registerView(VIEW_TYPE, (leaf) => new EvidenceRunbookView(leaf, this));
    this.addCommand({
      id: "generate-runbook",
      name: "Generate runbook",
      callback: () => this.generate()
    });
    this.addSettingTab(new EvidenceRunbookSettingTab(this.app, this));
  }
  async generate() {
    const files = this.app.vault.getFiles().filter((f) => /\.(log|txt|json|csv)$/i.test(f.path));
    const vaultFiles = await Promise.all(
      files.map(async (f) => ({ path: f.path, content: await this.app.vault.read(f) }))
    );
    const { checklist, markdown } = buildRunbook(vaultFiles);
    const view = this.app.workspace.getLeavesOfType(VIEW_TYPE)[0]?.view;
    if (view) view.setChecklist(checklist, markdown);
    else await this.app.workspace.getRightLeaf(false)?.setViewState({ type: VIEW_TYPE, active: true });
    new import_obsidian.Notice(`Runbook generated: ${checklist.stats.total} items`);
  }
};
var EvidenceRunbookView = class extends import_obsidian.ItemView {
  constructor(leaf, plugin) {
    super(leaf);
    this.plugin = plugin;
  }
  checklist = null;
  markdown = "";
  getViewType() {
    return VIEW_TYPE;
  }
  getDisplayText() {
    return "Evidence runbook";
  }
  getIcon() {
    return "list-checks";
  }
  async onOpen() {
    this.contentEl.empty();
    this.contentEl.createEl("h3", { text: "Evidence runbook" });
    const btn = this.contentEl.createEl("button", { text: "Generate runbook" });
    btn.addEventListener("click", () => this.plugin.generate());
    this.render();
  }
  setChecklist(checklist, markdown) {
    this.checklist = checklist;
    this.markdown = markdown;
    this.render();
  }
  render() {
    const container = this.contentEl.querySelector(".evidence-runbook-body") ?? this.contentEl.createDiv({ cls: "evidence-runbook-body" });
    container.empty();
    if (!this.checklist) {
      container.createEl("p", { text: "Run the command or click Generate to build a runbook from vault files." });
      return;
    }
    container.innerHTML = renderChecklistHtml(this.checklist);
    const copy = container.createEl("button", { text: "Copy markdown" });
    copy.addEventListener("click", () => {
      navigator.clipboard?.writeText(this.markdown);
      new import_obsidian.Notice("Markdown copied to clipboard");
    });
  }
  async onClose() {
  }
};
var EvidenceRunbookSettingTab = class extends import_obsidian.PluginSettingTab {
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
  }
  display() {
    const { containerEl } = this;
    containerEl.empty();
    containerEl.createEl("h2", { text: "Evidence runbook" });
    new import_obsidian.Setting(containerEl).setName("Generate runbook").setDesc("Scan vault .log/.txt/.json/.csv files and build a checklist").addButton((b) => b.setButtonText("Generate").onClick(() => this.plugin.generate()));
  }
};
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  VIEW_TYPE
});
