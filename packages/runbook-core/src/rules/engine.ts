import type { EvidenceEvent, GitCommitEvent, IssueEvent, LogEvent } from "../index.js";

export type Severity = "info" | "warning" | "error";

export interface ChecklistItem {
  id: string;
  title: string;
  action: string;
  severity: Severity;
  owner?: string;
  evidence: string[]; // refs (hash/issue id/log id)
  status: "open" | "done" | "skipped";
  ruleId: string;
}

export interface RuleContext {
  events: EvidenceEvent[];
}

export interface Rule {
  id: string;
  description: string;
  match: (e: EvidenceEvent) => boolean;
  build: (e: EvidenceEvent) => Omit<ChecklistItem, "id" | "status" | "evidence" | "ruleId"> & { evidence: string[] };
}

const DEPLOY_RE = /\b(deploy|release|ship|rollout|promote)\b/i;
const ERROR_RE = /\b(error|fatal|critical|exception|panic|failed|failure)\b/i;

export const defaultRules: Rule[] = [
  {
    id: "log-error",
    description: "Log line with error-level severity",
    match: (e) => e.source === "log" && e.severity === "error",
    build: (e) => ({
      title: "Investigate error in logs",
      action: `Review log line: ${e.message.slice(0, 200)}`,
      severity: "error",
      owner: undefined,
      evidence: [e.id],
    }),
  },
  {
    id: "log-warning",
    description: "Log line with warning severity",
    match: (e) => e.source === "log" && e.severity === "warning",
    build: (e) => ({
      title: "Review warning in logs",
      action: `Review log line: ${e.message.slice(0, 200)}`,
      severity: "warning",
      owner: undefined,
      evidence: [e.id],
    }),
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
      evidence: [e.ref ?? e.id],
    }),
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
      evidence: [e.ref ?? e.id],
    }),
  },
  {
    id: "open-issue",
    description: "Open issue",
    match: (e) => e.source === "issue" && (e as unknown as IssueEvent).status === "open",
    build: (e) => {
      const issue = e as unknown as IssueEvent;
      return {
        title: `Follow up on issue: ${issue.title}`,
        action: `Triage open issue #${issue.id}`,
        severity: issue.labels.some((l) => /sev|p0|p1|critical|high/i.test(l)) ? "error" : "warning",
        owner: issue.assignee,
        evidence: [issue.id],
      };
    },
  },
];

/** Run all rules over events and return checklist items (one per matching evidence). */
export function evaluateRules(events: EvidenceEvent[], rules: Rule[] = defaultRules): ChecklistItem[] {
  const items: ChecklistItem[] = [];
  let n = 0;
  for (const e of events) {
    for (const rule of rules) {
      if (!rule.match(e)) continue;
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
        ruleId: rule.id,
      });
    }
  }
  return items;
}

export function severityRank(s: Severity): number {
  return s === "error" ? 3 : s === "warning" ? 2 : 1;
}

export function sortBySeverity(items: ChecklistItem[]): ChecklistItem[] {
  return [...items].sort((a, b) => severityRank(b.severity) - severityRank(a.severity));
}
