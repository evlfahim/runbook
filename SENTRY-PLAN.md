# Runbook

> A local-first incident runbook generator that reads git commits, issue trackers, and log files to produce an owner-assigned, evidence-linked checklist you can export in one click — instead of static docs that drift from reality.

Task: Runbook: local-first incident runbook generator that turns git/issues/logs into a checklist with owners and one-click export; better than static docs by staying tied to evidence #devtools #obsidian #web _(idea from Jarvis)_

## Why it is better than what exists
- Static markdown runbooks that go stale
- Runbook Lens: log-only triage with no git/issue evidence or owners
- mlops-triage: MLOps-specific, no Obsidian/web integration
- ai-incident-triage-mcp: single-alert webhook, no checklist/export workflow
- ai-observability-knowledge-assistant: telemetry-focused, not git/issue-driven
- opspilot: observability-heavy, not evidence-tied checklist generator

## Features
- Scan git log, issue exports (JSON/CSV), and log files to extract incident evidence
- Auto-generate a checklist with owner, action, evidence link, and status per item
- Evidence-first: every checklist line cites the commit/issue/log line that triggered it
- One-click export to Markdown (Obsidian-ready), JSON, and HTML
- Local-first: all data stays on disk, no external SaaS
- Obsidian plugin: sidebar panel + command palette, core logic separate from UI
- Web UI (local server) for browsing evidence and editing owners
- Deterministic rule engine (no LLM required) with optional local LLM enrichment
- Session export: incident brief with summary, skipped files, and notes
- Tests for the core scanner and checklist generator

## Stack
TypeScript/Node (core library) + Vite/React local web UI + Obsidian plugin (TypeScript), no paid services

## Becoming a plugin
Core logic lives in a framework-agnostic `runbook-core` package (scanners, rule engine, checklist builder, exporters). The Obsidian plugin (`obsidian-plugin/`) imports only that package and adds a sidebar view + commands; the web UI imports the same package. To ship as a plugin: build core, bundle the plugin with esbuild, and drop main.js + manifest.json into the vault's .obsidian/plugins/evidence-runbook/.

## Steps
- [x] 1. Set up pnpm/npm workspace with packages/runbook-core, apps/web, obsidian-plugin, and a vitest test harness; run `npm test` to confirm green
- [x] 2. Implement git scanner: parse `git log --since` output into structured events (hash, author, message, files); test with a fixture repo
- [x] 3. Implement issue/log scanners: parse exported issues (JSON/CSV) and .log/.txt files into evidence events; test with fixtures
- [x] 4. Build deterministic rule engine: map evidence patterns (error keywords, deploy commits, open issues) to checklist items with severity; test rules
- [x] 5. Build checklist generator: dedupe, assign owners from git author/issue assignee, attach evidence links; test output shape
- [x] 6. Implement exporters: Markdown (Obsidian frontmatter + checklist), JSON session, HTML brief; test golden outputs
- [x] 7. Build local web UI (Vite + React): file picker/folder scan, evidence table, editable owner/status checklist, export button; verify with `npm run dev`
- [x] 8. Build Obsidian plugin: manifest.json, esbuild bundle, sidebar panel + 'Generate runbook' command; verify by loading in a test vault
- [x] 9. Add optional local LLM enrichment hook (Ollama, off by default) that drafts a summary from evidence; test with stub
- [x] 10. Add CLI: `evidence-runbook scan <path> --export md` producing a runbook file; test end-to-end on fixture repo
- [x] 11. Write README: quick start, CLI/web/plugin usage, how to build and install the Obsidian plugin, and how to extend rules
- [x] 12. Error out on missing/invalid --export, --out, --title, --notes values and on an unparseable --since range (warn when git returns empty log)
- [x] 13. Echo the scanned path in /api/scan 400 errors to match CLI clarity
- [ ] 14. Document in README that the web dev server requires the :8787 production server running for /api
- [ ] 15. Add a CLI test for invalid --since range and missing flag values
