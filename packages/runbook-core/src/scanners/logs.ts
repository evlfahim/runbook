import { readFileSync } from "node:fs";

export interface LogEvent {
  id: string;
  source: "log";
  kind: "log";
  message: string;
  timestamp?: string;
  severity: "info" | "warning" | "error";
  line: number;
  raw?: string;
}

const TS_RE = /(\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:[.,]\d+)?(?:Z|[+-]\d{2}:?\d{2})?)/;

function severityFromLine(line: string): "info" | "warning" | "error" {
  const l = line.toLowerCase();
  if (/\b(error|fatal|critical|exception|panic|traceback)\b/.test(l)) return "error";
  if (/\b(warn|warning|deprecated)\b/.test(l)) return "warning";
  return "info";
}

/** Parse log file contents into structured events (one per non-empty line). */
export function parseLog(raw: string, fileId = "log"): LogEvent[] {
  const events: LogEvent[] = [];
  const lines = raw.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    const tsMatch = line.match(TS_RE);
    let timestamp: string | undefined;
    if (tsMatch) {
      const d = new Date(tsMatch[1].replace(" ", "T"));
      if (!Number.isNaN(d.getTime())) timestamp = d.toISOString();
    }
    events.push({
      id: `${fileId}:${i + 1}`,
      source: "log",
      kind: "log",
      message: line,
      timestamp,
      severity: severityFromLine(line),
      line: i + 1,
      raw: line,
    });
  }
  return events;
}

/** Read a .log/.txt file into structured events. */
export function scanLogFile(path: string): LogEvent[] {
  const raw = readFileSync(path, "utf8");
  const fileId = path.split(/[\\/]/).pop() ?? "log";
  return parseLog(raw, fileId);
}
