#!/usr/bin/env node
import { readFileSync, readdirSync, statSync, existsSync, writeFileSync } from "node:fs";
import { join, extname, basename, resolve } from "node:path";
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

export function parseArgs(argv: string[]): CliOptions {
  const opts: CliOptions = {};
  const args = [...argv];
  opts.command = args.shift();
  while (args.length) {
    const a = args.shift()!;
    if (a === "--export") opts.exportFormat = args.shift() as CliOptions["exportFormat"];
    else if (a.startsWith("--export=")) opts.exportFormat = a.slice("--export=".length) as CliOptions["exportFormat"];
    else if (a === "--out") opts.out = args.shift();
    else if (a.startsWith("--out=")) opts.out = a.slice("--out=".length);
    else if (a === "--since") opts.since = args.shift();
    else if (a.startsWith("--since=")) opts.since = a.slice("--since=".length);
    else if (a === "--title") opts.title = args.shift();
    else if (a.startsWith("--title=")) opts.title = a.slice("--title=".length);
    else if (a === "--notes") opts.notes = args.shift();
    else if (a.startsWith("--notes=")) opts.notes = a.slice("--notes=".length);
    else if (a === "--stdout") opts.stdout = true;
    else if (a === "-h" || a === "--help") opts.help = true;
    else if (!a.startsWith("-") && !opts.path) opts.path = a;
    else throw new Error(`unknown argument: ${a}`);
  }
  return opts;
}

export function scanPath(dir: string, since?: string): { events: EvidenceEvent[]; skipped: string[] } {
  const events: EvidenceEvent[] = [];
  const skipped: string[] = [];
  if (existsSync(join(dir, ".git"))) {
    try {
      events.push(...scanGitLog(dir, since ? { since } : {}));
    } catch (e) { skipped.push(`git: ${(e as Error).message}`); }
  }
  let entries: string[] = [];
  try { entries = readdirSync(dir); } catch (e) { return { events, skipped: [`read dir: ${(e as Error).message}`] }; }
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
  return { events, skipped };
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
  if (!["md", "json", "html"].includes(fmt)) { io.stderr(`error: unknown export format: ${fmt}\n`); return 2; }

  const { events, skipped } = scanPath(dir, opts.since);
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
