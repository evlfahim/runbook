import { execFileSync } from "node:child_process";

export interface GitCommitEvent {
  id: string;
  source: "git";
  kind: "commit";
  hash: string;
  author: string;
  timestamp: string; // ISO
  message: string;
  body?: string;
  files: string[];
  severity?: "info" | "warning" | "error";
  ref?: string;
  raw?: string;
}

const REC = "\x1e"; // record separator between commits
const FIELD = "\x1f"; // field separator within a commit

/** Parse the raw output of `git log --format=... --name-only` into structured events. */
export function parseGitLog(raw: string): GitCommitEvent[] {
  const events: GitCommitEvent[] = [];
  for (const chunk of raw.split(REC)) {
    const trimmed = chunk.trim();
    if (!trimmed) continue;
    const parts = trimmed.split(FIELD);
    if (parts.length < 5) continue;
    const [hash, author, at, subject, body, ...rest] = parts;
    const files = rest
      .join(FIELD)
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    const ts = Number(at);
    events.push({
      id: hash,
      source: "git",
      kind: "commit",
      hash,
      author: author || "unknown",
      timestamp: Number.isFinite(ts) ? new Date(ts * 1000).toISOString() : "",
      message: subject,
      body: body || undefined,
      files,
      ref: hash,
      raw: trimmed,
    });
  }
  return events;
}

export interface ScanGitOptions {
  since?: string; // e.g. "24 hours ago", "2026-11-01"
  maxCount?: number;
}

/** Run `git log` in `repoPath` and return structured commit events. */
export function scanGitLog(repoPath: string, opts: ScanGitOptions = {}): GitCommitEvent[] {
  const args = [
    "-C", repoPath,
    "log",
    `--format=${REC}%H${FIELD}%an${FIELD}%at${FIELD}%s${FIELD}%b${FIELD}`,
    "--name-only",
  ];
  if (opts.since) args.push(`--since=${opts.since}`);
  if (opts.maxCount) args.push(`-n`, String(opts.maxCount));
  const raw = execFileSync("git", args, { encoding: "utf8", maxBuffer: 32 * 1024 * 1024 });
  return parseGitLog(raw);
}
