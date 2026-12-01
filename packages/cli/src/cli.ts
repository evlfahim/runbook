#!/usr/bin/env node
import { readFileSync, readdirSync, statSync, existsSync, writeFileSync } from "node:fs";
import { join, extname, basename, resolve, dirname } from "node:path";
import {
  scanGitLog, parseIssues, parseLog, generateChecklist,
  exportMarkdown, exportJSON, exportHTML,
} from "runbook-core";
import type { EvidenceEvent } from "runbook-core";

interface CliOptions {
  command?: string;
  path?: string;
  exportFormat?: "md" | "json" | "html";
  out?: string;
  since?: string;
  title?: string;
  notes?: string;
  stdout?: boolean;
  help?: boolean;
}

const USAGE = `evidence-runbook — local-first incident runbook generator

Usage:
  evidence-runbook scan <path> [--export md|json|html] [--out <file>] [--since <range>] [--title <t>] [--notes <n>] [--stdout]

Options:
  --export <fmt>   Output format: md (default), json, html
  --out <file>     Output file (default: runbook.<fmt> in cwd)
  --since <range>  Only scan git commits since <range> (e.g. "24 hours ago")
  --title <t>      Session title (default: "Incident Runbook")
  --notes <n>      Notes to include in the session
  --stdout         Print to stdout instead of writing a file
  -h, --help       Show this help
`;

const EXPORT_FORMATS = ["md", "json", "html"] as const;

function takeValue(flag: string, args: string[], inline: string | undefined): string {
  if (inline !== undefined) {
    if (!inline.trim()) throw new Error(`missing value for ${flag}`);
    return inline;
  }
  const v = args[0];
  if (v === undefined || v.startsWith("--") || !v.trim()) throw new Error(`missing value for ${flag}`);
  args.shift();
  return v;
}

const UNIT = "(?:second|minute|hour|day|week|month|year)s?";
const RELATIVE_RE = new RegExp(`^(?:\\d+ ?${UNIT} ?,? ?)+(?:ago)?$`);
const KEYWORD_RE = new RegExp(`^(?:now|today|yesterday|midnight|noon|last ${UNIT}|(?:yesterday|today) (?:midnight|noon))$`);

/**
 * True if `range` looks like a date git's --since understands: an absolute date
 * (anything Date.parse accepts, e.g. "2026-11-01" or ISO timestamps), "@<unix>",
 * relative forms like "24 hours ago" / "2.weeks.ago" / "1 day 3 hours ago",
 * or keywords such as "yesterday" / "last week". git itself silently treats
 * garbage as "now", so we validate up front instead.
 */
export function isValidSince(range: string): boolean {
  const s = range.trim();
  if (!s) return false;
  if (/^@\d+$/.test(s)) return true;
  const norm = s.toLowerCase().replace(/[._]/g, " ").replace(/\s+/g, " ").trim();
  if (RELATIVE_RE.test(norm) || KEYWORD_RE.test(norm)) return true;
  // V8's Date.parse is lenient ("5", "foo 1" parse); require a year or month name.
  if (!/\b\d{4}\b/.test(s) && !/\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/i.test(s)) return false;
  return !Number.isNaN(Date.parse(s));
}

export function parseArgs(argv: string[]): CliOptions {
  const opts: CliOptions = {};
  const args = [...argv];
  opts.command = args.shift();
  while (args.length) {
    const a = args.shift()!;
    const eq = a.indexOf("=");
    const flag = eq === -1 ? a : a.slice(0, eq);
    const inline = eq === -1 ? undefined : a.slice(eq + 1);
    if (flag === "--export") {
      const fmt = takeValue("--export", args, inline).trim().toLowerCase();
      if (!(EXPORT_FORMATS as readonly string[]).includes(fmt)) {
        throw new Error(`invalid value for --export: '${fmt}' (expected one of: ${EXPORT_FORMATS.join(", ")})`);
      }
      opts.exportFormat = fmt as CliOptions["exportFormat"];
    }
    else if (flag === "--out") opts.out = takeValue("--out", args, inline);
    else if (flag === "--since") {
      const since = takeValue("--since", args, inline);
      if (!isValidSince(since)) {
        throw new Error(`invalid value for --since: '${since}' (use e.g. "24 hours ago", "2.weeks.ago", "yesterday" or "2026-11-01")`);
      }
      opts.since = since;
    }
    else if (flag === "--title") opts.title = takeValue("--title", args, inline);
    else if (flag === "--notes") opts.notes = takeValue("--notes", args, inline);
    else if (a === "--stdout") opts.stdout = true;
    else if (a === "-h" || a === "--help") opts.help = true;
    else if (!a.startsWith("-") && !opts.path) opts.path = a;
    else throw new Error(`unknown argument: ${a}`);
  }
  return opts;
}

