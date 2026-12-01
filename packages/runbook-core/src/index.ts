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

export function placeholder(): string {
  return "runbook-core";
}
