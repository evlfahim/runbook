export const CORE_VERSION = "0.1.0";

export interface EvidenceEvent {
  id: string;
  source: "git" | "issue" | "log";
  kind: string;
  message: string;
  author?: string;
  timestamp?: string;
  ref?: string;
  severity?: "info" | "warning" | "error";
  raw?: string;
}

export { parseGitLog, scanGitLog } from "./scanners/git";
export type { GitCommitEvent, ScanGitOptions } from "./scanners/git";

export { parseIssues, scanIssuesFile } from "./scanners/issues";
export type { IssueEvent } from "./scanners/issues";
export { parseLog, scanLogFile } from "./scanners/logs";
export type { LogEvent } from "./scanners/logs";

export { defaultRules, evaluateRules, sortBySeverity, severityRank } from "./rules/engine";
export type { Rule, RuleContext, ChecklistItem, Severity } from "./rules/engine";

export { generateChecklist } from "./checklist/generator";
export type { GeneratedChecklist, EvidenceLink, GenerateOptions } from "./checklist/generator";

export { buildSession, exportMarkdown, exportJSON, exportHTML } from "./exporters";
export type { Session, SessionMeta } from "./exporters";
