# Evidence Runbook

Local-first incident runbook generator. It reads git commits, issue exports (JSON/CSV) and log files, then produces an owner-assigned, evidence-linked checklist you can export in one click — instead of static docs that drift from reality.

Every checklist line cites the commit / issue / log line that triggered it. No external SaaS: all data stays on disk.

## Quick start

```bash
npm install
npm run build
npm test
```

Requires Node.js 20+ and npm (workspaces). No paid services, no network access required.

## CLI

The `evidence-runbook` CLI scans a directory (git repo + issue exports + log files) and writes a runbook file.

```bash
# build the CLI once
npm run build -w packages/cli

# scan a repo and write runbook.md
node packages/cli/dist/cli.js scan /path/to/repo --export md

# other formats / options
node packages/cli/dist/cli.js scan /path/to/repo --export json --out brief.json
node packages/cli/dist/cli.js scan /path/to/repo --export html --out brief.html
node packages/cli/dist/cli.js scan /path/to/repo --since "24 hours ago" --title "API outage" --notes "paged on-call"
node packages/cli/dist/cli.js scan /path/to/repo --stdout   # print instead of writing a file
```

Options:

| Flag | Description |
| --- | --- |
| `--export <md\|json\|html>` | Output format (default: `md`) |
| `--out <file>` | Output file (default: `runbook.<fmt>` in cwd) |
| `--since <range>` | Only scan git commits since `<range>` (e.g. `"24 hours ago"`) |
| `--title <t>` | Session title (default: `Incident Runbook`) |
| `--notes <n>` | Notes to include in the session |
| `--stdout` | Print to stdout instead of writing a file |

Value flags must have a non-empty value. The CLI exits with code 2 if a value is missing, if `--export` is not `md`/`json`/`html`, if `--out` is a directory or is in a directory that doesn't exist, or if `--since` can't be parsed. Accepted `--since` forms are `"24 hours ago"`, `2.weeks.ago`, `yesterday`, `last week`, `2026-11-01`, ISO timestamps and `@<unix>`. If `git log` returns no commits, the CLI prints a warning to stderr.

What it scans in the target path:

- `.git` — `git log` (commit hash, author, message, files)
- `issues.json` / `issues.csv` / `*.csv` / `*issue*.json` — issue exports
- `*.log` / `*.txt` — log files

Files that fail to parse are reported as skipped (stderr + `skippedFiles` in the session).

## Web UI

A local Vite + React app with a small Node server (no external services).

```bash
npm run build -w packages/runbook-core
npm run serve -w apps/web      # production server on http://127.0.0.1:8787 (required for /api)
npm run dev -w apps/web        # Vite dev server on :5173 (proxies /api to :8787)
```

> **Note:** the Vite dev server does **not** serve `/api` itself — it proxies `/api` to the production server on `127.0.0.1:8787`. Start `npm run serve -w apps/web` first (in a separate terminal) or API calls from the dev UI will fail. The production server serves the built app and the API together on :8787.

Features: file picker / folder scan, evidence table, editable owner/status checklist, one-click export (Markdown / JSON / HTML).

## Obsidian plugin

The plugin lives in `obsidian-plugin/` and imports only `runbook-core`.

Build:

```bash
npm run build -w packages/runbook-core
npm run build -w obsidian-plugin   # bundles main.js via esbuild
```

Install into a vault:

1. Create `<vault>/.obsidian/plugins/evidence-runbook/`
2. Copy `obsidian-plugin/main.js`, `obsidian-plugin/manifest.json`, `obsidian-plugin/styles.css` into it
3. Reload Obsidian and enable **Evidence Runbook** in Settings → Community plugins

Then use the sidebar panel ("Evidence runbook") or the command palette: **Generate runbook**.

## Architecture

```
packages/runbook-core   framework-agnostic core (scanners, rule engine, checklist builder, exporters, LLM hook)
packages/cli            evidence-runbook CLI
apps/web                local web UI (Vite + React + node server)
obsidian-plugin          Obsidian plugin (sidebar + commands)
```

Core logic is framework-agnostic: the CLI, web UI and Obsidian plugin all import `runbook-core` and add only their own UI layer.

## Extending rules

Rules live in `packages/runbook-core/src/rules/engine.ts` (`defaultRules`). A rule is:

```ts
{
  id: "my-rule",
  description: "what it matches",
  match: (event) => boolean,                 // EvidenceEvent
  build: (event) => ({                       // checklist item (id/status/evidence/ruleId added later)
    title: "...",
    action: "...",
    severity: "info" | "warning" | "error",
    owner: undefined,                        // optional; generator falls back to git author / issue assignee
    evidence: [event.id],
  }),
}
```

Pass custom rules to the generator:

```ts
import { generateChecklist, defaultRules } from "runbook-core";

const checklist = generateChecklist(events, {
  rules: [...defaultRules, myRule],
  ownerOverrides: { "<evidence-ref>": "alice" },
  dedupe: true,
});
```

Default rules: `log-error`, `log-warning`, `deploy-commit`, `error-commit`, `open-issue`.

## Optional LLM enrichment

`enrichSummary` (in `runbook-core`) drafts a summary from the checklist via a local Ollama instance (default `http://127.0.0.1:11434`, model `llama3.2`). Off by default; falls back to a deterministic summary on error/timeout/disabled.

```ts
import { enrichSummary } from "runbook-core";

const { summary, source } = await enrichSummary(checklist, {
  enabled: true,
  endpoint: "http://127.0.0.1:11434",
  model: "llama3.2",
  timeoutMs: 15000,
});
```

## Testing

```bash
npm test                 # all workspaces
npm test -w packages/runbook-core
```

Tests use fixtures and temporary directories; no network or external services needed.
