import { parseLog, parseIssues, generateChecklist, exportMarkdown } from "runbook-core";
import type { EvidenceEvent, GeneratedChecklist } from "runbook-core";

export interface VaultFile {
  path: string;
  content: string;
}

/** Parse vault files into evidence events (logs, issues JSON/CSV). */
export function collectEvents(files: VaultFile[]): EvidenceEvent[] {
  const events: EvidenceEvent[] = [];
  for (const f of files) {
    const lower = f.path.toLowerCase();
    try {
      if (lower.endsWith(".log") || lower.endsWith(".txt")) {
        events.push(...parseLog(f.content, f.path));
      } else if (lower.endsWith(".json") || lower.endsWith(".csv")) {
        for (const ev of parseIssues(f.content)) {
          events.push({ ...ev, message: ev.title, severity: ev.status === "open" ? "warning" : "info" } as EvidenceEvent);
        }
      }
    } catch {
      // skip unparseable files
    }
  }
  return events;
}

export function buildRunbook(files: VaultFile[]): { checklist: GeneratedChecklist; markdown: string } {
  const events = collectEvents(files);
  const checklist = generateChecklist(events);
  const markdown = exportMarkdown(checklist, { title: "Incident runbook" });
  return { checklist, markdown };
}

/** Render a checklist as HTML for the sidebar panel. */
export function renderChecklistHtml(checklist: GeneratedChecklist): string {
  if (checklist.items.length === 0) {
    return `<p class="evidence-runbook-empty">No evidence found. Add .log/.txt/.json/.csv files to the vault and run <strong>Generate runbook</strong>.</p>`;
  }
  const rows = checklist.items
    .map(
      (i) => `<li class="evidence-runbook-item severity-${i.severity}">
        <div class="evidence-runbook-item-head"><span class="evidence-runbook-badge">${escapeHtml(i.severity)}</span><strong>${escapeHtml(i.action)}</strong></div>
        <div class="evidence-runbook-meta">Owner: ${escapeHtml(i.owner ?? "unassigned")} · ${escapeHtml(i.status)}</div>
        <div class="evidence-runbook-evidence">${i.evidence.map((r) => escapeHtml(r)).join(", ")}</div>
      </li>`
    )
    .join("");
  return `<div class="evidence-runbook-stats">${checklist.stats.total} items · ${checklist.stats.errors} errors · ${checklist.stats.warnings} warnings</div><ul class="evidence-runbook-list">${rows}</ul>`;
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}
