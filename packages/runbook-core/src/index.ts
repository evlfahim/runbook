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
