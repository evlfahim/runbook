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

export { parseGitLog, scanGitLog } from "./scanners/git.js";
export type { GitCommitEvent, ScanGitOptions } from "./scanners/git.js";

export { parseIssues, scanIssuesFile } from "./scanners/issues.js";
export type { IssueEvent } from "./scanners/issues.js";
export { parseLog, scanLogFile } from "./scanners/logs.js";
export type { LogEvent } from "./scanners/logs.js";

export { defaultRules, evaluateRules, sortBySeverity, severityRank } from "./rules/engine.js";
export type { Rule, RuleContext, ChecklistItem, Severity } from "./rules/engine.js";

export { generateChecklist } from "./checklist/generator.js";
export type { GeneratedChecklist, EvidenceLink, GenerateOptions } from "./checklist/generator.js";

export { buildSession, exportMarkdown, exportJSON, exportHTML } from "./exporters/index.js";
export type { Session, SessionMeta } from "./exporters/index.js";

export { enrichSummary, buildPrompt, fallbackSummary } from "./llm/enrich.js";
export type { EnrichOptions, EnrichResult } from "./llm/enrich.js";
