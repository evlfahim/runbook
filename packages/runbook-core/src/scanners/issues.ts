import { readFileSync } from "node:fs";

export interface IssueEvent {
  id: string;
  source: "issue";
  kind: "issue";
  title: string;
  status: string;
  assignee?: string;
  labels: string[];
  timestamp?: string;
  ref?: string;
  raw?: string;
}

function normalizeStatus(s: string): string {
  const v = (s || "").trim().toLowerCase();
  if (["open", "todo", "in progress", "in-progress", "doing", "started"].includes(v)) return "open";
  if (["closed", "done", "resolved", "complete", "completed"].includes(v)) return "closed";
  return v || "unknown";
}

function parseLabels(v: unknown): string[] {
  if (Array.isArray(v)) return v.map(String).map((s) => s.trim()).filter(Boolean);
  if (typeof v === "string") return v.split(/[,;]/).map((s) => s.trim()).filter(Boolean);
  return [];
}

function fromObject(obj: Record<string, unknown>, fallbackId: string): IssueEvent {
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
    assignee: assignee ? String(assignee) : undefined,
    labels,
    timestamp: ts ? new Date(String(ts)).toISOString() : undefined,
    ref: id,
    raw: JSON.stringify(obj),
  };
}

/** Parse an issues export (JSON array or object with issues array, or CSV text). */
export function parseIssues(raw: string, format?: "json" | "csv"): IssueEvent[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];
  const fmt = format ?? (trimmed.startsWith("[") || trimmed.startsWith("{") ? "json" : "csv");
  if (fmt === "json") {
    const data = JSON.parse(trimmed);
    const arr: unknown[] = Array.isArray(data) ? data : Array.isArray(data?.issues) ? data.issues : Array.isArray(data?.items) ? data.items : [data];
    return arr.filter((x): x is Record<string, unknown> => !!x && typeof x === "object").map((x, i) => fromObject(x, `issue-${i}`));
  }
  return parseIssuesCsv(trimmed);
}

function parseIssuesCsv(raw: string): IssueEvent[] {
  const lines = raw.split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) return [];
  const headers = splitCsvLine(lines[0]).map((h) => h.trim().toLowerCase());
  const events: IssueEvent[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cells = splitCsvLine(lines[i]);
    const obj: Record<string, unknown> = {};
    headers.forEach((h, idx) => { obj[h] = cells[idx] ?? ""; });
    const id = obj.id ?? obj.number ?? obj.key ?? `issue-${i}`;
    const ev = fromObject(obj, String(id));
    ev.id = String(id);
    events.push(ev);
  }
  return events;
}

function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let inQ = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (inQ) {
      if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (c === '"') inQ = false;
      else cur += c;
    } else if (c === '"') inQ = true;
    else if (c === ",") { out.push(cur); cur = ""; }
    else cur += c;
  }
  out.push(cur);
  return out;
}

/** Read an issues export file (.json or .csv). */
export function scanIssuesFile(path: string): IssueEvent[] {
  const raw = readFileSync(path, "utf8");
  const fmt = path.toLowerCase().endsWith(".csv") ? "csv" : "json";
  return parseIssues(raw, fmt);
}