export function scanPath(dir: string, since?: string): { events: EvidenceEvent[]; skipped: string[]; gitScanned: boolean } {
  const events: EvidenceEvent[] = [];
  const skipped: string[] = [];
  let gitScanned = false;
  if (existsSync(join(dir, ".git"))) {
    try {
      events.push(...scanGitLog(dir, since ? { since } : {}));
      gitScanned = true;
    } catch (e) { skipped.push(`git: ${(e as Error).message}`); }
  }
  let entries: string[] = [];
  try { entries = readdirSync(dir); } catch (e) { return { events, skipped: [...skipped, `read dir: ${(e as Error).message}`], gitScanned }; }
  for (const name of entries) {
    const p = join(dir, name);
    let st; try { st = statSync(p); } catch { continue; }
    if (!st.isFile()) continue;
    const ext = extname(name).toLowerCase();
    if (/^issues?\.(json|csv)$/i.test(name) || ext === ".csv" || (ext === ".json" && /issue/i.test(name))) {
      try {
        const raw = readFileSync(p, "utf8");
        events.push(...(parseIssues(raw, ext === ".csv" ? "csv" : "json") as unknown as EvidenceEvent[]));
      } catch (e) { skipped.push(`${name}: ${(e as Error).message}`); }
    } else if (ext === ".log" || ext === ".txt") {
      try {
        events.push(...parseLog(readFileSync(p, "utf8"), basename(name)));
      } catch (e) { skipped.push(`${name}: ${(e as Error).message}`); }
    }
  }
  return { events, skipped, gitScanned };
}

export function run(argv: string[], io: { stdout: (s: string) => void; stderr: (s: string) => void } = { stdout: (s) => process.stdout.write(s), stderr: (s) => process.stderr.write(s) }): number {
  let opts: CliOptions;
  try { opts = parseArgs(argv); } catch (e) { io.stderr(`error: ${(e as Error).message}\n\n${USAGE}`); return 2; }
  if (opts.help || !opts.command || opts.command === "help") { io.stdout(USAGE); return 0; }
  if (opts.command !== "scan") { io.stderr(`error: unknown command: ${opts.command}\n\n${USAGE}`); return 2; }
  if (!opts.path) { io.stderr(`error: scan requires a <path>\n\n${USAGE}`); return 2; }
  const dir = resolve(opts.path);
  if (!existsSync(dir)) { io.stderr(`error: path not found: ${dir}\n`); return 2; }
  const fmt = opts.exportFormat ?? "md";
  if (opts.out !== undefined && !opts.stdout) {
    const outPath = resolve(opts.out);
    if (existsSync(outPath) && statSync(outPath).isDirectory()) { io.stderr(`error: invalid value for --out: '${opts.out}' is a directory\n`); return 2; }
    const parent = dirname(outPath);
    if (!existsSync(parent) || !statSync(parent).isDirectory()) { io.stderr(`error: invalid value for --out: directory not found: ${parent}\n`); return 2; }
  }

  const { events, skipped, gitScanned } = scanPath(dir, opts.since);
  if (gitScanned && !events.some((e) => e.source === "git")) {
    io.stderr(opts.since
      ? `warning: git log returned no commits for --since range '${opts.since}' (check the range)\n`
      : `warning: git log returned no commits (empty repository?)\n`);
  }
  const checklist = generateChecklist(events);
  const meta = { title: opts.title, notes: opts.notes, skippedFiles: skipped };
  const output = fmt === "md" ? exportMarkdown(checklist, meta) : fmt === "json" ? exportJSON(checklist, meta) : exportHTML(checklist, meta);

  if (opts.stdout) { io.stdout(output); return 0; }
  const out = opts.out ?? `runbook.${fmt}`;
  writeFileSync(out, output);
  io.stdout(`wrote ${out} (${checklist.stats.total} items: ${checklist.stats.errors} errors, ${checklist.stats.warnings} warnings, ${checklist.stats.info} info)\n`);
  if (skipped.length) io.stderr(`skipped ${skipped.length} file(s):\n${skipped.map((s) => `  - ${s}`).join("\n")}\n`);
  return 0;
}

/* istanbul ignore next */
if (process.argv[1] && import.meta.url === new URL(`file://${resolve(process.argv[1])}`).href) {
  process.exit(run(process.argv.slice(2)));
}
